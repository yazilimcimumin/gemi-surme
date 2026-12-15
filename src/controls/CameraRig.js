import * as THREE from 'three';

export class CameraRig {
  constructor(camera, canvas) {
    this.camera = camera;
    this.canvas = canvas;
    this.distance = 20;
    this.targetDistance = 20;
    this.elevation = 0.28;
    this.orbit = 0;
    this.pointerDown = false;
    this.pointerX = 0;
    this.cameraVelocity = new THREE.Vector3();
    this.desiredPosition = new THREE.Vector3();
    this.lookTarget = new THREE.Vector3();
    this.handlePointerDown = this.onPointerDown.bind(this);
    this.handlePointerMove = this.onPointerMove.bind(this);
    this.handlePointerUp = () => {
      this.pointerDown = false;
    };
    this.handleWheel = this.onWheel.bind(this);
    this.handleContextMenu = (event) => event.preventDefault();

    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('pointercancel', this.handlePointerUp);
    canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    canvas.addEventListener('contextmenu', this.handleContextMenu);
  }

  onPointerDown(event) {
    if (event.button !== 0) return;
    this.pointerDown = true;
    this.pointerX = event.clientX;
    this.canvas.setPointerCapture(event.pointerId);
  }

  onPointerMove(event) {
    if (!this.pointerDown) return;
    this.orbit -= (event.clientX - this.pointerX) * 0.006;
    this.pointerX = event.clientX;
  }

  onWheel(event) {
    event.preventDefault();
    this.targetDistance = THREE.MathUtils.clamp(
      this.targetDistance + event.deltaY * 0.012,
      9,
      36,
    );
  }

  update(deltaTime, ship) {
    this.distance = THREE.MathUtils.damp(this.distance, this.targetDistance, 4.5, deltaTime);
    const angle = ship.heading + this.orbit;
    const horizontalDistance = Math.cos(this.elevation) * this.distance;
    const targetHeight = ship.group.position.y + 2.0;
    this.desiredPosition.set(
      ship.group.position.x + Math.sin(angle) * horizontalDistance,
      targetHeight + Math.sin(this.elevation) * this.distance,
      ship.group.position.z + Math.cos(angle) * horizontalDistance,
    );
    this.lookTarget.set(ship.group.position.x, targetHeight, ship.group.position.z);

    const spring = 12;
    const damping = 2 * Math.sqrt(spring);
    this.cameraVelocity.addScaledVector(
      this.desiredPosition.clone().sub(this.camera.position).multiplyScalar(spring)
        .addScaledVector(this.cameraVelocity, -damping),
      deltaTime,
    );
    this.camera.position.addScaledVector(this.cameraVelocity, deltaTime);
    this.camera.lookAt(this.lookTarget);
  }

  reset() {
    this.distance = 20;
    this.targetDistance = 20;
    this.orbit = 0;
    this.cameraVelocity.set(0, 0, 0);
  }

  dispose() {
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerUp);
    this.canvas.removeEventListener('wheel', this.handleWheel);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    this.pointerDown = false;
  }
}
