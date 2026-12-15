import { Minimap } from './Minimap.js';

const compassPoints = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const compassNames = [
  'KUZEY',
  'KUZEYDOĞU',
  'DOĞU',
  'GÜNEYDOĞU',
  'GÜNEY',
  'GÜNEYBATI',
  'BATI',
  'KUZEYBATI',
];

function formatDistance(distance) {
  return distance >= 1000
    ? `${(distance / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} km`
    : `${Math.round(distance)} m`;
}

export class HUD {
  constructor(
    container,
    onSoundToggle = () => false,
    onRestart = () => {},
    onWeatherToggle = () => '',
    world = null,
    onNightToggle = () => false,
  ) {
    this.onSoundToggle = onSoundToggle;
    this.onWeatherToggle = onWeatherToggle;
    this.onNightToggle = onNightToggle;
    this.soundEnabled = false;
    container.innerHTML = `
      <header class="topbar">
        <div class="brand">
          <span class="brand-mark" aria-hidden="true">✦</span>
          <span><strong>AÇIK DENİZ</strong><small>GEMİ SEYRİ SİMÜLATÖRÜ</small></span>
        </div>
        <div class="top-actions">
          <div class="status"><span class="status-dot"></span><span data-status>SEYİRDE</span></div>
          <button class="sound-toggle" type="button" data-sound aria-pressed="false" aria-label="Sesi aç">SES KAPALI</button>
          <button class="weather-toggle" type="button" data-weather aria-label="Deniz durumunu değiştir">DENİZ: SAKİN</button>
          <button class="night-toggle" type="button" data-night aria-pressed="false" aria-label="Gece seyrini aç">GECE: KAPALI</button>
        </div>
      </header>
      <section class="mission-panel" aria-label="Aktif görev">
        <div class="mission-copy">
          <span class="eyebrow">AKTİF ROTA</span>
          <strong data-objective>YÜKÜ LİMANA TESLİM ET</strong>
          <span data-message class="mission-message">İlk limana doğru yola çık</span>
        </div>
        <div class="target-readout">
          <span class="target-arrow" data-target-arrow aria-hidden="true">↑</span>
          <span class="eyebrow">HEDEF LİMAN</span>
          <strong data-target-distance>—</strong>
          <span class="instrument-caption" data-target-bearing>000° kerteriz</span>
        </div>
      </section>
      <section class="instrument-panel" aria-label="Gemi göstergeleri">
        <div class="speed-block">
          <span class="eyebrow">SUYA GÖRE HIZ</span>
          <div class="speed-readout"><strong data-speed>0.0</strong><span>KN</span></div>
          <div class="speed-track"><span data-speed-bar></span></div>
        </div>
        <div class="instrument-grid">
          <div class="instrument">
            <span class="eyebrow">PUSULA</span>
            <strong class="heading-value" data-heading>000°</strong>
            <span class="instrument-caption" data-compass>K · KUZEY</span>
          </div>
          <div class="instrument">
            <span class="eyebrow">DÜMEN</span>
            <div class="rudder-readout"><span data-rudder>-</span><i class="rudder-dial"><b data-rudder-needle></b></i><span>+</span></div>
            <span class="instrument-caption">İSKELE <span class="caption-gap">SANCAK</span></span>
          </div>
          <div class="instrument throttle-instrument">
            <span class="eyebrow">MOTOR</span>
            <strong class="throttle-value" data-throttle>0%</strong>
            <div class="throttle-track"><span data-throttle-bar></span></div>
            <span class="instrument-caption" data-engine-state>NÖTR</span>
          </div>
        </div>
        <div class="dock-status"><span data-dock-status>ROTADA</span><span class="dock-separator">·</span><span>2 KN ALTINDA YANAŞ</span></div>
      </section>
      <section class="fleet-panel" aria-label="Gemi durumu, yakıt ve yük">
        <div class="hull-readout"><span class="eyebrow">GÖVDE SAĞLIĞI</span><strong data-hull>100%</strong></div>
        <div class="hull-track"><span data-hull-bar></span></div>
        <div class="fuel-readout"><span class="eyebrow" data-fuel-label>YAKIT</span><strong data-fuel>260 L</strong><span class="eyebrow fuel-percent" data-fuel-percent>%100</span></div>
        <div class="fuel-track"><span data-fuel-bar></span></div>
        <div class="cargo-readout"><span class="eyebrow">YÜK</span><strong data-cargo>70 TON</strong><span class="instrument-caption" data-cargo-status>YÜKLÜ</span></div>
        <div class="score-readout"><span class="eyebrow">ROTA</span><strong data-route-progress>1/3</strong><span class="eyebrow score-label">PUAN</span><strong data-score>0000</strong></div>
      </section>
      <section class="minimap-panel" data-minimap-panel aria-label="Seyir radarı">
        <div class="minimap-heading"><span class="eyebrow">RADAR</span><button type="button" data-radar aria-pressed="true">GİZLE</button></div>
        <canvas data-minimap aria-label="Gemi, adalar ve limanları gösteren harita"></canvas>
      </section>
      <footer class="controls-hint">
        <span><kbd>W</kbd><kbd>S</kbd> GAZ</span>
        <span><kbd>A</kbd><kbd>D</kbd> DÜMEN</span>
        <span><kbd>SPACE</kbd> FREN</span>
        <span><kbd>M</kbd> DENİZ</span>
        <span><kbd>N</kbd> GECE</span>
        <button class="restart-button" type="button" data-restart>R · YENİDEN BAŞLAT</button>
        <span class="mouse-hint">SÜRÜKLE: BAKIŞ · TEKERLEK: YAKINLAŞTIR</span>
      </footer>
    `;

    this.speed = container.querySelector('[data-speed]');
    this.speedBar = container.querySelector('[data-speed-bar]');
    this.heading = container.querySelector('[data-heading]');
    this.compass = container.querySelector('[data-compass]');
    this.rudder = container.querySelector('[data-rudder]');
    this.rudderNeedle = container.querySelector('[data-rudder-needle]');
    this.throttle = container.querySelector('[data-throttle]');
    this.throttleBar = container.querySelector('[data-throttle-bar]');
    this.engineState = container.querySelector('[data-engine-state]');
    this.objective = container.querySelector('[data-objective]');
    this.message = container.querySelector('[data-message]');
    this.targetDistance = container.querySelector('[data-target-distance]');
    this.targetBearing = container.querySelector('[data-target-bearing]');
    this.targetArrow = container.querySelector('[data-target-arrow]');
    this.dockStatus = container.querySelector('[data-dock-status]');
    this.hull = container.querySelector('[data-hull]');
    this.hullBar = container.querySelector('[data-hull-bar]');
    this.score = container.querySelector('[data-score]');
    this.routeProgress = container.querySelector('[data-route-progress]');
    this.fuel = container.querySelector('[data-fuel]');
    this.fuelLabel = container.querySelector('[data-fuel-label]');
    this.fuelPercent = container.querySelector('[data-fuel-percent]');
    this.fuelBar = container.querySelector('[data-fuel-bar]');
    this.cargo = container.querySelector('[data-cargo]');
    this.cargoStatus = container.querySelector('[data-cargo-status]');
    this.status = container.querySelector('[data-status]');
    this.soundButton = container.querySelector('[data-sound]');
    this.weatherButton = container.querySelector('[data-weather]');
    this.nightButton = container.querySelector('[data-night]');
    this.nightMode = false;
    this.radarButton = container.querySelector('[data-radar]');
    this.minimap = world
      ? new Minimap(
        container.querySelector('[data-minimap-panel]'),
        container.querySelector('[data-minimap]'),
        world,
      )
      : null;
    if (this.minimap && window.matchMedia('(max-width: 580px)').matches) {
      this.minimap.setVisible(false);
      this.radarButton.textContent = 'GÖSTER';
      this.radarButton.setAttribute('aria-pressed', 'false');
    }

    this.handleSoundClick = () => {
      const enabled = !this.soundEnabled;
      const activated = this.onSoundToggle(enabled);
      if (activated) this.setSoundEnabled(enabled);
    };
    this.handleWeatherClick = () => this.onWeatherToggle();
    this.handleNightClick = () => {
      const enabled = !this.nightMode;
      if (this.onNightToggle(enabled)) this.setNightMode(enabled);
    };
    this.handleRadarClick = () => {
      const visible = this.minimap?.toggle() ?? false;
      this.radarButton.textContent = visible ? 'GİZLE' : 'GÖSTER';
      this.radarButton.setAttribute('aria-pressed', String(visible));
    };
    this.restartButton = container.querySelector('[data-restart]');
    this.restartHandler = onRestart;
    this.soundButton.addEventListener('click', this.handleSoundClick);
    this.weatherButton.addEventListener('click', this.handleWeatherClick);
    this.nightButton.addEventListener('click', this.handleNightClick);
    this.radarButton.addEventListener('click', this.handleRadarClick);
    this.restartButton.addEventListener('click', this.restartHandler);
  }

