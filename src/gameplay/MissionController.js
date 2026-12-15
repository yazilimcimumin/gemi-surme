import * as THREE from 'three';

const SAFE_DOCKING_KNOTS = 2;
const SHIP_COLLISION_RADIUS = 2.15;
const MAX_HULL = 100;
const FUEL_CAPACITY_LITERS = 260;
const CARGO_LOADS_TONS = [70, 110, 145];

function angleDifference(a, b) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

export class MissionController {
  constructor(world) {
    this.world = world;
    this.resetState();
  }

  resetState() {
    this.harborIndex = 0;
    this.score = 0;
    this.deliveries = 0;
    this.hullIntegrity = MAX_HULL;
    this.collisionCount = 0;
    this.missionElapsed = 0;
    this.collisionCooldown = 0;
    this._lastSpeedKnots = 0;
    this.routeComplete = false;
    this.fuelLiters = FUEL_CAPACITY_LITERS;
    this.cargoTons = CARGO_LOADS_TONS[0];
    this.refueling = false;
    this.strandedTimer = 0;
    this.message = 'İlk limana doğru yola çık';
    this.messageTimer = 4;
    this.world.activateHarbor?.(0);
  }

  get target() {
    return this.world.harbors[this.harborIndex];
  }

  get dockingSpeedSafe() {
    return this._lastSpeedKnots <= SAFE_DOCKING_KNOTS;
  }

  get objective() {
    return this.routeComplete
      ? 'ROTA TAMAMLANDI · TÜM TESLİMATLAR YAPILDI'
      : `YÜKÜ TESLİM ET · ${this.target.name.toLocaleUpperCase('tr-TR')}`;
  }

  get progressLabel() {
    return `${Math.min(this.deliveries + 1, this.world.harbors.length)}/${this.world.harbors.length}`;
  }

  get fuelPercent() {
    return (this.fuelLiters / FUEL_CAPACITY_LITERS) * 100;
  }

  get cargoStatus() {
    return this.cargoTons > 0 ? 'YÜKLÜ' : 'BOŞ';
  }

  get fuelWarning() {
    if (this.fuelLiters <= 0) return 'YAKIT BİTTİ · KURTARMA BEKLENİYOR';
    if (this.fuelPercent <= 15) return 'YAKIT KRİTİK · LİMANA YÖNEL';
    if (this.fuelPercent <= 30) return 'YAKIT AZ';
    return '';
  }

  reset(ship) {
    this.resetState();
    ship.speed = 0;
    ship.throttle = 0;
    ship.rudder = 0;
    ship.heading = 0;
    ship.anchorEngaged = false;
    ship.fuelStarved = false;
    ship.group.position.set(0, 0.34, 0);
    ship.group.rotation.set(0, 0, 0);
    this.syncShipLoad(ship);
  }

  update(deltaTime, ship) {
    this.missionElapsed += deltaTime;
    this.collisionCooldown = Math.max(0, this.collisionCooldown - deltaTime);
    this.messageTimer = Math.max(0, this.messageTimer - deltaTime);
    this._lastSpeedKnots = Math.abs(ship.speedKnots);
    const events = [];

    for (const collider of this.world.colliders) {
      if (this.resolveCollision(ship, collider)) {
        const event = this.registerImpact(ship, collider);
        if (event) events.push(event);
      }
    }

    this.syncShipLoad(ship);
    this.refueling = this.updateFuel(deltaTime, ship);
    ship.fuelStarved = this.fuelLiters <= 0;
    const delivery = this.checkDocking(ship);
    if (delivery) events.push(delivery);

    if (ship.fuelStarved && Math.abs(ship.speed) < 0.45) {
      this.strandedTimer += deltaTime;
      if (this.strandedTimer >= 8) events.push(this.rescueShip(ship));
    } else {
      this.strandedTimer = 0;
    }

    return events;
  }

  syncShipLoad(ship) {
    ship.setCargoLoad?.(this.cargoTons);
  }

  updateFuel(deltaTime, ship) {
    const safelyDocked = this.world.harbors.some((harbor) => {
      const dx = ship.group.position.x - harbor.berth.x;
      const dz = ship.group.position.z - harbor.berth.z;
      const aligned = Math.abs(angleDifference(ship.heading, harbor.heading)) < THREE.MathUtils.degToRad(26);
      return Math.abs(dx) <= 6.5
        && Math.abs(dz) <= 10
        && Math.abs(ship.speedKnots) <= SAFE_DOCKING_KNOTS
        && aligned;
    });

    if (safelyDocked) {
      this.fuelLiters = Math.min(FUEL_CAPACITY_LITERS, this.fuelLiters + deltaTime * 38);
      this.strandedTimer = 0;
      return this.fuelLiters < FUEL_CAPACITY_LITERS;
    }

    const engineRunning = Math.abs(ship.throttle) > 0.02 || Math.abs(ship.speed) > 0.5;
    if (engineRunning) {
      const litersPerMinute = 2.4 + Math.abs(ship.throttle) * 19;
      this.fuelLiters = Math.max(0, this.fuelLiters - (litersPerMinute / 60) * deltaTime);
    }
    return false;
  }

  rescueShip(ship) {
    const position = ship.group.position;
    const harbor = this.world.harbors.reduce((nearest, candidate) => {
      const distance = Math.hypot(candidate.x - position.x, candidate.z - position.z);
      return distance < nearest.distance ? { harbor: candidate, distance } : nearest;
    }, { harbor: this.world.harbors[0], distance: Infinity }).harbor;

    ship.group.position.set(harbor.x, 0.34, harbor.z - 15);
    ship.heading = harbor.heading;
    ship.group.rotation.set(0, ship.heading, 0);
    ship.speed = 0;
    ship.throttle = 0;
    this.fuelLiters = FUEL_CAPACITY_LITERS * 0.4;
    this.hullIntegrity = Math.max(35, this.hullIntegrity - 10);
    this.score = Math.max(0, this.score - 200);
    this.strandedTimer = 0;
    this.message = 'Kurtarma ekibi gemiyi limana taşıdı · −200 puan';
    this.messageTimer = 7;
    return { type: 'rescue', harbor };
  }

