import * as THREE from 'three';

const COLOR_KEYS = [
  'skyZenith',
  'skyUpper',
  'skyHorizon',
  'fogColor',
  'hemisphereColor',
  'groundColor',
  'sunColor',
  'waterColor',
];
const VALUE_KEYS = [
  'fogDensity',
  'hemisphereIntensity',
  'sunIntensity',
  'exposure',
  'waveAmplitude',
  'waveFrequency',
  'distortionScale',
  'normalScale',
  'windForce',
  'rainIntensity',
];
const MODES = [
  {
    name: 'Sakin gündüz',
    shortName: 'CALM',
    skyZenith: '#326a91',
    skyUpper: '#78a9c1',
    skyHorizon: '#d5d9c8',
    fogColor: '#9bbdc4',
    fogDensity: 0.00015,
    hemisphereColor: '#c9e6ef',
    groundColor: '#536d69',
    hemisphereIntensity: 2,
    sunColor: '#ffe6c1',
    sunIntensity: 3.2,
    sunDirection: [-0.5, 0.72, 0.48],
    exposure: 1.08,
    waterColor: '#155b70',
    waveAmplitude: 0.82,
    waveFrequency: 0.9,
    distortionScale: 2.8,
    normalScale: 2.5,
    windForce: 0.25,
    windDirection: 0.7,
    rainIntensity: 0,
  },
  {
    name: 'Çalkantılı esinti',
    shortName: 'BREEZE',
    skyZenith: '#45647e',
    skyUpper: '#829eaa',
    skyHorizon: '#b8c2bb',
    fogColor: '#879fa5',
    fogDensity: 0.0002,
    hemisphereColor: '#b9d1da',
    groundColor: '#4d625f',
    hemisphereIntensity: 1.65,
    sunColor: '#f5d6ad',
    sunIntensity: 2.5,
    sunDirection: [-0.65, 0.62, 0.43],
    exposure: 0.98,
    waterColor: '#174d63',
    waveAmplitude: 1.3,
    waveFrequency: 1.12,
    distortionScale: 4.7,
    normalScale: 3.2,
    windForce: 1.7,
    windDirection: 1.15,
    rainIntensity: 0.04,
  },
  {
    name: 'Fırtınalı sağanak · alacakaranlık',
    shortName: 'SQUALL',
    skyZenith: '#293b55',
    skyUpper: '#536d7c',
    skyHorizon: '#b28170',
    fogColor: '#596c76',
    fogDensity: 0.00031,
    hemisphereColor: '#8198a4',
    groundColor: '#394d52',
    hemisphereIntensity: 1.05,
    sunColor: '#f4ad78',
    sunIntensity: 1.45,
    sunDirection: [-0.28, 0.38, 0.88],
    exposure: 0.82,
    waterColor: '#10394e',
    waveAmplitude: 1.85,
    waveFrequency: 1.36,
    distortionScale: 7.2,
    normalScale: 4.2,
    windForce: 3.4,
    windDirection: 1.85,
    rainIntensity: 0.34,
  },
];
const RAIN_DROPS = 110;

function createProfile(source) {
  const profile = { ...source };
  for (const key of COLOR_KEYS) profile[key] = new THREE.Color(source[key]);
  profile.sunDirection = [...source.sunDirection];
  return profile;
}

function angleLerp(from, to, alpha) {
  const difference = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + difference * alpha;
}

