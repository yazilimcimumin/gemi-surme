import * as THREE from 'three';

const MAX_SPEED = 13.5;
const MAX_RUDDER = THREE.MathUtils.degToRad(35);
const TURN_RATE_AT_MAX_SPEED = 0.48;
const MAX_CARGO_TONS = 180;

function material(color, roughness = 0.68, metalness = 0.05) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function addBox(parent, name, size, position, color, options = {}) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(...size),
    material(color, options.roughness ?? 0.62, options.metalness ?? 0.05),
  );
  mesh.name = name;
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export class Ship {
  constructor(scene, ocean) {
    this.ocean = ocean;
    this.group = new THREE.Group();
    this.group.name = 'research-vessel';
    this.group.position.set(0, 0.34, 0);
    this.speed = 0;
    this.throttle = 0;
    this.rudder = 0;
    this.heading = 0;
    this.anchorEngaged = false;
    this.weather = { windForce: 0, windDirection: 0 };
    this.cargoTons = 0;
    this.massFactor = 1;
    this.nightMode = false;
    this.waveTime = 0;
    this.frontSample = new THREE.Vector3();
    this.backSample = new THREE.Vector3();
    this.portSample = new THREE.Vector3();
    this.starboardSample = new THREE.Vector3();
    this.buildHull();
    this.buildDeck();
    this.buildSuperstructure();
    this.buildDetails();
    scene.add(this.group);
  }

  setWeather(weather) {
    this.weather.windForce = weather.windForce;
    this.weather.windDirection = weather.windDirection;
  }

  setCargoLoad(tons) {
    this.cargoTons = THREE.MathUtils.clamp(tons, 0, MAX_CARGO_TONS);
    this.massFactor = 1 + (this.cargoTons / MAX_CARGO_TONS) * 0.72;
  }

  setNightMode(enabled) {
    this.nightMode = enabled;
    for (const light of this.navigationLights) light.visible = enabled;
    for (const pointLight of this.navigationPointLights) pointLight.intensity = enabled ? 1.4 : 0;
    this.deckSearchlight.intensity = enabled ? 18 : 0;
    this.deckSearchlightHelper.visible = enabled;
    this.deckSearchlightHelper.material.opacity = enabled ? 0.045 : 0;
  }

  buildHull() {
    const outline = new THREE.Shape();
    outline.moveTo(0, -5.2);
    outline.quadraticCurveTo(0.55, -4.95, 1.25, -4.2);
    outline.lineTo(1.48, 2.8);
    outline.quadraticCurveTo(1.38, 4.1, 0.92, 4.42);
    outline.lineTo(-0.92, 4.42);
    outline.quadraticCurveTo(-1.38, 4.1, -1.48, 2.8);
    outline.lineTo(-1.25, -4.2);
    outline.quadraticCurveTo(-0.55, -4.95, 0, -5.2);

    const hullGeometry = new THREE.ExtrudeGeometry(outline, {
      depth: 1.35,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.12,
      bevelThickness: 0.1,
    });
    hullGeometry.translate(0, 0, -0.675);
    hullGeometry.rotateX(Math.PI / 2);
    hullGeometry.computeVertexNormals();

    const hull = new THREE.Mesh(
      hullGeometry,
      new THREE.MeshStandardMaterial({
        color: '#b63e32',
        roughness: 0.38,
        metalness: 0.16,
      }),
    );
    hull.name = 'painted-hull';
    hull.position.y = -0.3;
    hull.castShadow = true;
    hull.receiveShadow = true;
    this.group.add(hull);

    addBox(this.group, 'keel', [0.28, 0.28, 7.5], [0, -0.87, 0.1], '#253e49');
  }

  buildDeck() {
    addBox(this.group, 'main-deck', [2.4, 0.18, 8.6], [0, 0.28, -0.15], '#c8c0a9');
    addBox(this.group, 'forecastle', [1.8, 0.22, 2.25], [0, 0.42, -3.1], '#ded7c3');

    const railMaterial = material('#d7d9d3', 0.42, 0.35);
    for (const side of [-1, 1]) {
      for (let index = 0; index < 8; index += 1) {
        const z = -3.65 + index * 0.82;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.62, 6), railMaterial);
        post.position.set(side * 1.28, 0.77, z);
        post.castShadow = true;
        this.group.add(post);
      }

      const rail = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 6.1, 8),
        railMaterial,
      );
      rail.rotation.x = Math.PI / 2;
      rail.position.set(side * 1.28, 1.06, -0.7);
      rail.castShadow = true;
      this.group.add(rail);
    }
  }

  buildSuperstructure() {
    addBox(this.group, 'aft-deckhouse', [1.75, 0.95, 1.35], [0, 0.78, 2.55], '#e8e4d7');
    addBox(this.group, 'bridge-lower', [1.9, 0.84, 1.48], [0, 1.58, 1.96], '#f0eee4');
    addBox(this.group, 'bridge-upper', [1.82, 0.82, 1.6], [0, 2.38, 1.72], '#f2efe4');
    addBox(this.group, 'bridge-roof', [2.02, 0.14, 1.76], [0, 2.87, 1.72], '#254c5a');

    for (const side of [-1, 1]) {
      for (let index = 0; index < 4; index += 1) {
        const window = addBox(
          this.group,
          'bridge-window',
          [0.018, 0.33, 0.25],
          [side * 0.97, 1.72, 1.48 + index * 0.32],
          '#203f4b',
          { roughness: 0.24, metalness: 0.2 },
        );
        window.material = window.material.clone();
        window.material.color.set('#244c5c');
        window.material.emissive.set('#0b222a');
        window.material.emissiveIntensity = 0.45;
      }
    }

    addBox(this.group, 'funnel-base', [0.58, 0.62, 0.68], [0, 2.45, 3.2], '#e9e5d7');
    addBox(this.group, 'funnel', [0.64, 0.76, 0.72], [0, 3.08, 3.2], '#d8d1bd');
    addBox(this.group, 'funnel-cap', [0.7, 0.16, 0.78], [0, 3.52, 3.2], '#294d5c');
    addBox(this.group, 'funnel-stripe', [0.66, 0.12, 0.74], [0, 3.16, 3.2], '#bb523e');

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.085, 2.8, 8),
      material('#495b5b', 0.44, 0.48),
    );
    mast.position.set(0, 4.15, 1.52);
    mast.castShadow = true;
    this.group.add(mast);

    const crossbar = addBox(this.group, 'mast-crossbar', [1.15, 0.06, 0.06], [0, 4.8, 1.52], '#495b5b');
    crossbar.castShadow = true;
  }

  buildDetails() {
    const light = (color) => new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.8,
      roughness: 0.25,
    });

    this.navigationLights = [];
    this.navigationPointLights = [];
    for (const [x, color] of [[-1.22, '#e84136'], [1.22, '#3bd184']]) {
      const navLight = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.15, 0.2), light(color));
      navLight.position.set(x, 1.2, -3.9);
      navLight.visible = false;
      this.group.add(navLight);
      this.navigationLights.push(navLight);

      const glow = new THREE.PointLight(color, 0, 12, 2);
      glow.position.set(x * 1.2, 1.25, -3.9);
      this.group.add(glow);
      this.navigationPointLights.push(glow);
    }

    const mastLight = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), light('#fff1bd'));
    mastLight.position.set(0, 5.48, 1.52);
    mastLight.visible = false;
    this.group.add(mastLight);
    this.navigationLights.push(mastLight);

    const sternLight = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), light('#fff6de'));
    sternLight.position.set(0, 1.3, 4.35);
    sternLight.visible = false;
    this.group.add(sternLight);
    this.navigationLights.push(sternLight);

    const searchlight = new THREE.SpotLight('#ffe8b7', 0, 125, THREE.MathUtils.degToRad(27), 0.42, 1.2);
    searchlight.position.set(0, 3.0, -0.8);
    searchlight.target.position.set(0, -1.5, -42);
    searchlight.castShadow = false;
    this.group.add(searchlight, searchlight.target);
    this.deckSearchlight = searchlight;
    this.deckSearchlightHelper = new THREE.Mesh(
      new THREE.ConeGeometry(8, 52, 18, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#ffe8b7',
        transparent: true,
        opacity: 0.035,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.deckSearchlightHelper.rotation.x = -Math.PI / 2 + 0.12;
    this.deckSearchlightHelper.position.set(0, 1.65, -26);
    this.group.add(this.deckSearchlightHelper);
    this.deckSearchlightHelper.visible = false;

    const portholeMaterial = new THREE.MeshStandardMaterial({
      color: '#75a9b5',
      metalness: 0.4,
      roughness: 0.22,
      emissive: '#173a43',
    });
    for (let index = 0; index < 4; index += 1) {
      for (const side of [-1, 1]) {
        const porthole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.1, 0.1, 0.04, 12),
          portholeMaterial,
        );
        porthole.rotation.z = Math.PI / 2;
        porthole.position.set(side * 0.91, 1.6, 2.35 + index * 0.34);
        this.group.add(porthole);
      }
    }

    const mastAntenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.02, 0.8, 6),
      material('#5a6660'),
    );
    mastAntenna.position.set(0, 5.75, 1.52);
    this.group.add(mastAntenna);
  }

  update(deltaTime, controls, waveTime) {
    this.waveTime = waveTime;
    this.anchorEngaged = controls.anchor;
    this.rudder = THREE.MathUtils.damp(
      this.rudder,
      THREE.MathUtils.clamp(controls.rudder, -MAX_RUDDER, MAX_RUDDER),
      5.5,
      deltaTime,
    );

    const targetThrottle = controls.anchor ? 0 : controls.throttle;
    this.throttle = THREE.MathUtils.damp(this.throttle, targetThrottle, 0.85, deltaTime);
    const forwardThrust = this.fuelStarved ? 0 : (this.throttle * 3.1) / this.massFactor;
    const drag = 0.11 * this.speed + 0.018 * this.speed * Math.abs(this.speed);
    const anchorBrake = controls.anchor ? this.speed * 2.9 : 0;
    this.speed += (forwardThrust - (drag + anchorBrake) / this.massFactor) * deltaTime;
    const loadedTopSpeed = MAX_SPEED * (1 - 0.14 * (this.cargoTons / MAX_CARGO_TONS));
    this.speed = THREE.MathUtils.clamp(this.speed, -loadedTopSpeed * 0.48, loadedTopSpeed);

    const speedFactor = THREE.MathUtils.clamp(Math.abs(this.speed) / MAX_SPEED, 0, 1);
    this.heading -= this.rudder * (this.speed / MAX_SPEED) * TURN_RATE_AT_MAX_SPEED / this.massFactor * deltaTime;
    this.group.rotation.y = this.heading;
    this.group.position.x += -Math.sin(this.heading) * this.speed * deltaTime;
    this.group.position.z += -Math.cos(this.heading) * this.speed * deltaTime;

    this.updateBuoyancy(deltaTime, speedFactor);
  }

  updateBuoyancy(deltaTime, speedFactor) {
    const heading = this.heading;
    const forwardX = -Math.sin(heading);
    const forwardZ = -Math.cos(heading);
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);
    const x = this.group.position.x;
    const z = this.group.position.z;
    const waveAt = (offsetX, offsetZ) => this.ocean.getWaveHeight(
      x + offsetX,
      z + offsetZ,
      this.waveTime,
    );
    const halfLength = 3.7;
    const halfWidth = 1.0;
    this.frontSample.set(x + forwardX * halfLength, waveAt(forwardX * halfLength, forwardZ * halfLength), z + forwardZ * halfLength);
    this.backSample.set(x - forwardX * halfLength, waveAt(-forwardX * halfLength, -forwardZ * halfLength), z - forwardZ * halfLength);
    this.portSample.set(x - rightX * halfWidth, waveAt(-rightX * halfWidth, -rightZ * halfWidth), z - rightZ * halfWidth);
    this.starboardSample.set(x + rightX * halfWidth, waveAt(rightX * halfWidth, rightZ * halfWidth), z + rightZ * halfWidth);

    const averageHeight = (
      this.frontSample.y + this.backSample.y + this.portSample.y + this.starboardSample.y
    ) * 0.25;
    const pitch = Math.atan2(this.backSample.y - this.frontSample.y, halfLength * 2);
    const roll = Math.atan2(this.portSample.y - this.starboardSample.y, halfWidth * 2);
    const speedPitch = Math.min(speedFactor * 0.045, 0.045);
    const relativeWind = this.weather.windDirection - heading;
    const windSway = Math.sin(this.waveTime * 0.62 + heading * 0.4);
    const windRoll = Math.sin(relativeWind) * this.weather.windForce * windSway * 0.006;
    const windPitch = Math.cos(relativeWind) * this.weather.windForce * windSway * 0.003;

    const draft = 0.34 + (this.cargoTons / MAX_CARGO_TONS) * 0.22;
    const response = 1 / Math.sqrt(this.massFactor);
    this.group.position.y = THREE.MathUtils.damp(this.group.position.y, averageHeight + draft, 3.4 * response, deltaTime);
    this.group.rotation.x = THREE.MathUtils.damp(this.group.rotation.x, pitch + speedPitch + windPitch, 2.6 * response, deltaTime);
    this.group.rotation.z = THREE.MathUtils.damp(this.group.rotation.z, roll + windRoll, 2.6 * response, deltaTime);
  }

  get speedKnots() {
    return this.speed * 1.94384;
  }

  get headingDegrees() {
    return (THREE.MathUtils.radToDeg(this.heading) + 360) % 360;
  }
}