  resolveCollision(ship, collider) {
    const position = ship.group.position;
    if (collider.type === 'circle') {
      const dx = position.x - collider.x;
      const dz = position.z - collider.z;
      const distance = Math.hypot(dx, dz);
      const minDistance = collider.radius + SHIP_COLLISION_RADIUS;
      if (distance >= minDistance) return false;
      const safeDistance = Math.max(distance, 0.001);
      position.x = collider.x + (dx / safeDistance) * minDistance;
      position.z = collider.z + (dz / safeDistance) * minDistance;
      return true;
    }

    const dx = position.x - collider.x;
    const dz = position.z - collider.z;
    const halfWidth = collider.halfWidth + SHIP_COLLISION_RADIUS;
    const halfLength = collider.halfLength + SHIP_COLLISION_RADIUS;
    if (Math.abs(dx) >= halfWidth || Math.abs(dz) >= halfLength) return false;

    const pushX = halfWidth - Math.abs(dx);
    const pushZ = halfLength - Math.abs(dz);
    if (pushX < pushZ) {
      position.x += Math.sign(dx || 1) * pushX;
    } else {
      position.z += Math.sign(dz || 1) * pushZ;
    }
    return true;
  }

  registerImpact(ship, collider) {
    if (Math.abs(ship.speed) < 0.8 || this.collisionCooldown > 0) return null;

    const impactSpeed = Math.abs(ship.speed);
    ship.speed *= -0.16;
    ship.heading += (Math.random() - 0.5) * 0.045;
    ship.group.rotation.y = ship.heading;
    const damage = Math.min(20, Math.max(2, Math.round(impactSpeed * 1.2)));
    this.hullIntegrity = Math.max(0, this.hullIntegrity - damage);
    this.score = Math.max(0, this.score - 50);
    this.collisionCount += 1;
    this.collisionCooldown = 0.85;
    this.message = `Çarpışma · ${collider.name ?? collider.kind} · gövde −%${damage}`;
    this.messageTimer = 3.2;
    return { type: 'collision', damage, collider };
  }

  checkDocking(ship) {
    if (this.routeComplete) return null;
    const berth = this.target.berth;
    const dx = ship.group.position.x - berth.x;
    const dz = ship.group.position.z - berth.z;
    if (Math.abs(dx) > berth.halfWidth || Math.abs(dz) > berth.halfLength) return null;

    const aligned = Math.abs(angleDifference(ship.heading, berth.heading)) < THREE.MathUtils.degToRad(22);
    const safeSpeed = Math.abs(ship.speedKnots) <= SAFE_DOCKING_KNOTS;
    if (!aligned || !safeSpeed) {
      this.message = !safeSpeed ? 'Yanaşmak için hızı 2 kn altına düşür' : 'İskelelerle hizalan';
      this.messageTimer = 0.2;
      return null;
    }

    const completedHarbor = this.target;
    const timeBonus = Math.max(0, Math.round(120 - this.missionElapsed)) * 2;
    this.score += 500 + timeBonus;
    this.deliveries += 1;
    this.cargoTons = CARGO_LOADS_TONS[this.deliveries] ?? 0;
    this.syncShipLoad(ship);
    this.missionElapsed = 0;
    const finishedRoute = this.deliveries >= this.world.harbors.length;
    if (finishedRoute) {
      this.routeComplete = true;
    } else {
      this.harborIndex += 1;
      this.world.activateHarbor?.(this.harborIndex);
    }
    this.message = finishedRoute
      ? `Rota tamamlandı · +${500 + timeBonus} puan`
      : `Teslimat tamamlandı · +${500 + timeBonus} puan · yeni yük: ${this.cargoTons} ton`;
    this.messageTimer = 5;
    return {
      type: finishedRoute ? 'victory' : 'delivery',
      harbor: completedHarbor,
      score: 500 + timeBonus,
      deliveries: this.deliveries,
    };
  }

  getNavigation(ship) {
    if (this.routeComplete) {
      return {
        distance: 0,
        bearing: ship.headingDegrees,
        speedSafe: Math.abs(ship.speedKnots) <= SAFE_DOCKING_KNOTS,
        aligned: true,
        inBerth: false,
        routeComplete: true,
        status: 'ROTA TAMAMLANDI',
      };
    }
    const dx = this.target.x - ship.group.position.x;
    const dz = this.target.z - ship.group.position.z;
    const distance = Math.hypot(dx, dz);
    const bearing = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360;
    const aligned = Math.abs(angleDifference(ship.heading, this.target.heading))
      < THREE.MathUtils.degToRad(22);
    const inBerth = Math.abs(dx) <= this.target.berth.halfWidth
      && Math.abs(dz) <= this.target.berth.halfLength;

    return {
      distance,
      bearing,
      speedSafe: Math.abs(ship.speedKnots) <= SAFE_DOCKING_KNOTS,
      aligned,
      inBerth,
      routeComplete: this.routeComplete,
      status: inBerth
        ? (Math.abs(ship.speedKnots) > SAFE_DOCKING_KNOTS ? 'DOCK_TOO_FAST' : aligned ? 'BERTH_READY' : 'BERTH_ALIGN')
        : 'EN_ROUTE',
    };
  }
}