export class WeatherSystem {
  constructor(ocean, sceneManager, ship, scene = sceneManager.scene) {
    this.ocean = ocean;
    this.sceneManager = sceneManager;
    this.ship = ship;
    this.modeIndex = 0;
    this.current = createProfile(MODES[0]);
    this.target = createProfile(MODES[0]);
    this.windDirection = MODES[0].windDirection;
    this.sunVector = new THREE.Vector3();
    this.targetSunVector = new THREE.Vector3();
    this.rainDrops = [];
    this.rainGeometry = new THREE.BufferGeometry();
    this.rainPositions = new Float32Array(RAIN_DROPS * 2 * 3);
    this.rainGeometry.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMaterial = new THREE.LineBasicMaterial({
      color: '#cfdae0',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rain = new THREE.LineSegments(this.rainGeometry, this.rainMaterial);
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    scene.add(this.rain);

    for (let index = 0; index < RAIN_DROPS; index += 1) {
      this.rainDrops.push({
        x: (Math.random() - 0.5) * 90,
        y: Math.random() * 45 + 10,
        z: (Math.random() - 0.5) * 90,
      });
    }

    this.applyCurrent();
  }

  get modeName() {
    return MODES[this.modeIndex].name;
  }

  get shortName() {
    return MODES[this.modeIndex].shortName;
  }

  setMode(index) {
    this.modeIndex = THREE.MathUtils.euclideanModulo(Math.round(index), MODES.length);
    this.target = createProfile(MODES[this.modeIndex]);
    return this.modeName;
  }

  cycleMode() {
    return this.setMode(this.modeIndex + 1);
  }

  setProgress(deliveries) {
    const progressiveIndex = Math.min(MODES.length - 1, Math.floor((deliveries + 1) / 2));
    this.setMode(progressiveIndex);
  }

  reset() {
    this.setMode(0);
    this.current = createProfile(MODES[0]);
    this.windDirection = MODES[0].windDirection;
    this.applyCurrent();
  }

  update(deltaTime) {
    const blend = 1 - Math.exp(-deltaTime * 0.85);
    for (const key of COLOR_KEYS) this.current[key].lerp(this.target[key], blend);
    for (const key of VALUE_KEYS) {
      this.current[key] += (this.target[key] - this.current[key]) * blend;
    }

    this.windDirection = angleLerp(this.windDirection, this.target.windDirection, blend);
    this.current.windDirection = this.windDirection;
    this.sunVector.fromArray(this.current.sunDirection);
    this.targetSunVector.fromArray(this.target.sunDirection);
    this.sunVector.lerp(this.targetSunVector, blend).normalize();
    this.sunVector.toArray(this.current.sunDirection);
    this.current.name = this.modeName;
    this.current.shortName = this.shortName;
    this.applyCurrent();
    this.updateRain(deltaTime);
  }

  applyCurrent() {
    this.ocean.setSeaState(this.current);
    this.sceneManager.setWeather(this.current);
    this.ship.setWeather(this.current);
  }

  updateRain(deltaTime) {
    const intensity = this.current.rainIntensity;
    this.rain.visible = intensity > 0.015;
    this.rainMaterial.opacity = intensity * 0.42;
    this.rain.position.set(this.ship.group.position.x, 0, this.ship.group.position.z);
    if (!this.rain.visible) return;

    const windX = Math.cos(this.windDirection) * this.current.windForce;
    const windZ = Math.sin(this.windDirection) * this.current.windForce;
    for (let index = 0; index < this.rainDrops.length; index += 1) {
      const drop = this.rainDrops[index];
      drop.x += windX * deltaTime;
      drop.y -= (15 + this.current.windForce * 4) * deltaTime;
      drop.z += windZ * deltaTime;
      if (drop.y < 0 || Math.abs(drop.x) > 52 || Math.abs(drop.z) > 52) {
        drop.x = (Math.random() - 0.5) * 90;
        drop.y = 35 + Math.random() * 30;
        drop.z = (Math.random() - 0.5) * 90;
      }

      const offset = index * 6;
      this.rainPositions[offset] = drop.x;
      this.rainPositions[offset + 1] = drop.y;
      this.rainPositions[offset + 2] = drop.z;
      this.rainPositions[offset + 3] = drop.x - windX * 0.16;
      this.rainPositions[offset + 4] = drop.y + 0.8;
      this.rainPositions[offset + 5] = drop.z - windZ * 0.16;
    }
    this.rainGeometry.attributes.position.needsUpdate = true;
  }

  dispose() {
    this.sceneManager.scene.remove(this.rain);
    this.rainGeometry.dispose();
    this.rainMaterial.dispose();
  }
}
