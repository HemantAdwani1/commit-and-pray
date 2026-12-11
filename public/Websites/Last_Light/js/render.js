/* LAST LIGHT - render.js : world rendering, darkness compositing, animated menu background */
(function (LL) {
  'use strict';

  const G = LL.Game;
  const TAU = 6.2832;

  // ---------------------------------------------------------------- the world
  G.drawFloor = function (ctx) {
    const W = G.W, H = G.H;
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#13264a'); g.addColorStop(1, '#0c1a38');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(110,160,255,0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 80) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = 0; y <= H; y += 80) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(150,120,255,0.16)';   // faint purple floor rings for depth
    ctx.beginPath(); ctx.arc(W / 2, H / 2, 150, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(W / 2, H / 2, 310, 0, TAU); ctx.stroke();
  };

  G.drawObstacles = function (ctx) {
    const obs = G.obstacles;
    for (let i = 0; i < obs.length; i++) {
      const o = obs[i];
      const g = ctx.createRadialGradient(o.x - o.r * 0.3, o.y - o.r * 0.3, 2, o.x, o.y, o.r);
      g.addColorStop(0, '#4a5f94'); g.addColorStop(1, '#1a2444');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(160,200,255,0.55)'; ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.55, 0, TAU); ctx.stroke();
    }
  };

  G.render = function () {
    const ctx = G.ctx, v = G.view, L = LL.Lighting, p = G.player;
    if (!p) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#02040a';
    ctx.fillRect(0, 0, v.pw, v.ph);

    let ox = v.ox, oy = v.oy;
    if (G.shakeAmt > 0.1 && LL.Storage.data.settings.shake) {
      ox += (Math.random() - 0.5) * G.shakeAmt * 2 * v.k;
      oy += (Math.random() - 0.5) * G.shakeAmt * 2 * v.k;
    }
    ctx.setTransform(v.k, 0, 0, v.k, ox, oy);

    G.drawFloor(ctx);
    G.drawObstacles(ctx);
    const pk = G.pickups, es = G.enemies;
    for (let i = 0; i < pk.length; i++) pk[i].draw(ctx);
    for (let i = 0; i < es.length; i++) es[i].draw(ctx);
    if (G.state !== 'over') p.draw(ctx);

    // darkness over everything, with the flashlight cut out of it
    L.render(ctx, { k: v.k, ox, oy, pw: v.pw, ph: v.ph });

    // things that glow through the dark
    ctx.setTransform(v.k, 0, 0, v.k, ox, oy);
    ctx.strokeStyle = 'rgba(90,140,255,0.35)'; ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, G.W, G.H);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < pk.length; i++) pk[i].drawGlow(ctx);
    ctx.restore();
    for (let i = 0; i < es.length; i++) es[i].drawGlow(ctx, Math.hypot(es[i].x - p.x, es[i].y - p.y));
    if (G.state !== 'over') p.drawGlow(ctx);
    LL.Particles.draw(ctx);

    // screen-space effects
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    let a = 0;
    if (G.state === 'playing' || G.state === 'dying') {
      if (p.hurtFlash > 0) a = p.hurtFlash / 0.35 * 0.55;
      else if (p.hp < p.maxHp * 0.3 && p.hp > 0) a = 0.12 + 0.1 * Math.sin(performance.now() * 0.008);
    }
    if (a > 0.01) {
      const g = ctx.createRadialGradient(v.pw / 2, v.ph / 2, Math.min(v.pw, v.ph) * 0.3, v.pw / 2, v.ph / 2, Math.hypot(v.pw, v.ph) * 0.55);
      g.addColorStop(0, 'rgba(255,30,60,0)');
      g.addColorStop(1, 'rgba(255,30,60,' + a.toFixed(3) + ')');
      ctx.fillStyle = g; ctx.fillRect(0, 0, v.pw, v.ph);
    }
    if (G.state === 'outro' || G.state === 'victory') {      // victory white-gold wash
      const k = G.state === 'victory' ? 0.25 : 0.25 * (1 - Math.max(0, G.outroT) / G.outroTotal);
      ctx.fillStyle = 'rgba(255,240,200,' + k.toFixed(3) + ')';
      ctx.fillRect(0, 0, v.pw, v.ph);
    }
  };

  // ------------------------------------------------------- animated menu art
  G.initMenuBG = function () {
    G.eyes = [];
    for (let i = 0; i < 16; i++) {
      G.eyes.push({
        x: Math.random(), y: Math.random(), s: 0.7 + Math.random() * 1.1,
        ph: Math.random() * 10, vx: (Math.random() - 0.5) * 0.004, vy: (Math.random() - 0.5) * 0.004,
        c: Math.random() < 0.5 ? [255, 90, 210] : Math.random() < 0.5 ? [255, 150, 60] : [255, 70, 70]
      });
    }
    G.dust = [];
    for (let i = 0; i < 46; i++) G.dust.push({ x: Math.random(), y: Math.random(), r: Math.random() * 1.8 + 0.4, v: Math.random() * 0.01 + 0.003, ph: Math.random() * 6 });
  };

  G.drawMenuBG = function (dt) {
    const ctx = G.ctx, v = G.view, w = v.pw, h = v.ph;
    G.mt += dt;
    const t = G.mt;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.4, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
    bg.addColorStop(0, '#0b1a38'); bg.addColorStop(1, '#010206');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

    const sc = Math.min(w, h) / 700;
    // a wandering flashlight beam
    const sx = w * (0.5 + 0.36 * Math.sin(t * 0.27)), sy = h * (0.62 + 0.22 * Math.sin(t * 0.41 + 1));
    const ang = -1.2 + 0.9 * Math.sin(t * 0.33 + 0.6);
    const range = 520 * sc, spread = 0.34;
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, range);
    g.addColorStop(0, 'rgba(120,220,255,0.30)'); g.addColorStop(1, 'rgba(120,220,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.arc(sx, sy, range, ang - spread, ang + spread); ctx.closePath(); ctx.fill();

    // dust motes
    for (const d of G.dust) {
      d.y -= d.v * dt; if (d.y < -0.02) { d.y = 1.02; d.x = Math.random(); }
      const x = d.x * w + Math.sin(t * 0.5 + d.ph) * 14, y = d.y * h;
      ctx.fillStyle = 'rgba(150,200,255,' + (0.18 + 0.12 * Math.sin(t + d.ph)).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(x, y, d.r * sc * 1.4, 0, TAU); ctx.fill();
    }

    // lurking eyes, brighter when the beam sweeps past them
    for (const e of G.eyes) {
      e.x += e.vx * dt; e.y += e.vy * dt;
      if (e.x < -0.05) e.x = 1.05; if (e.x > 1.05) e.x = -0.05;
      if (e.y < -0.05) e.y = 1.05; if (e.y > 1.05) e.y = -0.05;
      const x = e.x * w, y = e.y * h;
      const dx = x - sx, dy = y - sy, d = Math.hypot(dx, dy);
      let lit = 0;
      if (d < range) {
        let da = Math.atan2(dy, dx) - ang;
        while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
        if (Math.abs(da) < spread) lit = 1 - d / range;
      }
      const blink = Math.sin(t * 0.9 + e.ph) > 0.93 ? 0.1 : 1;     // slow blinking
      const a = (0.28 + 0.7 * lit) * blink;
      const sz = 5 * e.s * sc, gap = 9 * e.s * sc;
      if (lit > 0.05) {                                             // silhouette inside the beam
        ctx.fillStyle = 'rgba(70,40,120,' + (0.7 * lit).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(x, y + gap * 0.3, gap * 2, gap * 1.6, 0, 0, TAU); ctx.fill();
      }
      for (let s = -1; s <= 1; s += 2) {
        const gx = x + s * gap;
        const eg = ctx.createRadialGradient(gx, y, 0, gx, y, sz * 2.8);
        eg.addColorStop(0, 'rgba(255,255,255,' + a.toFixed(3) + ')');
        eg.addColorStop(0.3, 'rgba(' + e.c[0] + ',' + e.c[1] + ',' + e.c[2] + ',' + (a * 0.9).toFixed(3) + ')');
        eg.addColorStop(1, 'rgba(' + e.c[0] + ',' + e.c[1] + ',' + e.c[2] + ',0)');
        ctx.fillStyle = eg;
        ctx.beginPath(); ctx.arc(gx, y, sz * 2.8, 0, TAU); ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  };
})(window.LL = window.LL || {});
