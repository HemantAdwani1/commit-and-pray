/* LAST LIGHT - audio.js : procedural Web Audio sound effects + ambient music (no asset files) */
(function (LL) {
  'use strict';

  let ctx = null, master = null, sfxG = null, musicG = null;
  let noiseBuf = null, musicTimer = 0, nextT = 0, step = 0;
  const last = {};   // per-sound rate limiting

  const BASS = [55, 55, 43.65, 49];
  const PING = [440, 523.25, 587.33, 659.25, 783.99, 880];

  function settings() { return LL.Storage.data.settings; }

  function tone(freq, t, dur, type, vol, end, dest) {
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (end) o.frequency.exponentialRampToValueAtTime(Math.max(1, end), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(0.02, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || sfxG);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function noise(t, dur, vol, f0, f1) {
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(sfxG);
    src.start(t); src.stop(t + dur + 0.05);
  }

  function arp(notes, gap, type, vol, dur) {
    const t = ctx.currentTime;
    notes.forEach((n, i) => tone(n, t + i * gap, dur || 0.22, type || 'triangle', vol || 0.12));
  }

  const SFX = {
    click()    { tone(660, ctx.currentTime, 0.07, 'square', 0.07); },
    hover()    { tone(440, ctx.currentTime, 0.04, 'sine', 0.035); },
    light()    { const t = ctx.currentTime; tone(300, t, 0.1, 'square', 0.06, 640); },
    burst()    { const t = ctx.currentTime; noise(t, 0.35, 0.35, 5000, 200); tone(520, t, 0.3, 'sawtooth', 0.12, 90); },
    nopower()  { tone(140, ctx.currentTime, 0.1, 'square', 0.07, 100); },
    detect()   { tone(880, ctx.currentTime, 0.08, 'triangle', 0.045, 1040); },
    warn()     { tone(260, ctx.currentTime, 0.12, 'square', 0.04, 200); },
    hit()      { tone(240, ctx.currentTime, 0.07, 'square', 0.07, 120); },
    kill()     { const t = ctx.currentTime; noise(t, 0.22, 0.2, 3500, 300); tone(420, t, 0.18, 'triangle', 0.1, 90); },
    pickup()   { const t = ctx.currentTime; tone(660, t, 0.1, 'sine', 0.12); tone(990, t + 0.07, 0.16, 'sine', 0.12); },
    power()    { arp([523, 659, 784], 0.06, 'triangle', 0.12, 0.18); },
    crystal()  { arp([784, 988, 1175, 1568], 0.07, 'sine', 0.12, 0.3); },
    hurt()     { const t = ctx.currentTime; tone(150, t, 0.28, 'sawtooth', 0.14, 55); noise(t, 0.15, 0.15, 1500, 200); },
    shield()   { tone(200, ctx.currentTime, 0.12, 'triangle', 0.1, 420); },
    step()     { const t = ctx.currentTime; noise(t, 0.04, 0.035, 700, 200); },
    blackout() { tone(90, ctx.currentTime, 0.9, 'sawtooth', 0.1, 40); },
    boss()     { const t = ctx.currentTime; tone(80, t, 1.0, 'sawtooth', 0.16, 38); noise(t, 0.8, 0.12, 900, 80); },
    wave()     { arp([392, 523], 0.12, 'square', 0.07, 0.2); },
    complete() { arp([523, 659, 784, 1047, 1319], 0.11, 'triangle', 0.14, 0.4); },
    gameover() { arp([392, 330, 262, 196], 0.22, 'sawtooth', 0.1, 0.5); },
    victory()  { arp([392, 523, 659, 784, 1047, 784, 1047, 1319, 1568], 0.14, 'triangle', 0.14, 0.55); }
  };

  const MIN_GAP = { hover: 0.05, step: 0.2, detect: 0.3, hit: 0.05, warn: 0.15, kill: 0.04, shield: 0.1 };

  function applyVolumes() {
    if (!ctx) return;
    const s = settings(), t = ctx.currentTime;
    master.gain.setTargetAtTime(Math.max(0, Math.min(1, s.master)), t, 0.03);
    sfxG.gain.setTargetAtTime(s.sfx ? 1 : 0, t, 0.03);
    musicG.gain.setTargetAtTime(s.music ? 0.55 : 0, t, 0.2);
  }

  function scheduleMusic() {
    if (!ctx) return;
    const beat = 0.34;
    while (nextT < ctx.currentTime + 0.35) {
      if (nextT < ctx.currentTime) nextT = ctx.currentTime + 0.05;
      const s = step++;
      if (s % 8 === 0) {
        const b = BASS[(s / 8 | 0) % 4];
        tone(b, nextT, beat * 8.2, 'sine', 0.2, 0, musicG);
        tone(b * 2, nextT, beat * 8.2, 'triangle', 0.045, 0, musicG);
      }
      if (s % 4 === 2 && Math.random() < 0.55) {
        tone(PING[(Math.random() * PING.length) | 0], nextT, 1.1, 'sine', 0.05, 0, musicG);
      }
      nextT += beat;
    }
  }

  LL.Audio = {
    /** Must be called from a user gesture (click/touch/key). Safe to call repeatedly. */
    init() {
      if (ctx) {
        if (ctx.state === 'suspended') ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { ctx = new AC(); } catch (e) { ctx = null; return; }
      master = ctx.createGain(); sfxG = ctx.createGain(); musicG = ctx.createGain();
      sfxG.connect(master); musicG.connect(master); master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      applyVolumes();
      nextT = ctx.currentTime + 0.1;
      musicTimer = setInterval(scheduleMusic, 120);
    },

    play(name) {
      if (!ctx || !settings().sfx || ctx.state !== 'running') return;
      const now = ctx.currentTime, gap = MIN_GAP[name] || 0;
      if (gap && last[name] && now - last[name] < gap) return;
      last[name] = now;
      const fn = SFX[name];
      if (fn) { try { fn(); } catch (e) { /* audio must never break gameplay */ } }
    },

    refresh: applyVolumes,

    suspend() { if (ctx && ctx.state === 'running') ctx.suspend(); },
    resume()  { if (ctx && ctx.state === 'suspended') ctx.resume(); },

    destroy() {
      clearInterval(musicTimer);
      if (ctx) { ctx.close(); ctx = null; }
    }
  };
})(window.LL = window.LL || {});
