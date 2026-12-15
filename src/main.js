import { SceneManager } from './core/SceneManager.js';
import { Ocean } from './environment/Ocean.js';
import { WorldBuilder } from './environment/WorldBuilder.js';
import { WeatherSystem } from './environment/WeatherSystem.js';
import { Ship } from './entities/Ship.js';
import { WakeSystem } from './effects/WakeSystem.js';
import { InputController } from './controls/InputController.js';
import { CameraRig } from './controls/CameraRig.js';
import { MissionController } from './gameplay/MissionController.js';
import { SoundEngine } from './audio/SoundEngine.js';
import { HUD } from './ui/HUD.js';
import './style.css';

const sceneContainer = document.querySelector('#scene-container');
const hudContainer = document.querySelector('#hud');

if (!(sceneContainer instanceof HTMLElement) || !(hudContainer instanceof HTMLElement)) {
  throw new Error('The scene and HUD containers must exist before the simulation starts.');
}

const sceneManager = new SceneManager(sceneContainer);
const ocean = new Ocean(sceneManager.scene);
const world = new WorldBuilder(sceneManager.scene);
const ship = new Ship(sceneManager.scene, ocean);
const wake = new WakeSystem(sceneManager.scene, ocean);
const weather = new WeatherSystem(ocean, sceneManager, ship);
const input = new InputController();
const cameraRig = new CameraRig(sceneManager.camera, sceneManager.renderer.domElement);
const mission = new MissionController(world);
const sound = new SoundEngine();
let nightMode = false;
let hud;

function setNightMode(enabled) {
  nightMode = enabled;
  sceneManager.setNightMode(enabled);
  ocean.setNightMode(enabled);
  ship.setNightMode(enabled);
  world.setNightMode(enabled);
  hud?.setNightMode(enabled);
  return true;
}

const resetSimulation = () => {
  mission.reset(ship);
  input.reset();
  weather.reset();
  wake.reset();
  cameraRig.reset();
  setNightMode(false);
};
hud = new HUD(
  hudContainer,
  (enabled) => sound.setEnabled(enabled),
  resetSimulation,
  () => {
    weather.cycleMode();
    return weather.shortName;
  },
  world,
  setNightMode,
);
mission.syncShipLoad(ship);

const fixedStep = 1 / 60;
const maxFrameDelta = 0.1;
let accumulator = 0;
let previousTime = 0;
let frameRequest = 0;
let disposed = false;

function frame(timestamp) {
  if (disposed) return;
  if (document.hidden) {
    frameRequest = 0;
    accumulator = 0;
    previousTime = 0;
    return;
  }
  const elapsed = previousTime === 0 ? 0 : (timestamp - previousTime) / 1000;
  previousTime = timestamp;
  accumulator += Math.min(elapsed, maxFrameDelta);

  while (accumulator >= fixedStep) {
    const controls = input.update(fixedStep);
    if (controls.restart) {
      resetSimulation();
      controls.throttle = 0;
      controls.rudder = 0;
      controls.anchor = false;
      controls.weatherToggle = false;
      controls.nightToggle = false;
    }

    if (controls.weatherToggle) weather.cycleMode();
    if (controls.nightToggle) setNightMode(!nightMode);
    ocean.update(fixedStep);
    weather.update(fixedStep);
    ship.update(fixedStep, controls, ocean.elapsedTime);
    world.update(fixedStep);
    wake.update(fixedStep, ship);
    for (const event of mission.update(fixedStep, ship)) {
      if (event.type === 'delivery' || event.type === 'victory') {
        weather.setProgress(mission.deliveries);
      }
      sound.playEvent(event.type);
    }
    sound.update(ship);
    cameraRig.update(fixedStep, ship);
    accumulator -= fixedStep;
  }

  hud.update(ship, mission, weather);
  sceneManager.render();
  frameRequest = requestAnimationFrame(frame);
}

function handleResize() {
  sceneManager.resize();
  hud.resize();
}

function handleVisibilityChange() {
  if (document.hidden) {
    cancelAnimationFrame(frameRequest);
    frameRequest = 0;
    accumulator = 0;
    previousTime = 0;
    input.reset();
    return;
  }

  if (!disposed && frameRequest === 0) frameRequest = requestAnimationFrame(frame);
}

function dispose() {
  if (disposed) return;
  disposed = true;
  cancelAnimationFrame(frameRequest);
  window.removeEventListener('resize', handleResize);
  window.removeEventListener('pagehide', dispose);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  input.dispose();
  cameraRig.dispose();
  hud.dispose();
  sound.dispose();
  wake.dispose();
  weather.dispose();
  ocean.dispose();
  sceneManager.dispose();
}

window.addEventListener('resize', handleResize);
window.addEventListener('pagehide', dispose, { once: true });
document.addEventListener('visibilitychange', handleVisibilityChange);
frameRequest = requestAnimationFrame(frame);
