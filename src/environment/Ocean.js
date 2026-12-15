import * as THREE from 'three';
import { Water } from 'three/examples/jsm/objects/Water.js';

const TAU = Math.PI * 2;

function createProceduralNormalTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true });

  if (!context) {
    throw new Error('Unable to create the procedural ocean normal texture.');
  }

  const image = context.createImageData(size, size);
  const heightAt = (x, y) => (
    Math.sin((x * TAU) / 64 + (y * TAU) / 92) * 0.45
    + Math.sin((x * TAU) / 37 - (y * TAU) / 71) * 0.28
    + Math.cos((x * TAU) / 113 + (y * TAU) / 43) * 0.18
  );
  const strength = 7;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const left = heightAt((x - 1 + size) % size, y);
      const right = heightAt((x + 1) % size, y);
      const up = heightAt(x, (y - 1 + size) % size);
      const down = heightAt(x, (y + 1) % size);
      const nx = (left - right) * strength;
      const ny = (up - down) * strength;
      const length = Math.hypot(nx, ny, 1);
      const index = (y * size + x) * 4;

      image.data[index] = Math.round(((nx / length) * 0.5 + 0.5) * 255);
      image.data[index + 1] = Math.round(((ny / length) * 0.5 + 0.5) * 255);
      image.data[index + 2] = Math.round(((1 / length) * 0.5 + 0.5) * 255);
      image.data[index + 3] = 255;
    }
  }

  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export class Ocean {
  constructor(scene) {
    this.elapsedTime = 0;
    this.seaAmplitude = 1;
    this.waveFrequency = 1;
    this.nightMode = false;
    this.normalTexture = createProceduralNormalTexture();
    this.water = new Water(new THREE.PlaneGeometry(6000, 6000, 256, 256), {
      textureWidth: 512,
      textureHeight: 512,
      waterNormals: this.normalTexture,
      sunDirection: new THREE.Vector3(-0.45, 0.65, 0.6).normalize(),
      sunColor: 0xffe7c2,
      waterColor: 0x155b70,
      distortionScale: 3.2,
      size: 2.5,
      alpha: 1,
      fog: true,
    });
    this.water.material.onBeforeCompile = (shader) => {
      shader.uniforms.seaAmplitude = { value: this.seaAmplitude };
      shader.uniforms.waveFrequency = { value: this.waveFrequency };
      shader.vertexShader = shader.vertexShader.replace(
        'uniform float time;',
        `uniform float time;
        uniform float seaAmplitude;
        uniform float waveFrequency;`,
      );
      shader.vertexShader = shader.vertexShader.replace(
        'mirrorCoord = modelMatrix * vec4( position, 1.0 );',
        `vec3 displacedPosition = position;
        float waveX = position.x;
        float waveZ = -position.y;
        float waveHeight = (
          sin(waveX * 0.045 * waveFrequency + waveZ * 0.026 * waveFrequency + time * 0.72 * waveFrequency) * 0.24
          + sin(waveX * 0.021 * waveFrequency - waveZ * 0.052 * waveFrequency + time * 0.46 * waveFrequency + 1.7) * 0.17
          + cos(waveX * 0.073 * waveFrequency + waveZ * 0.061 * waveFrequency - time * 0.58 * waveFrequency) * 0.075
        ) * seaAmplitude;
        displacedPosition.z += waveHeight;
        mirrorCoord = modelMatrix * vec4(displacedPosition, 1.0 );`,
      );
      shader.vertexShader = shader.vertexShader.replace(
        'vec4 mvPosition =  modelViewMatrix * vec4( position, 1.0 );',
        'vec4 mvPosition = modelViewMatrix * vec4( displacedPosition, 1.0 );',
      );
      this.waveShader = shader;
    };
    this.water.rotation.x = -Math.PI / 2;
    this.water.receiveShadow = false;
    scene.add(this.water);
  }

  setSeaState(state) {
    this.seaState = state;
    this.seaAmplitude = state.waveAmplitude;
    this.waveFrequency = state.waveFrequency;
    this.water.material.uniforms.distortionScale.value = state.distortionScale * (this.nightMode ? 1.08 : 1);
    this.water.material.uniforms.size.value = state.normalScale;
    this.water.material.uniforms.waterColor.value.set(this.nightMode ? '#071b2c' : state.waterColor);
    this.water.material.uniforms.sunColor.value.set(this.nightMode ? '#9eb9e8' : state.sunColor);
    if (state.sunDirection) {
      this.water.material.uniforms.sunDirection.value.set(...state.sunDirection).normalize();
    }

    if (this.waveShader) {
      this.waveShader.uniforms.seaAmplitude.value = this.seaAmplitude;
      this.waveShader.uniforms.waveFrequency.value = this.waveFrequency;
    }
  }

  setNightMode(enabled) {
    this.nightMode = enabled;
    if (this.seaState) this.setSeaState(this.seaState);
  }

  update(deltaTime) {
    this.elapsedTime += deltaTime;
    this.water.material.uniforms.time.value = this.elapsedTime;
  }

  getWaveHeight(x, z, time = this.elapsedTime) {
    const frequency = this.waveFrequency;
    return this.seaAmplitude * (
      Math.sin(x * 0.045 * frequency + z * 0.026 * frequency + time * 0.72 * frequency) * 0.24
      + Math.sin(x * 0.021 * frequency - z * 0.052 * frequency + time * 0.46 * frequency + 1.7) * 0.17
      + Math.cos(x * 0.073 * frequency + z * 0.061 * frequency - time * 0.58 * frequency) * 0.075
    );
  }

  dispose() {
    this.water.removeFromParent();
    this.water.material.uniforms.mirrorSampler.value.dispose();
    this.water.geometry.dispose();
    this.water.material.dispose();
    this.normalTexture.dispose();
  }
}