  setSoundEnabled(enabled) {
    this.soundEnabled = enabled;
    this.soundButton.textContent = enabled ? 'SES AÇIK' : 'SES KAPALI';
    this.soundButton.setAttribute('aria-pressed', String(enabled));
    this.soundButton.setAttribute('aria-label', enabled ? 'Sesi kapat' : 'Sesi aç');
  }

  setNightMode(enabled) {
    this.nightMode = enabled;
    this.nightButton.textContent = enabled ? 'GECE: AÇIK' : 'GECE: KAPALI';
    this.nightButton.setAttribute('aria-pressed', String(enabled));
    this.nightButton.setAttribute('aria-label', enabled ? 'Gündüz seyrine geç' : 'Gece seyrine geç');
  }

  update(ship, mission, weather) {
    const speed = Math.abs(ship.speedKnots);
    const rudderDegrees = Math.round(ship.rudder * 180 / Math.PI);
    const heading = Math.round(ship.headingDegrees) % 360;
    const compassIndex = Math.round(heading / 45) % compassPoints.length;
    const navigation = mission.getNavigation(ship);
    const relativeBearing = ((navigation.bearing - ship.headingDegrees + 540) % 360) - 180;
    let dockingLabel = 'ROTADA · YANAŞMA GÜVENLİ';
    if (mission.routeComplete) dockingLabel = 'ROTA TAMAMLANDI';
    else if (navigation.inBerth) {
      const labels = {
        DOCK_TOO_FAST: 'YANAŞMA HIZI FAZLA',
        BERTH_READY: 'YANAŞMAYA HAZIR',
        BERTH_ALIGN: 'İSKELEYLE HİZALA',
      };
      dockingLabel = labels[navigation.status] ?? 'ROTADA';
    } else if (!navigation.speedSafe) dockingLabel = 'LİMANA YAVAŞLA';
    const engineState = ship.anchorEngaged
      ? 'ACİL FREN'
      : ship.throttle > 0.03
        ? 'İLERİ'
        : ship.throttle < -0.03
          ? 'GERİ'
          : 'NÖTR';

    this.speed.textContent = speed.toFixed(1);
    this.speedBar.style.width = `${Math.min(speed / 26, 1) * 100}%`;
    this.heading.textContent = `${String(heading).padStart(3, '0')}°`;
    this.compass.textContent = `${compassPoints[compassIndex]} · ${compassNames[compassIndex]}`;
    this.rudder.textContent = `${Math.abs(rudderDegrees)}°`;
    this.rudderNeedle.style.transform = `rotate(${rudderDegrees}deg)`;
    this.throttle.textContent = `${Math.round(Math.abs(ship.throttle) * 100)}%`;
    this.throttleBar.style.width = `${Math.abs(ship.throttle) * 100}%`;
    this.throttleBar.classList.toggle('reverse', ship.throttle < -0.03);
    this.engineState.textContent = engineState;
    this.objective.textContent = mission.objective;
    this.message.textContent = mission.fuelWarning && mission.messageTimer <= 0
      ? mission.fuelWarning
      : mission.messageTimer > 0
        ? mission.message
      : navigation.inBerth
        ? dockingLabel
        : 'Sonraki teslimat için kerterizi takip et';
    this.targetDistance.textContent = formatDistance(navigation.distance);
    this.targetBearing.textContent = `${String(Math.round(navigation.bearing) % 360).padStart(3, '0')}° · ${Math.abs(Math.round(relativeBearing))}° ${relativeBearing < 0 ? 'İSKELE' : 'SANCAK'}`;
    this.targetArrow.style.transform = `rotate(${relativeBearing}deg)`;
    this.dockStatus.textContent = dockingLabel;
    this.dockStatus.classList.toggle('safe', navigation.speedSafe);
    this.dockStatus.classList.toggle('unsafe', !navigation.speedSafe && !mission.routeComplete);
    this.hull.textContent = `%${Math.round(mission.hullIntegrity)}`;
    this.hullBar.style.width = `${mission.hullIntegrity}%`;
    this.hullBar.classList.toggle('damaged', mission.hullIntegrity < 40);
    this.routeProgress.textContent = mission.progressLabel;
    this.score.textContent = String(mission.score).padStart(4, '0');
    this.fuel.textContent = `${Math.round(mission.fuelLiters)} L`;
    this.fuelPercent.textContent = `%${Math.round(mission.fuelPercent)}`;
    this.fuelLabel.textContent = mission.refueling ? 'İKMAL' : 'YAKIT';
    this.fuelBar.style.width = `${mission.fuelPercent}%`;
    this.fuelBar.classList.toggle('low', mission.fuelPercent <= 30);
    this.cargo.textContent = `${mission.cargoTons} TON`;
    this.cargoStatus.textContent = mission.cargoStatus;
    this.cargoStatus.classList.toggle('unloaded', mission.cargoTons === 0);
    if (weather) {
      const seaNames = { CALM: 'SAKİN', BREEZE: 'ÇALKANTILI', SQUALL: 'FIRTINA' };
      this.weatherButton.textContent = `DENİZ: ${seaNames[weather.shortName] ?? 'SAKİN'}`;
      this.weatherButton.setAttribute('aria-label', `Deniz durumu: ${weather.modeName}. Değiştirmek için etkinleştir`);
    }
    this.nightButton.textContent = this.nightMode ? 'GECE: AÇIK' : 'GECE: KAPALI';
    this.minimap?.update(ship, mission);
    if (mission.hullIntegrity <= 0) this.status.textContent = 'GEMİ HASARLI';
    else if (mission.routeComplete) this.status.textContent = 'ROTA TAMAM';
    else if (ship.anchorEngaged) this.status.textContent = 'FRENLEMEDE';
    else if (navigation.inBerth && navigation.speedSafe && navigation.aligned) this.status.textContent = 'YANAŞIYOR';
    else this.status.textContent = 'SEYİRDE';
  }

  resize() {
    this.minimap?.resize();
  }

  dispose() {
    this.soundButton.removeEventListener('click', this.handleSoundClick);
    this.weatherButton.removeEventListener('click', this.handleWeatherClick);
    this.nightButton.removeEventListener('click', this.handleNightClick);
    this.radarButton.removeEventListener('click', this.handleRadarClick);
    this.restartButton.removeEventListener('click', this.restartHandler);
    this.minimap?.setVisible(false);
  }
}
