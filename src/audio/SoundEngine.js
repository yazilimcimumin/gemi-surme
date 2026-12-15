function smoothGain(gain, value, context) {
  const now = context.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setTargetAtTime(value, now, 0.12);
}

export class SoundEngine {
  constructor() {
    this.context = null;
    this.master = null;
    this.enabled = false;
    this.engineOscillator = null;
    this.engineOvertone = null;
    this.engineGain = null;
    this.waterGain = null;
    this.noiseSource = null;
  }

  setEnabled(enabled) {
    if (!enabled) {
      this.enabled = false;
      if (this.context && this.master) smoothGain(this.master, 0, this.context);
      return true;
    }

    if (!this.context) {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      this.context = new AudioContext();
      this.createSoundBed();
    }

    this.enabled = true;
    if (this.context.state === 'suspended') this.context.resume();
    smoothGain(this.master, 0.58, this.context);
    return true;
  }

  createSoundBed() {
    const context = this.context;
    this.master = context.createGain();
    this.master.gain.value = 0;
    this.master.connect(context.destination);

    this.engineGain = context.createGain();
    this.engineGain.gain.value = 0.045;
    this.engineOscillator = context.createOscillator();
    this.engineOscillator.type = 'sawtooth';
    this.engineOscillator.frequency.value = 54;
    this.engineOvertone = context.createOscillator();
    this.engineOvertone.type = 'sine';
    this.engineOvertone.frequency.value = 108;
    const lowpass = context.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 180;
    this.engineOscillator.connect(lowpass);
    this.engineOvertone.connect(lowpass);
    lowpass.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOscillator.start();
    this.engineOvertone.start();

    const noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = noiseBuffer.getChannelData(0);
    for (let index = 0; index < samples.length; index += 1) {
      samples[index] = (Math.random() * 2 - 1) * 0.18;
    }
    this.noiseSource = context.createBufferSource();
    this.noiseSource.buffer = noiseBuffer;
    this.noiseSource.loop = true;
    const waterFilter = context.createBiquadFilter();
    waterFilter.type = 'lowpass';
    waterFilter.frequency.value = 520;
    this.waterGain = context.createGain();
    this.waterGain.gain.value = 0.11;
    this.noiseSource.connect(waterFilter);
    waterFilter.connect(this.waterGain);
    this.waterGain.connect(this.master);
    this.noiseSource.start();
  }

  update(ship) {
    if (!this.enabled || !this.context) return;
    const speed = Math.abs(ship.speed);
    const throttle = Math.abs(ship.throttle);
    const frequency = 44 + throttle * 46 + Math.min(speed, 14) * 2.8;
    this.engineOscillator.frequency.setTargetAtTime(frequency, this.context.currentTime, 0.16);
    this.engineOvertone.frequency.setTargetAtTime(frequency * 2.02, this.context.currentTime, 0.16);
    smoothGain(this.engineGain, 0.012 + throttle * 0.042 + Math.min(speed / 90, 0.035), this.context);
    smoothGain(this.waterGain, 0.045 + Math.min(speed / 90, 0.12), this.context);
  }

  playEvent(type) {
    if (!this.enabled || !this.context) return;
    const context = this.context;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const delivery = type === 'delivery' || type === 'victory';
    oscillator.type = delivery ? 'sine' : 'triangle';
    oscillator.frequency.setValueAtTime(delivery ? 660 : 240, now);
    oscillator.frequency.exponentialRampToValueAtTime(delivery ? 990 : 115, now + (delivery ? 0.55 : 0.32));
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(delivery ? 0.12 : 0.16, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (delivery ? 0.7 : 0.45));
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + (delivery ? 0.72 : 0.48));
  }

  dispose() {
    if (!this.context) return;
    this.engineOscillator.stop();
    this.engineOvertone.stop();
    this.noiseSource.stop();
    this.context.close().catch((error) => {
      console.error('Unable to close the Web Audio context cleanly.', error);
    });
    this.enabled = false;
  }
}
