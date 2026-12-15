import * as THREE from 'three';

const TRAIL_POINTS = 36;
const MAX_SPRAY = 14;

export class WakeSystem {
  constructor(scene, ocean) {
    this.scene = scene;
    this.ocean = ocean;
    this.history = [];
    this.sampleTimer = 0;
    this.fadeTimer = 0;
    this.sprayTimer = 0;
    this.sprayIndex = 0;
    this.spray = [];
    this.localPoint = new THREE.Vector3(0, -0.12, 4.65);
    this.stern = new THREE.Vector3();
    this.right = new THREE.Vector3();

    this.wakeGeometry = new THREE.BufferGeometry();
    this.positions = new Float32Array(TRAIL_POINTS * 2 * 3);
    this.indices = [];
    for (let index = 0; index < TRAIL_POINTS - 1; index += 1) {
      const a = index * 2;
      this.indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    this.wakeGeometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.wakeGeometry.setIndex(this.indices);
    this.wakeGeometry.setDrawRange(0, 0);
    this.wakeGeometry.computeVertexNormals();
    this.wake = new THREE.Mesh(
      this.wakeGeometry,
      new THREE.MeshBasicMaterial({
        color: '#c3e3df',
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.wake.frustumCulled = false;
    scene.add(this.wake);

    this.sprayGeometry = new THREE.SphereGeometry(0.16, 7, 5);
    const sprayMaterial = new THREE.MeshBasicMaterial({
      color: '#e0f2ed',
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    for (let index = 0; index < MAX_SPRAY; index += 1) {
      const mesh = new THREE.Mesh(this.sprayGeometry, sprayMaterial.clone());
      mesh.visible = false;
      this.scene.add(mesh);
      this.spray.push({ mesh, velocity: new THREE.Vector3(), life: 0, duration: 0 });
    }
  }

  update(deltaTime, ship) {
    this.sampleTimer += deltaTime;
    this.sprayTimer += deltaTime;
    ship.group.updateMatrixWorld();
    this.stern.copy(this.localPoint);
    ship.group.localToWorld(this.stern);
    this.stern.y = this.ocean.getWaveHeight(this.stern.x, this.stern.z) + 0.055;

    if (this.sampleTimer >= 0.085 && Math.abs(ship.speed) > 0.35) {
      this.sampleTimer = 0;
      this.fadeTimer = 0;
      this.history.unshift(this.stern.clone());
      if (this.history.length > TRAIL_POINTS) this.history.length = TRAIL_POINTS;
    } else if (Math.abs(ship.speed) <= 0.35) {
      this.fadeTimer += deltaTime;
      if (this.fadeTimer >= 0.085) {
        this.fadeTimer = 0;
        this.history.pop();
      }
    }

    this.updateRibbon(ship);
    if (Math.abs(ship.speed) > 2.8 && this.sprayTimer > 0.16) {
      this.sprayTimer = 0;
      this.spawnSpray(ship);
    }
    this.updateSpray(deltaTime);
  }

  updateRibbon(ship) {
    const points = Math.max(1, this.history.length);
    const widthFactor = THREE.MathUtils.clamp(Math.abs(ship.speed) / 8, 0.2, 1.5);
    this.right.set(Math.cos(ship.heading), 0, -Math.sin(ship.heading));
    for (let index = 0; index < TRAIL_POINTS; index += 1) {
      const pointIndex = Math.min(index, points - 1);
      const center = this.history[pointIndex] ?? this.stern;
      const age = index / TRAIL_POINTS;
      const width = (0.08 + age * 1.85) * widthFactor
        * (1 + Math.min(Math.abs(ship.rudder) * 0.5, 0.25));
      const left = index * 2 * 3;
      const right = left + 3;
      this.positions[left] = center.x - this.right.x * width;
      this.positions[left + 1] = center.y;
      this.positions[left + 2] = center.z - this.right.z * width;
      this.positions[right] = center.x + this.right.x * width;
      this.positions[right + 1] = center.y + 0.008;
      this.positions[right + 2] = center.z + this.right.z * width;
    }

    this.wakeGeometry.attributes.position.needsUpdate = true;
    this.wakeGeometry.setDrawRange(0, Math.max(0, (points - 1) * 6));
    this.wakeGeometry.computeVertexNormals();
    this.wake.material.opacity = 0.18 + Math.min(Math.abs(ship.speed) / 24, 0.2);
  }

  spawnSpray(ship) {
    const particle = this.spray[this.sprayIndex];
    this.sprayIndex = (this.sprayIndex + 1) % this.spray.length;
    const side = Math.random() < 0.5 ? -1 : 1;
    const bow = new THREE.Vector3(0, 0, -4.6);
    ship.group.localToWorld(bow);
    particle.mesh.position.set(
      bow.x + Math.cos(ship.heading) * side * 0.95,
      this.ocean.getWaveHeight(bow.x, bow.z) + 0.08,
      bow.z - Math.sin(ship.heading) * side * 0.95,
    );
    particle.mesh.scale.setScalar(0.7 + Math.random() * 0.9);
    particle.velocity.set(
      Math.cos(ship.heading) * side * (0.55 + Math.random() * 0.6),
      0.16 + Math.random() * 0.22,
      -Math.sin(ship.heading) * side * (0.55 + Math.random() * 0.6),
    );
    particle.life = 0;
    particle.duration = 0.65 + Math.random() * 0.5;
    particle.mesh.visible = true;
  }

  updateSpray(deltaTime) {
    for (const particle of this.spray) {
      if (!particle.mesh.visible) continue;
      particle.life += deltaTime;
      if (particle.life >= particle.duration) {
        particle.mesh.visible = false;
        continue;
      }

      particle.mesh.position.addScaledVector(particle.velocity, deltaTime);
      particle.velocity.y -= deltaTime * 0.52;
      const waveHeight = this.ocean.getWaveHeight(particle.mesh.position.x, particle.mesh.position.z);
      particle.mesh.position.y = Math.max(waveHeight + 0.035, particle.mesh.position.y);
      const fade = 1 - particle.life / particle.duration;
      particle.mesh.scale.multiplyScalar(1 + deltaTime * 0.4);
      particle.mesh.material.opacity = 0.55 * fade;
    }
  }

  reset() {
    this.history.length = 0;
    this.sampleTimer = 0;
    this.fadeTimer = 0;
    this.sprayTimer = 0;
    this.wakeGeometry.setDrawRange(0, 0);
    for (const particle of this.spray) particle.mesh.visible = false;
  }

  dispose() {
    this.wake.removeFromParent();
    this.wakeGeometry.dispose();
    this.wake.material.dispose();
    for (const particle of this.spray) {
      particle.mesh.removeFromParent();
      particle.mesh.material.dispose();
    }
    this.sprayGeometry.dispose();
  }
}
