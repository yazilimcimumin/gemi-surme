import * as THREE from 'three';

export class SceneManager {
  constructor(container) {
    this.container = container;
    this.nightMode = false;
    this.weatherColors = {
      skyZenith: new THREE.Color('#071323'),
      skyUpper: new THREE.Color('#101f32'),
      skyHorizon: new THREE.Color('#293344'),
      fogColor: new THREE.Color('#101a2b'),
      hemisphereColor: new THREE.Color('#405474'),
      groundColor: new THREE.Color('#182334'),
      sunColor: new THREE.Color('#8ba8d5'),
    };
    this.weatherColorScratch = new THREE.Color();
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x9bbdc4, 0.00015);
    this.camera = new THREE.PerspectiveCamera(
      52,
      window.innerWidth / window.innerHeight,
      0.1,
      12000,
    );
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.addSky();
    this.addLights();
  }

  addSky() {
    const geometry = new THREE.SphereGeometry(9000, 32, 20);
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        zenithColor: { value: new THREE.Color('#326a91') },
        upperColor: { value: new THREE.Color('#78a9c1') },
        horizonColor: { value: new THREE.Color('#d5d9c8') },
      },
      vertexShader: `
        varying vec3 vWorldDirection;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldDirection = normalize(worldPosition.xyz - cameraPosition);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 zenithColor;
        uniform vec3 upperColor;
        uniform vec3 horizonColor;
        varying vec3 vWorldDirection;
        void main() {
          float height = max(normalize(vWorldDirection).y, 0.0);
          vec3 sky = mix(horizonColor, upperColor, smoothstep(0.0, 0.42, height));
          sky = mix(sky, zenithColor, smoothstep(0.35, 1.0, height));
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });

    this.skyMaterial = material;
    this.scene.add(new THREE.Mesh(geometry, material));
  }

  addLights() {
    const hemisphere = new THREE.HemisphereLight(0xc9e6ef, 0x536d69, 2.0);
    this.scene.add(hemisphere);
    this.hemisphere = hemisphere;

    const sunlight = new THREE.DirectionalLight(0xffe6c1, 3.2);
    sunlight.position.set(-180, 260, 120);
    sunlight.castShadow = true;
    sunlight.shadow.mapSize.set(2048, 2048);
    sunlight.shadow.camera.left = -90;
    sunlight.shadow.camera.right = 90;
    sunlight.shadow.camera.top = 90;
    sunlight.shadow.camera.bottom = -90;
    sunlight.shadow.bias = -0.00015;
    this.scene.add(sunlight);
    this.scene.add(sunlight.target);
    this.sunlight = sunlight;
    this.sunDirection = sunlight.position.clone().normalize();
    this.moonlight = new THREE.DirectionalLight('#b7cde8', 0);
    this.moonlight.position.set(-80, 150, -120);
    this.scene.add(this.moonlight);
    this.scene.add(this.moonlight.target);
  }

  setWeather(weather) {
    this.weather = weather;
    const night = this.nightMode ? 1 : 0;
    const blendColor = (key) => this.weatherColorScratch
      .set(weather[key])
      .lerp(this.weatherColors[key], night);
    this.skyMaterial.uniforms.zenithColor.value.copy(blendColor('skyZenith'));
    this.skyMaterial.uniforms.upperColor.value.copy(blendColor('skyUpper'));
    this.skyMaterial.uniforms.horizonColor.value.copy(blendColor('skyHorizon'));
    this.scene.fog.color.copy(blendColor('fogColor'));
    this.scene.fog.density = weather.fogDensity * (night ? 1.65 : 1);
    this.hemisphere.color.copy(blendColor('hemisphereColor'));
    this.hemisphere.groundColor.copy(blendColor('groundColor'));
    this.hemisphere.intensity = weather.hemisphereIntensity * (night ? 0.38 : 1);
    this.sunlight.color.copy(blendColor('sunColor'));
    this.sunlight.intensity = weather.sunIntensity * (night ? 0.035 : 1);
    this.sunDirection.set(...weather.sunDirection).normalize();
    this.sunlight.position.copy(this.sunDirection).multiplyScalar(260);
    this.renderer.toneMappingExposure = weather.exposure * (night ? 0.82 : 1);
  }

  setNightMode(enabled) {
    this.nightMode = enabled;
    this.moonlight.intensity = enabled ? 1.35 : 0;
    if (this.weather) this.setWeather(this.weather);
  }

  dispose() {
    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();
    this.scene.traverse((object) => {
      if (object.geometry) geometries.add(object.geometry);
      if (Array.isArray(object.material)) {
        object.material.forEach((material) => materials.add(material));
      } else if (object.material) {
        materials.add(object.material);
      }
    });

    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value?.isTexture) textures.add(value);
      }
      if (material.uniforms) {
        for (const uniform of Object.values(material.uniforms)) {
          if (uniform.value?.isTexture) textures.add(uniform.value);
        }
      }
      material.dispose();
    }
    for (const texture of textures) texture.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
