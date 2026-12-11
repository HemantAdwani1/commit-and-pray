/* LAST LIGHT - particles.js : pooled glow particles, expanding rings, floating text */
(function (LL) {
  'use strict';

  const MAX = 420;
  const pool = [];
  for (let i = 0; i < MAX; i++) pool.push({ on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 2, r: 255, g: 255, b: 255, drag: 0 });
  let cursor = 0;
  const rings = [];
  const texts = [];

  const P = {
    scale: 1,   // 0..1 quality multiplier (lowered automatically if frames are slow)

    emit(x, y, o) {
      const n = Math.max(1, Math.round((o.n || 1) * P.scale));
      const c = o.color || [255, 255, 255];
      for (let i = 0; i < n; i++) {
        const p = pool[cursor]; cursor = (cursor + 1) % MAX;
        const a = (o.angle !== undefined ? o.angle + (Math.random() - 0.5) * (o.spread || 0) : Math.random() * 6.2832);
        const sp = (o.speed || 80) * (0.4 + Math.random() * 0.8);
        p.on = true; p.x = x; p.y = y;
        p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
        p.max = p.life = (o.life || 0.6) * (0.6 + Math.random() * 0.7);
        p.size = (o.size || 2.5) * (0.6 + Math.random() * 0.8);
        p.r = c[0]; p.g = c[1]; p.b = c[2];
        p.drag = o.drag === undefined ? 2.5 : o.drag;
      }
    },

    ring(x, y, maxR, color, life, width) {
      if (rings.length > 24) rings.shift();
      rings.push({ x, y, r: 0, max: maxR, t: 0, life: life || 0.45, c: color || [150, 230, 255], w: width || 3 });
    },

    text(x, y, str, color) {
      if (texts.length > 14) texts.shift();
      texts.push({ x, y, s: str, t: 0, life: 0.9, c: color || '#ffffff' });
    },

    update(dt) {
      for (let i = 0; i < MAX; i++) {
        const p = pool[i];
        if (!p.on) continue;
        p.life -= dt;
        if (p.life <= 0) { p.on = false; continue; }
        const d = Math.max(0, 1 - p.drag * dt);
        p.vx *= d; p.vy *= d;
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.t += dt;
        if (r.t >= r.life) rings.splice(i, 1);
      }
      for (let i = texts.length - 1; i >= 0; i--) {
        const t = texts[i];
        t.t += dt; t.y -= 28 * dt;
        if (t.t >= t.life) texts.splice(i, 1);
      }
    },

    draw(ctx) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < MAX; i++) {
        const p = pool[i];
        if (!p.on) continue;
        const k = p.life / p.max;
        ctx.fillStyle = 'rgba(' + p.r + ',' + p.g + ',' + p.b + ',' + (k * 0.9).toFixed(3) + ')';
        const s = p.size * (0.4 + k * 0.6);
        ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, 6.2832); ctx.fill();
      }
      for (let i = 0; i < rings.length; i++) {
        const r = rings[i];
        const k = r.t / r.life;
        ctx.strokeStyle = 'rgba(' + r.c[0] + ',' + r.c[1] + ',' + r.c[2] + ',' + ((1 - k) * 0.85).toFixed(3) + ')';
        ctx.lineWidth = r.w * (1 - k * 0.6);
        ctx.beginPath(); ctx.arc(r.x, r.y, r.max * (0.15 + 0.85 * k), 0, 6.2832); ctx.stroke();
      }
      ctx.restore();
      ctx.save();
      ctx.font = 'bold 15px "Trebuchet MS", system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (let i = 0; i < texts.length; i++) {
        const t = texts[i];
        ctx.globalAlpha = Math.max(0, 1 - t.t / t.life);
        ctx.fillStyle = t.c;
        ctx.fillText(t.s, t.x, t.y);
      }
      ctx.restore();
    },

    clear() {
      for (let i = 0; i < MAX; i++) pool[i].on = false;
      rings.length = 0; texts.length = 0;
    }
  };

  LL.Particles = P;
})(window.LL = window.LL || {});
