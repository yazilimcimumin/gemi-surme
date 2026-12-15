const RANGE_METERS = 260;

export class Minimap {
  constructor(panel, canvas, world) {
    this.panel = panel;
    this.canvas = canvas;
    this.world = world;
    this.context = canvas.getContext('2d');
    if (!this.context) {
      throw new Error('Unable to create the navigation minimap canvas context.');
    }

    this.visible = true;
    this.width = 0;
    this.height = 0;
    this.pixelRatio = 1;
    this.resize();
  }

  setVisible(visible) {
    this.visible = visible;
    this.panel.classList.toggle('minimap-hidden', !visible);
    if (visible) this.resize();
  }

  toggle() {
    this.setVisible(!this.visible);
    return this.visible;
  }

  resize() {
    if (!this.visible) return;
    const bounds = this.canvas.getBoundingClientRect();
    if (bounds.width === 0 || bounds.height === 0) return;
    this.width = bounds.width;
    this.height = bounds.height;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.pixelRatio);
    this.canvas.height = Math.round(this.height * this.pixelRatio);
    this.context.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
  }

  update(ship, mission) {
    if (!this.visible || this.width === 0) return;
    const context = this.context;
    const centerX = this.width / 2;
    const centerY = this.height / 2;
    const radius = Math.min(this.width, this.height) * 0.43;
    const scale = radius / RANGE_METERS;
    const originX = ship.group.position.x;
    const originZ = ship.group.position.z;

    context.clearRect(0, 0, this.width, this.height);
    context.save();
    context.beginPath();
    context.arc(centerX, centerY, radius, 0, Math.PI * 2);
    context.clip();
    context.fillStyle = 'rgba(7, 30, 39, 0.46)';
    context.fillRect(0, 0, this.width, this.height);

    context.strokeStyle = 'rgba(222, 237, 227, 0.15)';
    context.lineWidth = 1;
    for (const fraction of [1 / 3, 2 / 3, 1]) {
      context.beginPath();
      context.arc(centerX, centerY, radius * fraction, 0, Math.PI * 2);
      context.stroke();
    }
    context.beginPath();
    context.moveTo(centerX - radius, centerY);
    context.lineTo(centerX + radius, centerY);
    context.moveTo(centerX, centerY - radius);
    context.lineTo(centerX, centerY + radius);
    context.stroke();

    for (const island of this.world.islands) {
      const dx = island.x - originX;
      const dz = island.z - originZ;
      if (Math.hypot(dx, dz) > RANGE_METERS + island.radius) continue;
      const x = centerX + dx * scale;
      const y = centerY + dz * scale;
      context.beginPath();
      context.ellipse(
        x,
        y,
        Math.max(2.5, island.radius * scale),
        Math.max(2.5, island.radius * scale * 0.82),
        0,
        0,
        Math.PI * 2,
      );
      context.fillStyle = 'rgba(145, 163, 123, 0.75)';
      context.fill();
      context.strokeStyle = 'rgba(208, 216, 182, 0.5)';
      context.stroke();
    }

    for (const harbor of this.world.harbors) {
      const dx = harbor.x - originX;
      const dz = harbor.z - originZ;
      const distance = Math.hypot(dx, dz);
      const active = harbor === mission.target;
      const markerDistance = Math.min(distance, RANGE_METERS - 9);
      const bearingX = distance > 0 ? dx / distance : 0;
      const bearingZ = distance > 0 ? dz / distance : 0;
      const x = centerX + bearingX * markerDistance * scale;
      const y = centerY + bearingZ * markerDistance * scale;
      const markerSize = active ? 5 : 3.2;
      context.beginPath();
      context.arc(x, y, markerSize, 0, Math.PI * 2);
      context.fillStyle = active ? '#f0ce84' : 'rgba(225, 233, 220, 0.68)';
      context.fill();
      if (active) {
        context.beginPath();
        context.arc(x, y, markerSize + 3, 0, Math.PI * 2);
        context.strokeStyle = 'rgba(240, 206, 132, 0.68)';
        context.lineWidth = 1;
        context.stroke();
      }
    }

    context.restore();

    context.save();
    context.translate(centerX, centerY);
    context.rotate(-ship.heading);
    context.beginPath();
    context.moveTo(0, -9);
    context.lineTo(6, 6);
    context.lineTo(0, 3.5);
    context.lineTo(-6, 6);
    context.closePath();
    context.fillStyle = '#f5f2e7';
    context.shadowColor = 'rgba(245, 242, 231, 0.8)';
    context.shadowBlur = 7;
    context.fill();
    context.restore();

    context.font = '8px ui-monospace, monospace';
    context.textAlign = 'center';
    context.fillStyle = 'rgba(244, 246, 241, 0.68)';
    context.fillText('N', centerX, 11);
    context.textAlign = 'right';
    context.fillText(`${RANGE_METERS} m`, this.width - 7, this.height - 7);
  }
}
