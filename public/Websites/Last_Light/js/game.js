/* LAST LIGHT - game.js : game state machine, update loop, spawning, objectives, scoring */
(function (LL) {
  'use strict';

  const TYPES = () => LL.ENEMY_TYPES;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const G = LL.Game = {
    canvas: null, ctx: null,
    state: 'menu',            // menu | playing | paused | dying | outro | complete | over | victory
    mode: 'campaign', levelId: 1, lvl: null,
    W: 1280, H: 720,
    player: null, enemies: [], pickups: [], obstacles: [],
    diff: { hp: 1, speed: 1, dmg: 1, aggr: 1 },
    lightRange: 300, drain: 1.5,
    stats: null, score: 0, result: null,
    view: { k: 1, ox: 0, oy: 0, pw: 1, ph: 1 }, dpr: 1, pixelScale: 1,
    shakeAmt: 0, dirty: true, raf: 0, last: 0,
    slowFrames: 0, fastFrames: 0, mt: 0
  };

  // ------------------------------------------------------------------ setup
  G.init = function () {
    G.canvas = document.getElementById('game');
    G.ctx = G.canvas.getContext('2d', { alpha: false });
    G.toWorld = function (cx, cy) {
      const s = G.canvas.width / Math.max(1, window.innerWidth);
      return { x: (cx * s - G.view.ox) / G.view.k, y: (cy * s - G.view.oy) / G.view.k };
    };
    G.say = (msg, color) => LL.UI.toast(msg, color);
    G.shake = n => { G.shakeAmt = Math.max(G.shakeAmt, n); };
    G.addScore = n => { G.score += n; };
    G.initMenuBG();
    G.onResize = () => G.resize();
    window.addEventListener('resize', G.onResize);
    window.addEventListener('orientationchange', () => setTimeout(G.onResize, 150));
    document.addEventListener('visibilitychange', () => { if (document.hidden) G.pause(); });
    G.resize();
    G.startLoop();
  };

  G.destroy = function () {
    cancelAnimationFrame(G.raf); G.raf = 0;
    window.removeEventListener('resize', G.onResize);
    LL.Controls.destroy();
    LL.Audio.destroy();
  };

  G.resize = function () {
    const cw = Math.max(1, window.innerWidth), ch = Math.max(1, window.innerHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 2) * G.pixelScale;
    const cap = 2.6e6;                               // keep fill-rate sane on big hi-dpi screens
    if (cw * ch * dpr * dpr > cap) dpr = Math.sqrt(cap / (cw * ch));
    const pw = Math.max(1, Math.round(cw * dpr)), ph = Math.max(1, Math.round(ch * dpr));
    G.canvas.width = pw; G.canvas.height = ph;
    G.dpr = dpr;
    const k = Math.min(pw / G.W, ph / G.H);
    G.view = { k, ox: (pw - G.W * k) / 2, oy: (ph - G.H * k) / 2, pw, ph };
    LL.Lighting.resize(pw, ph);
    G.dirty = true;
  };

  G.startLoop = function () {
    if (G.raf) return;                               // never run two loops
    G.last = performance.now();
    const frame = t => {
      G.raf = requestAnimationFrame(frame);
      let dt = (t - G.last) / 1000; G.last = t;
      if (!(dt > 0)) dt = 0.016;
      G.perf(dt);
      dt = Math.min(dt, 0.05);
      G.tick(dt);
    };
    G.raf = requestAnimationFrame(frame);
  };

  /** Automatic quality: shrink render resolution / particle count if frames stay slow. */
  G.perf = function (dt) {
    if (G.state !== 'playing') { G.slowFrames = 0; return; }
    if (dt > 0.026) G.slowFrames++; else G.slowFrames = Math.max(0, G.slowFrames - 2);
    if (G.slowFrames > 90) {
      G.slowFrames = 0;
      if (LL.Particles.scale > 0.5) LL.Particles.scale = 0.5;
      else if (G.pixelScale > 0.6) { G.pixelScale = Math.max(0.6, G.pixelScale - 0.15); G.resize(); }
    }
  };

  G.tick = function (dt) {
    switch (G.state) {
      case 'playing': G.update(dt); G.render(); LL.UI.hud(G); break;
      case 'dying': G.updateDying(dt); G.render(); break;
      case 'outro': G.updateOutro(dt); G.render(); break;
      case 'victory': G.updateVictory(dt); G.render(); break;
      case 'paused': case 'complete': case 'over':
        if (G.dirty) { G.render(); G.dirty = false; }
        break;
      default: G.drawMenuBG(dt);
    }
  };

  // ------------------------------------------------------------- run setup
  function makeRng(seed) {
    let s = seed >>> 0 || 1;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  G.makeObstacles = function (n, seed) {
    const rnd = makeRng(seed), out = [];
    for (let tries = 0; out.length < n && tries < 400; tries++) {
      const r = 20 + rnd() * 16;
      const x = 80 + rnd() * (G.W - 160), y = 80 + rnd() * (G.H - 160);
      if (Math.hypot(x - G.W / 2, y - G.H / 2) < 150 + r) continue;    // keep the spawn clear
      let ok = true;
      for (const o of out) if (Math.hypot(x - o.x, y - o.y) < o.r + r + 90) { ok = false; break; }
      if (ok) out.push({ x, y, r });
    }
    return out;
  };

  G.start = function (mode, id) {
    G.mode = mode; G.levelId = id || 0;
    const lv = mode === 'campaign' ? LL.LEVELS[id - 1] : mode === 'endless' ? LL.ENDLESS : LL.PRACTICE;
    G.lvl = lv;
    G.diff = Object.assign({}, lv.diff);
    const a = window.innerWidth / Math.max(1, window.innerHeight);
    if (a >= 1.1) { G.W = 1280; G.H = 720; }
    else { G.W = 560; G.H = Math.round(Math.min(1000, Math.max(760, 560 / a))); }
    G.obstacles = G.makeObstacles(lv.obstacles, mode === 'campaign' ? id * 7919 : (Math.random() * 1e9) | 0);
    G.enemies = []; G.pickups = [];
    G.stats = { time: 0, kills: 0, damage: 0, batteries: 0, bursts: 0, byType: {} };
    G.score = 0; G.result = null; G.recorded = false; G.shakeAmt = 0;
    G.lightRange = lv.lightRange; G.drain = lv.drain;
    G.player = new LL.Player(G);
    LL.Particles.clear();
    LL.Particles.scale = 1;

    const L = LL.Lighting, beam = LL.Storage.currentBeam();
    L.color = beam.rgb; L.darkness = lv.darkness; L.ambient = lv.ambient;
    L.boost = 0; L.burstT = 0; L.flicker = 1;

    G.spT = 2.0; G.supplyT = lv.supply.every * 0.6; G.blackT = 0; G.blackIn = 14 + Math.random() * 6;
    G.waveState = 'none'; G.wave = 0; G.queue = []; G.waveT = 0;
    G.useWaves = lv.obj.type === 'waves' || lv.obj.type === 'boss' || lv.obj.type === 'endless';
    G.tStep = 0; G.tSpawned = false; G.tLeft = 5; G.tTimer = 0;
    G.dyingT = 0; G.outroT = 0; G.hintText = '';

    LL.Controls.reset();
    LL.Controls.enabled = true;
    LL.Audio.init();
    G.state = 'playing';
    G.resize();
    LL.UI.enterGame(G);

    if (lv.tutorial) { G.setHint(G.tutText(0)); }
    else if (G.useWaves) { G.startWave(1); }
    else { LL.UI.banner(lv.name, lv.desc); }
    if (mode === 'practice') { G.say('Press 1-4 to summon enemies', '#9fd8ff'); }
    if (lv.tutorial) LL.UI.banner(lv.name, lv.desc);
  };

  G.restart = function () { G.start(G.mode, G.levelId); };

  G.nextLevel = function () {
    if (G.levelId < 8) G.start('campaign', G.levelId + 1); else G.toMenu();
  };

  G.toMenu = function () {
    G.leaveRun();
    G.state = 'menu';
    LL.Controls.enabled = false; LL.Controls.reset();
    LL.UI.leaveGame();
    LL.UI.show('menu');
    G.W = 1280; G.H = 720; G.resize();
  };

  /** Save Endless / Practice records exactly once per run. */
  G.leaveRun = function () {
    if (G.recorded || !G.stats) return;
    if (G.mode === 'endless') {
      G.recorded = true;
      G.newBest = LL.Storage.recordEndless(G.wave, G.score, G.stats.kills);
    } else if (G.mode === 'practice') {
      G.recorded = true;
      LL.Storage.recordPractice(G.stats.time, G.stats.kills);
    }
  };

  // --------------------------------------------------------- pause / resume
  G.pause = function () {
    if (G.state !== 'playing') return;
    G.state = 'paused'; G.dirty = true;
    LL.Controls.enabled = false; LL.Controls.reset();
    LL.UI.show('pause');
  };
  G.resume = function () {
    if (G.state !== 'paused') return;
    G.state = 'playing';
    LL.Controls.reset(); LL.Controls.enabled = true;
    LL.UI.hideScreens();
    G.last = performance.now();
  };
  G.onEsc = function () {
    if (G.state === 'playing') G.pause();
    else if (G.state === 'paused') G.resume();
    else if (G.state === 'menu' && LL.UI.current && LL.UI.current !== 'menu') { LL.Audio.play('click'); LL.UI.show('menu'); }
  };

  // -------------------------------------------------------------- spawning
  G.pickType = function (mix, t) {
    let total = 0;
    for (const m of mix) if (t >= m[2]) total += m[1];
    let r = Math.random() * total;
    for (const m of mix) {
      if (t < m[2]) continue;
      r -= m[1];
      if (r <= 0) return m[0];
    }
    return mix[0][0];
  };

  G.freeSpot = function (minDist, margin) {
    const p = G.player;
    for (let i = 0; i < 24; i++) {
      const x = margin + Math.random() * (G.W - margin * 2), y = margin + Math.random() * (G.H - margin * 2);
      if (Math.hypot(x - p.x, y - p.y) < minDist) continue;
      let ok = true;
      for (const o of G.obstacles) if (Math.hypot(x - o.x, y - o.y) < o.r + 30) { ok = false; break; }
      if (ok) return { x, y };
    }
    // fallback: the corner farthest from the player
    const cx = p.x < G.W / 2 ? G.W - margin : margin, cy = p.y < G.H / 2 ? G.H - margin : margin;
    return { x: cx, y: cy };
  };

  G.spawnEnemy = function (type, x, y, opts) {
    if (G.enemies.length >= 48) return null;
    if (x === undefined) {
      const minD = Math.min(340, Math.hypot(G.W, G.H) * 0.3);
      const s = G.freeSpot(minD, 36); x = s.x; y = s.y;
    }
    const e = new LL.Enemy(G, type, clamp(x, 20, G.W - 20), clamp(y, 20, G.H - 20), opts);
    G.enemies.push(e);
    return e;
  };

  G.spawnPickup = function (kind, x, y) {
    if (x === undefined) { const s = G.freeSpot(110, 60); x = s.x; y = s.y; }
    G.pickups.push(new LL.Pickup(kind, x, y));
  };

  G.maxAlive = function () {
    const lv = G.lvl;
    if (G.mode === 'endless') return Math.min(lv.maxCap, lv.max + Math.floor(G.wave / 2));
    return lv.max;
  };

  // ------------------------------------------------------------------ waves
  G.startWave = function (n) {
    const lv = G.lvl;
    G.wave = n; G.waveState = 'fight'; G.spT = 1.2;
    let size, mix = lv.mix;
    if (G.mode === 'endless') {
      size = 4 + n * 2;
      const d = G.diff;
      d.hp = Math.min(3, 1 + 0.07 * (n - 1));
      d.speed = Math.min(1.5, 0.95 + 0.025 * n);
      d.dmg = Math.min(1.5, 1 + 0.02 * n);
      d.aggr = Math.min(1.6, 1 + 0.025 * n);
    } else {
      size = lv.waveBase + (n - 1) * lv.waveGrow;
    }
    G.queue = [];
    for (let i = 0; i < size; i++) G.queue.push(G.pickType(mix, n));
    if (G.mode === 'endless' && n % 10 === 0) {
      G.spawnEnemy('boss', undefined, undefined, { hpMul: 0.6 + n / 50 });
      G.say('A boss emerges!', '#ff8ad8'); LL.Audio.play('boss');
    }
    LL.Audio.play('wave');
    if (G.mode === 'endless') LL.UI.banner('Wave ' + n, 'Best: wave ' + Math.max(LL.Storage.data.endless.bestWave, n - 1));
    else if (n === 1) LL.UI.banner(lv.name, lv.desc);
    else LL.UI.banner('Wave ' + n, '');
  };

  G.waveCleared = function () {
    const lv = G.lvl, o = lv.obj;
    G.addScore(G.wave * 50);
    LL.Particles.text(G.player.x, G.player.y - 30, 'Wave cleared +' + G.wave * 50, '#9dffcf');
    if (o.type === 'waves' && G.wave >= o.count) { G.completeLevel(); return; }
    if (o.type === 'boss' && G.wave >= o.waves) {
      G.waveState = 'boss';
      G.spawnEnemy('boss', G.W / 2, G.player.y < G.H / 2 ? G.H - 120 : 120, { hpMul: 0.8 });
      LL.UI.banner('UMBRA', 'Hit it with your light!');
      LL.Audio.play('boss'); G.shake(12);
      G.spawnPickup('battery'); G.spawnPickup('health');
      return;
    }
    G.waveState = 'break'; G.waveT = 3.5;
    G.waveReward();
  };

  G.waveReward = function () {
    const p = G.player;
    G.spawnPickup('battery');
    if (p.hp < p.maxHp * 0.85) G.spawnPickup('health');
    const extra = ['orb', 'speed', 'shield'][(Math.random() * 3) | 0];
    G.spawnPickup(extra);
  };

  G.waveTick = function (dt) {
    if (G.waveState === 'break') {
      G.waveT -= dt;
      if (G.waveT <= 0) G.startWave(G.wave + 1);
      return;
    }
    if (G.waveState !== 'fight') return;
    G.spT -= dt;
    if (G.queue.length && G.spT <= 0 && G.enemies.length < G.maxAlive()) {
      G.spawnEnemy(G.queue.pop());
      G.spT = G.lvl.every;
    }
    if (!G.queue.length && G.enemies.length === 0) G.waveCleared();
  };

  // ------------------------------------------------------------- timed spawn
  G.timedTick = function (dt) {
    G.spT -= dt;
    if (G.spT > 0) return;
    const lv = G.lvl, t = G.stats.time, ramp = Math.floor(t / 30);
    G.spT = Math.max(lv.everyMin, lv.every - ramp * 0.25);
    const maxA = Math.min(lv.maxCap, lv.max + ramp * (lv.maxGrow || 0));
    if (G.enemies.length >= maxA) return;
    G.spawnEnemy(G.pickType(lv.mix, t));
  };

  // ---------------------------------------------------------------- tutorial
  G.isTouch = function () {
    return LL.Controls.lastInput === 'touch' || LL.Controls.touchSeen ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  };

  G.tutText = function (step) {
    const t = G.isTouch();
    return [
      t ? 'Drag on the LEFT side of the screen to move' : 'Move with W A S D or the arrow keys',
      t ? 'Drag on the RIGHT side to aim your flashlight' : 'Move the mouse to aim your flashlight',
      t ? 'Tap BURST: a light burst stuns and damages enemies' : 'Press SPACE or click for a Light Burst (uses burst energy)',
      'Collect the glowing battery pack to recharge your flashlight' + (t ? '' : '  -  F / right-click toggles the beam, Q/E or wheel changes focus'),
      'Sweep your beam over the Shadow Crawlers. Light destroys them!'
    ][step];
  };

  G.setHint = function (txt) { G.hintText = txt; LL.UI.hint(txt); };

  G.tutNext = function () {
    G.tStep++;
    LL.Audio.play('power');
    G.say('Nice!', '#9dffcf');
    G.addScore(50);
    G.setHint(G.tutText(G.tStep));
    if (G.tStep === 1) G.player.aimTurn = 0;
  };

  G.tutorialTick = function (dt) {
    const p = G.player, st = G.stats;
    switch (G.tStep) {
      case 0: if (p.dist > 160) G.tutNext(); break;
      case 1: if (p.aimTurn > 2.2) G.tutNext(); break;
      case 2: p.energy = 100; if (st.bursts >= 1) G.tutNext(); break;
      case 3:
        if (!G.tSpawned) { G.tSpawned = true; p.battery = Math.min(p.battery, 55); G.spawnPickup('battery'); }
        if (st.batteries >= 1) G.tutNext();
        else if (!G.pickups.length) G.spawnPickup('battery');
        break;
      case 4:
        G.tTimer -= dt;
        if (G.tTimer <= 0 && G.enemies.length < 2 && st.kills + G.enemies.length < 5) {
          G.spawnEnemy('crawler'); G.tTimer = 2.5;
        }
        if (G.enemies.length === 0 && st.kills >= 5) G.completeLevel();
        break;
    }
  };

  // ---------------------------------------------------------------- supplies
  G.supplyTick = function (dt) {
    const lv = G.lvl, s = lv.supply, p = G.player;
    G.supplyT -= dt;
    if (G.supplyT > 0) return;
    G.supplyT = s.every;
    if (G.pickups.length >= s.maxField + 1) return;
    let kind;
    if (s.bias === 'battery' || p.battery < 45) kind = 'battery';
    else if (p.hp < 60) kind = 'health';
    else if (p.energy < 40) kind = 'orb';
    else kind = ['battery', 'orb', 'speed', 'shield', 'health'][(Math.random() * 5) | 0];
    if (kind === 'battery' && G.pickups.some(k => k.kind === 'battery' && G.pickups.length >= 2)) kind = 'health';
    G.spawnPickup(kind);
  };

  G.rollDrop = function (e) {
    const d = G.lvl.drops;
    if (!d) return;
    let r = Math.random(), mult = e.type === 'brute' ? 2.2 : e.type === 'boss' ? 4 : 1;
    r /= mult;
    for (const k in d) {
      if (r < d[k]) { G.spawnPickup(k, e.x, e.y); return; }
      r -= d[k];
    }
  };

  // ------------------------------------------------------------------ combat
  G.tryBurst = function () {
    const p = G.player, L = LL.Lighting, COST = 34;
    if (p.burstCd > 0) return;
    if (p.energy < COST) {
      LL.Audio.play('nopower');
      if (!G.noEnergyT || G.stats.time - G.noEnergyT > 2) { G.noEnergyT = G.stats.time; G.say('Burst needs energy', '#d9b8ff'); }
      return;
    }
    p.energy -= COST; p.burstCd = 0.8;
    G.stats.bursts++;
    L.angle = p.aim; L.x = p.x; L.y = p.y;
    L.burst();
    LL.Audio.play('burst');
    G.shake(3.5);
    LL.Particles.ring(p.x, p.y, 120, L.color, 0.4, 3);
    LL.Particles.emit(p.x + Math.cos(p.aim) * 30, p.y + Math.sin(p.aim) * 30, { n: 14, color: L.color, speed: 260, life: 0.4, size: 2.4, angle: p.aim, spread: 1.3 });
    for (let i = 0; i < G.enemies.length; i++) {
      const e = G.enemies[i];
      if (e.dead || e.spawnT > 0) continue;
      if (L.inBeam(e.x, e.y, e.r, L.burstSpread, L.burstRange) || (Math.hypot(e.x - p.x, e.y - p.y) < 70 + e.r)) {
        e.damage(3.5, 'burst', Math.atan2(e.y - p.y, e.x - p.x));
      }
    }
  };

  G.onKill = function (e) {
    const st = G.stats, P = LL.Particles, c = e.def.eye;
    st.kills++;
    st.byType[e.type] = (st.byType[e.type] || 0) + 1;
    G.addScore(e.def.score);
    LL.Audio.play('kill');
    const big = e.type === 'boss' ? 3 : e.type === 'brute' ? 1.8 : 1;
    P.emit(e.x, e.y, { n: Math.round(22 * big), color: c, speed: 190 * big, life: 0.7, size: 3 });
    P.emit(e.x, e.y, { n: Math.round(10 * big), color: e.def.body.map(v => Math.min(255, v + 80)), speed: 110, life: 0.8, size: 4 });
    P.ring(e.x, e.y, 50 * big, c, 0.45, 3);
    P.text(e.x, e.y - e.r - 8, '+' + e.def.score, '#ffe9a8');
    G.shake(e.type === 'boss' ? 16 : e.type === 'brute' ? 7 : 2.5);
    if (e.type !== 'boss') G.rollDrop(e);
    if (e.type === 'boss') {
      for (const o of G.enemies) {                  // its minions collapse with it
        if (o !== e && !o.dead) { o.dead = true; P.emit(o.x, o.y, { n: 10, color: o.def.eye, speed: 140, life: 0.6, size: 2.6 }); G.addScore(0); }
      }
      if (G.lvl.obj.type === 'boss') G.completeLevel();
    }
  };

  // ----------------------------------------------------------------- update
  G.update = function (dt) {
    const p = G.player, L = LL.Lighting, C = LL.Controls, st = G.stats, lv = G.lvl;
    st.time += dt;

    p.update(dt);

    // practice: summon enemies with number keys
    if (C.flags.spawn) {
      if (G.mode === 'practice') G.spawnEnemy(['crawler', 'stalker', 'phantom', 'brute'][C.flags.spawn - 1]);
      C.flags.spawn = 0;
    }

    // power surges (Blackout level)
    if (lv.blackouts) {
      G.blackIn -= dt;
      if (G.blackIn <= 0) { G.blackT = 0.9; G.blackIn = 12 + Math.random() * 8; G.say('Power surge!', '#ffd36a'); LL.Audio.play('blackout'); }
      if (G.blackT > 0) G.blackT -= dt;
    }

    // light state
    L.x = p.x; L.y = p.y; L.angle = p.aim; L.range = p.range; L.spread = p.spread;
    L.beamOn = p.beamActive && G.blackT <= 0;
    L.ambient = G.blackT > 0 ? lv.ambient * 0.5 : lv.ambient;
    if (L.beamOn && p.battery < 18) {
      const t = st.time * 31;
      L.flicker = clamp(0.72 + 0.28 * Math.sin(t) * Math.sin(t * 0.37), 0.25, 1) * (p.battery < 6 ? 0.8 : 1);
    } else L.flicker = 1;
    L.update(dt);

    if (C.flags.burst) { C.flags.burst = false; G.tryBurst(); }

    // spawning
    if (lv.tutorial) G.tutorialTick(dt);
    else if (G.useWaves) G.waveTick(dt);
    else G.timedTick(dt);
    if (!lv.tutorial) G.supplyTick(dt);

    // enemies + beam damage
    const es = G.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.dead) continue;
      e.update(dt);
      if (e.spawnT > 0) continue;
      if (e.exposedByLight()) e.exposed = 0.15;
      if (L.beamOn && L.inBeam(e.x, e.y, e.r)) {
        e.lightT = 0.15;
        if (!e.seen) { e.seen = true; LL.Audio.play('detect'); }
        e.damage(p.beamDps * L.flicker * dt, 'beam', p.aim);
      } else if (e.seen && !L.isLit(e.x, e.y, e.r)) e.seen = false;
    }
    let w = 0;
    for (let i = 0; i < es.length; i++) if (!es[i].dead) es[w++] = es[i];
    es.length = w;

    // pickups
    const pk = G.pickups;
    for (let i = 0; i < pk.length; i++) {
      const k = pk[i];
      k.update(dt);
      if (!k.dead && Math.hypot(k.x - p.x, k.y - p.y) < p.r + k.r + 8) k.collect(G);
    }
    w = 0;
    for (let i = 0; i < pk.length; i++) if (!pk[i].dead) pk[w++] = pk[i];
    pk.length = w;

    LL.Particles.update(dt);
    G.shakeAmt = G.shakeAmt > 0.1 ? G.shakeAmt * Math.max(0, 1 - 7 * dt) : 0;

    if (G.state === 'playing') G.checkObjective();
  };

  G.checkObjective = function () {
    const o = G.lvl.obj, st = G.stats;
    switch (o.type) {
      case 'kill': if (st.kills >= o.count) G.completeLevel(); break;
      case 'killType': if ((st.byType[o.enemy] || 0) >= o.count) G.completeLevel(); break;
      case 'collect': if (st.batteries >= o.count) G.completeLevel(); break;
      case 'survive': if (st.time >= o.time) G.completeLevel(); break;
    }
  };

  G.objText = function () {
    const lv = G.lvl, o = lv.obj, st = G.stats, TY = TYPES();
    switch (o.type) {
      case 'tutorial': return 'Tutorial  ' + Math.min(5, G.tStep + 1) + ' / 5';
      case 'kill': return 'Defeat enemies  ' + Math.min(o.count, st.kills) + ' / ' + o.count;
      case 'killType': return 'Defeat ' + TY[o.enemy].name + 's  ' + Math.min(o.count, st.byType[o.enemy] || 0) + ' / ' + o.count;
      case 'collect': return 'Collect batteries  ' + Math.min(o.count, st.batteries) + ' / ' + o.count;
      case 'survive': return 'Survive  ' + Math.max(0, Math.ceil(o.time - st.time)) + 's';
      case 'waves': return 'Survive wave  ' + G.wave + ' / ' + o.count;
      case 'boss': return G.waveState === 'boss' ? 'Defeat Umbra!' : 'Clear wave ' + G.wave + ' / ' + o.waves + ', then face Umbra';
      case 'endless': return 'Wave ' + G.wave + '   -   best ' + LL.Storage.data.endless.bestWave;
      default: return G.isTouch() ? 'Practice: no pressure' : 'Practice  -  keys 1-4 summon enemies';
    }
  };

  // ---------------------------------------------------------- end of a run
  G.playerDied = function () {
    if (G.state !== 'playing') return;
    G.state = 'dying'; G.dyingT = 1.2;
    LL.Controls.enabled = false; LL.Controls.reset();
    const p = G.player;
    LL.Particles.emit(p.x, p.y, { n: 40, color: LL.Lighting.color, speed: 240, life: 1.1, size: 3.4 });
    LL.Particles.ring(p.x, p.y, 160, [255, 90, 90], 0.8, 4);
    G.shake(18);
    LL.Lighting.beamOn = false;
    LL.UI.hudHide();
  };

  G.updateDying = function (dt) {
    G.dyingT -= dt;
    LL.Particles.update(dt);
    LL.Lighting.update(dt);
    G.shakeAmt = Math.max(0, G.shakeAmt * (1 - 5 * dt));
    if (G.dyingT <= 0) G.gameOver();
  };

  G.gameOver = function () {
    G.state = 'over'; G.dirty = true;
    LL.Audio.play('gameover');
    const S = LL.Storage;
    S.data.highScore = Math.max(S.data.highScore, G.score);
    G.leaveRun();
    S.save();
    LL.UI.showOver({
      mode: G.mode, score: G.score, time: G.stats.time, kills: G.stats.kills, wave: G.wave,
      best: S.data.highScore, bestWave: S.data.endless.bestWave, newBest: G.newBest, level: G.lvl.name
    });
  };

  G.completeLevel = function () {
    if (G.state !== 'playing') return;
    const lv = G.lvl, st = G.stats, S = LL.Storage;
    if (G.mode !== 'campaign') return;
    const time = st.time, dmg = Math.round(st.damage);
    const bonuses = [{ name: 'Level complete', pts: 500 }];
    G.addScore(500);
    if (dmg === 0) { bonuses.push({ name: 'No damage taken', pts: 500 }); G.addScore(500); }
    let timeBonus = 0;
    if (lv.star3 === 'time' && lv.par > 0) timeBonus = Math.max(0, Math.floor(lv.par - time)) * 10;
    if (timeBonus > 0) { bonuses.push({ name: 'Time bonus', pts: timeBonus }); G.addScore(timeBonus); }

    const c2 = dmg <= 60;
    const c3 = lv.star3 === 'time' ? time <= lv.par : dmg <= 20;
    const stars = 1 + (c2 ? 1 : 0) + (c3 ? 1 : 0);
    const criteria = [
      { text: 'Complete the level', ok: true },
      { text: 'Take 60 damage or less', ok: c2 },
      { text: lv.star3 === 'time' ? 'Finish in under ' + Math.floor(lv.par / 60) + ':' + String(lv.par % 60).padStart(2, '0') : 'Take 20 damage or less', ok: c3 }
    ];
    const rec = S.recordLevel(lv.id, { score: G.score, stars, time, kills: st.kills });
    G.result = {
      id: lv.id, name: lv.name, score: G.score, kills: st.kills, time, stars, bonuses, criteria,
      newBest: rec.newBest, beams: rec.fresh, final: lv.id === 8, damage: dmg
    };

    G.state = 'outro';
    G.outroT = lv.id === 8 ? 4.5 : 1.4;
    G.outroTotal = G.outroT;
    LL.Controls.enabled = false; LL.Controls.reset();
    LL.UI.hudHide();
    LL.Audio.play('complete');
    for (const e of G.enemies) {                    // enemies dissolve into light
      LL.Particles.emit(e.x, e.y, { n: 12, color: e.def.eye, speed: 130, life: 0.8, size: 2.8 });
      e.dead = true;
    }
    G.enemies.length = 0;
    G.shake(lv.id === 8 ? 14 : 5);
  };

  G.updateOutro = function (dt) {
    const L = LL.Lighting, p = G.player;
    G.outroT -= dt;
    const k = 1 - Math.max(0, G.outroT) / G.outroTotal;
    L.boost = k * (G.result && G.result.final ? 900 : 260);
    L.beamOn = false; L.update(dt);
    if (G.result && G.result.final && Math.random() < dt * 40) {
      const c = Math.random() < 0.5 ? [255, 235, 140] : L.color;
      LL.Particles.emit(Math.random() * G.W, G.H + 10, { n: 2, color: c, angle: -1.57, spread: 0.5, speed: 220, life: 2.2, size: 3.4, drag: 0.4 });
    }
    LL.Particles.update(dt);
    G.shakeAmt = Math.max(0, G.shakeAmt * (1 - 4 * dt));
    p.update2 && p.update2(dt);
    if (G.outroT <= 0) {
      if (G.result.final) {
        G.state = 'victory'; LL.Audio.play('victory');
        LL.UI.showVictory(G.result);
      } else {
        G.state = 'complete'; G.dirty = true;
        LL.UI.showComplete(G.result);
      }
    }
  };

  G.updateVictory = function (dt) {
    const L = LL.Lighting;
    L.update(dt);
    if (Math.random() < dt * 30) {
      const c = Math.random() < 0.5 ? [255, 235, 140] : L.color;
      LL.Particles.emit(Math.random() * G.W, G.H + 10, { n: 2, color: c, angle: -1.57, spread: 0.6, speed: 200, life: 2.4, size: 3.2, drag: 0.4 });
    }
    LL.Particles.update(dt);
  };
})(window.LL = window.LL || {});
