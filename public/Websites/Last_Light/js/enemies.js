/* LAST LIGHT - enemies.js : Shadow Crawler, Stalker, Phantom, Brute and the boss "Umbra" */
(function (LL) {
  'use strict';

  const TAU = 6.2832;

  // hp is measured in "light damage": the beam deals ~0.5-1.15 per second, a burst deals 3.5.
  const TYPES = {
    crawler: { name: 'Shadow Crawler', hp: 1.5, speed: 62,  r: 11, dmg: 10, wind: 0.40, reach: 20, score: 100, body: [92, 52, 150],  eye: [255, 90, 210],  lightSlow: 0.55 },
    stalker: { name: 'Stalker',        hp: 2.2, speed: 118, r: 12, dmg: 14, wind: 0.34, reach: 22, score: 150, body: [30, 110, 130], eye: [255, 150, 60],  lightSlow: 0.6 },
    phantom: { name: 'Phantom',        hp: 2.0, speed: 98,  r: 13, dmg: 14, wind: 0.42, reach: 22, score: 200, body: [140, 150, 230], eye: [200, 245, 255], lightSlow: 0.45 },
    brute:   { name: 'Brute',          hp: 8.0, speed: 52,  r: 23, dmg: 28, wind: 0.60, reach: 30, score: 400, body: [120, 50, 60],  eye: [255, 70, 70],   lightSlow: 0.85 },
    boss:    { name: 'Umbra',          hp: 42,  speed: 48,  r: 40, dmg: 30, wind: 0.65, reach: 40, score: 3000, body: [70, 40, 110], eye: [255, 80, 230],  lightSlow: 0.92 }
  };
  LL.ENEMY_TYPES = TYPES;

  const rnd = (a, b) => a + Math.random() * (b - a);

  class Enemy {
    constructor(g, type, x, y, o) {
      o = o || {};
      const d = TYPES[type], df = g.diff;
      this.g = g; this.type = type; this.def = d;
      this.x = x; this.y = y;
      this.r = d.r;
      this.maxHp = d.hp * df.hp * (o.hpMul || 1);
      this.hp = this.maxHp;
      this.speed = d.speed * df.speed * (o.speedMul || 1);
      this.dmg = d.dmg * df.dmg;
      this.wind = Math.max(0.3, d.wind / df.aggr);
      this.vx = 0; this.vy = 0; this.kx = 0; this.ky = 0;
      this.face = 0;
      this.age = rnd(0, 10); this.phase = rnd(0, TAU);
      this.spawnT = o.instant ? 0 : 0.7;
      this.spawnMax = 0.7;
      this.state = 'chase'; this.st = 0;
      this.stun = 0; this.hitT = 0; this.lightT = 0; this.exposed = 0;
      this.dead = false; this.seen = false;
      this.vis = 1;                   // phantom visibility 0..1
      this.side = Math.random() < 0.5 ? -1 : 1;
      this.flankT = rnd(0.5, 1.2);
      this.jitter = 0; this.jitterT = 0;
      this.hitDone = false;
      this.dashDir = 0; this.summonT = 6; this.dashCd = 5; this.tel = 0; this.phase2 = false;
      if (type === 'phantom') this.vis = 0;
      if (type === 'boss') { this.state = 'chase'; this.spawnT = 1.2; this.spawnMax = 1.2; }
    }

    get lit() { return LL.Lighting.isLit(this.x, this.y, this.r); }

    /** True when the beam (or burst) is exposing this enemy right now. */
    exposedByLight() {
      const L = LL.Lighting;
      if (L.inBeam(this.x, this.y, this.r)) return true;
      if (L.burstT > 0 && L.inBeam(this.x, this.y, this.r, L.burstSpread, L.burstRange)) return true;
      return false;
    }

    damage(amount, kind, ang) {
      if (this.dead || this.spawnT > 0) return;
      const g = this.g, P = LL.Particles;
      if (kind === 'beam' && this.type === 'boss' && this.state === 'recover') amount *= 1.5;
      if (this.type === 'phantom' && kind === 'beam') amount *= 1.25;
      this.hp -= amount;
      this.hitT = 0.12;
      if (kind === 'burst') {
        const stunMul = this.type === 'boss' ? 0.12 : this.type === 'brute' ? 0.5 : 1;
        this.stun = Math.max(this.stun, 0.9 * stunMul);
        const kb = this.type === 'boss' ? 60 : this.type === 'brute' ? 190 : 380;
        this.kx = Math.cos(ang) * kb; this.ky = Math.sin(ang) * kb;
        if (this.state === 'windup' || this.state === 'telegraph') { this.state = 'chase'; this.st = 0; this.tel = 0; }
        P.emit(this.x, this.y, { n: 12, color: this.def.eye, speed: 160, life: 0.45, size: 2.6 });
        P.text(this.x, this.y - this.r - 6, 'HIT', '#bff3ff');
      } else if (Math.random() < 0.18) {
        P.emit(this.x, this.y, { n: 1, color: [200, 240, 255], speed: 60, life: 0.35, size: 2.2 });
      }
      if (this.hp <= 0) {
        this.dead = true;
        g.onKill(this);
      }
    }

    move(tx, ty, spd, dt) {
      const dx = tx - this.x, dy = ty - this.y, d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, dt * 7);
      this.vx += (dx / d * spd - this.vx) * k;
      this.vy += (dy / d * spd - this.vy) * k;
    }

    update(dt) {
      const g = this.g, p = g.player, d = this.def;
      this.age += dt;

      if (this.spawnT > 0) {              // emerging from the shadows: harmless
        this.spawnT -= dt;
        if (Math.random() < dt * 22) LL.Particles.emit(this.x, this.y, { n: 1, color: d.eye, speed: 40, life: 0.5, size: 2 });
        this.face = Math.atan2(p.y - this.y, p.x - this.x);
        return;
      }

      this.hitT = Math.max(0, this.hitT - dt);
      this.stun = Math.max(0, this.stun - dt);
      this.lightT = Math.max(0, this.lightT - dt);

      // phantom visibility
      if (this.type === 'phantom') {
        const target = this.exposed > 0 ? 1 : 0;
        const before = this.vis;
        this.vis += (target - this.vis) * Math.min(1, dt * 7);
        if (before < 0.5 && this.vis >= 0.5) LL.Audio.play('detect');
      }
      this.exposed = Math.max(0, this.exposed - dt);

      // knockback
      const kd = Math.max(0, 1 - 5 * dt);
      this.kx *= kd; this.ky *= kd;

      const dx = p.x - this.x, dy = p.y - this.y, dist = Math.hypot(dx, dy) || 1;
      const toP = Math.atan2(dy, dx);
      const slow = this.lightT > 0 ? d.lightSlow : 1;
      let spd = this.speed * slow;

      if (this.stun > 0) {
        this.vx *= 0.8; this.vy *= 0.8;
      } else {
        switch (this.type) {
          case 'stalker': this.aiStalker(dt, dist, toP, spd, slow); break;
          case 'phantom': this.aiPhantom(dt, dist, toP, spd); break;
          case 'boss': this.aiBoss(dt, dist, toP, spd); break;
          default: this.aiChase(dt, dist, toP, spd);
        }
      }

      this.x += (this.vx + this.kx) * dt;
      this.y += (this.vy + this.ky) * dt;
      this.face += Math.atan2(Math.sin(toP - this.face), Math.cos(toP - this.face)) * Math.min(1, dt * 8);
      this.collide(dt);
    }

    /** Shared melee: when close, wind up (clearly telegraphed), then strike if the player is still in reach. */
    melee(dt, dist, toP) {
      const p = this.g.player, reach = this.def.reach + p.r;
      if (this.state === 'chase') {
        if (dist < reach + this.r * 0.4) { this.state = 'windup'; this.st = this.wind; this.hitDone = false; }
      } else if (this.state === 'windup') {
        this.vx *= 0.7; this.vy *= 0.7;
        this.st -= dt;
        if (this.st <= 0) {
          if (dist < reach + this.r + 10) {
            p.hurt(this.dmg, this.x, this.y);
            this.vx = Math.cos(toP + 3.14) * 80; this.vy = Math.sin(toP + 3.14) * 80;
          }
          this.state = 'recover'; this.st = 0.75;
        }
      } else if (this.state === 'recover') {
        this.vx *= 0.9; this.vy *= 0.9;
        this.st -= dt;
        if (this.st <= 0) this.state = 'chase';
      }
    }

    aiChase(dt, dist, toP, spd) {
      if (this.state === 'chase') {
        const wob = Math.sin(this.age * 3 + this.phase) * 0.35;
        const a = toP + wob * (dist > 90 ? 1 : 0.2);
        this.move(this.x + Math.cos(a) * 100, this.y + Math.sin(a) * 100, spd, dt);
      }
      this.melee(dt, dist, toP);
    }

    aiStalker(dt, dist, toP, spd, slow) {
      const p = this.g.player;
      if (this.state === 'flank') {
        // circle round to the player's blind side, then strike
        this.flankT -= dt;
        const ba = p.aim + Math.PI + this.side * 0.75;
        const tx = p.x + Math.cos(ba) * 150, ty = p.y + Math.sin(ba) * 150;
        this.move(tx, ty, spd * 0.95, dt);
        if (this.flankT <= 0 || Math.hypot(tx - this.x, ty - this.y) < 45) { this.state = 'chase'; this.st = 0; }
      } else if (this.state === 'chase') {
        const fast = this.lightT > 0 ? spd : spd * 1.3;       // faster when striking from the dark
        this.move(p.x, p.y, fast, dt);
      }
      this.melee(dt, dist, toP);
      if (this.state === 'recover' && this.st <= 0.05) { this.state = 'flank'; this.flankT = rnd(1.6, 2.6); this.side *= -1; }
    }

    aiPhantom(dt, dist, toP, spd) {
      this.jitterT -= dt;
      if (this.jitterT <= 0) { this.jitter = rnd(-1.1, 1.1); this.jitterT = rnd(0.5, 1.2); }
      if (this.state === 'chase') {
        const a = toP + this.jitter + Math.sin(this.age * 2.4 + this.phase) * 0.7 * (dist > 70 ? 1 : 0.2);
        this.move(this.x + Math.cos(a) * 100, this.y + Math.sin(a) * 100, spd, dt);
      }
      this.melee(dt, dist, toP);
    }

    aiBoss(dt, dist, toP, spd) {
      const g = this.g, p = g.player;
      const hpk = this.hp / this.maxHp;
      if (hpk < 0.5 && !this.phase2) {
        this.phase2 = true; this.speed *= 1.3;
        g.say('Umbra is enraged!', '#ff8ad8'); g.shake(14); LL.Audio.play('boss');
      }
      this.summonT -= dt; this.dashCd -= dt;
      if (this.state === 'chase') {
        this.move(p.x, p.y, spd, dt);
        if (this.summonT <= 0 && g.enemies.length < 22) {
          this.state = 'summon'; this.st = 0.9;
        } else if (this.dashCd <= 0 && dist > 130 && dist < 520) {
          this.state = 'telegraph'; this.st = this.phase2 ? 0.75 : 1.0;
          this.dashDir = toP; this.tel = 1;
        }
      } else if (this.state === 'summon') {
        this.vx *= 0.85; this.vy *= 0.85;
        this.st -= dt;
        if (this.st <= 0) {
          const n = this.phase2 ? 4 : 3;
          for (let i = 0; i < n; i++) {
            const a = TAU / n * i + this.age;
            g.spawnEnemy(i === 0 && this.phase2 ? 'stalker' : 'crawler', this.x + Math.cos(a) * 70, this.y + Math.sin(a) * 70);
          }
          LL.Particles.ring(this.x, this.y, 110, [255, 90, 220], 0.6, 4);
          g.shake(6);
          this.summonT = this.phase2 ? 7 : 10;
          this.state = 'chase';
        }
      } else if (this.state === 'telegraph') {
        this.vx *= 0.8; this.vy *= 0.8;
        this.st -= dt;
        this.dashDir += Math.atan2(Math.sin(toP - this.dashDir), Math.cos(toP - this.dashDir)) * dt * 1.2;
        if (this.st <= 0) { this.state = 'dash'; this.st = 0.5; this.hitDone = false; this.tel = 0; }
      } else if (this.state === 'dash') {
        this.vx = Math.cos(this.dashDir) * 470; this.vy = Math.sin(this.dashDir) * 470;
        this.st -= dt;
        if (!this.hitDone && dist < this.r + p.r + 4) { this.hitDone = true; p.hurt(this.dmg, this.x, this.y); }
        if (Math.random() < dt * 40) LL.Particles.emit(this.x, this.y, { n: 1, color: [255, 90, 220], speed: 30, life: 0.4, size: 4 });
        if (this.st <= 0) { this.state = 'recover'; this.st = 1.3; this.dashCd = this.phase2 ? 3.5 : 5.5; }
      } else if (this.state === 'recover') {     // exhausted: a window to hit it
        this.vx *= 0.85; this.vy *= 0.85;
        this.st -= dt;
        if (this.st <= 0) this.state = 'chase';
      }
      if (this.state === 'chase' && dist < this.def.reach + p.r + 6) {
        this.state = 'windup'; this.st = this.wind; this.hitDone = false;
      } else if (this.state === 'windup') {
        this.vx *= 0.7; this.vy *= 0.7;
        this.st -= dt;
        if (this.st <= 0) {
          if (dist < this.def.reach + p.r + 22) p.hurt(this.dmg, this.x, this.y);
          this.state = 'recover'; this.st = 0.8;
        }
      }
    }

    collide(dt) {
      const g = this.g, obs = g.obstacles;
      if (this.type !== 'phantom') {
        for (let i = 0; i < obs.length; i++) {
          const o = obs[i], dx = this.x - o.x, dy = this.y - o.y, dd = Math.hypot(dx, dy), m = o.r + this.r;
          if (dd < m) {
            const nx = dd > 0.001 ? dx / dd : 1, ny = dd > 0.001 ? dy / dd : 0;
            this.x = o.x + nx * m; this.y = o.y + ny * m;
          }
        }
      }
      const es = g.enemies;           // soft separation so enemies don't stack up
      for (let i = 0; i < es.length; i++) {
        const e = es[i];
        if (e === this || e.dead) continue;
        const dx = this.x - e.x, dy = this.y - e.y, dd = Math.hypot(dx, dy), m = (this.r + e.r) * 0.85;
        if (dd < m && dd > 0.001) {
          const push = (m - dd) * 0.5 * Math.min(1, dt * 8);
          this.x += dx / dd * push; this.y += dy / dd * push;
        }
      }
      this.x = Math.max(this.r, Math.min(g.W - this.r, this.x));
      this.y = Math.max(this.r, Math.min(g.H - this.r, this.y));
    }

    // ---------------------------------------------------------------- drawing
    draw(ctx) {
      const d = this.def, b = d.body;
      let grow = 1;
      if (this.spawnT > 0) grow = 1 - this.spawnT / this.spawnMax;
      let alpha = grow;
      if (this.type === 'phantom') alpha *= Math.max(0, this.vis);
      if (alpha <= 0.01) return;
      const t = this.age, flash = this.hitT > 0;
      const base = flash ? 'rgb(255,255,255)' : 'rgb(' + b[0] + ',' + b[1] + ',' + b[2] + ')';
      const light = 'rgb(' + Math.min(255, b[0] + 60) + ',' + Math.min(255, b[1] + 60) + ',' + Math.min(255, b[2] + 60) + ')';

      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.globalAlpha = alpha;
      const s = 0.4 + 0.6 * grow;
      ctx.scale(s, s);
      ctx.rotate(this.face);
      const r = this.r;

      if (this.type === 'crawler') {
        ctx.strokeStyle = base; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
        for (let i = 0; i < 3; i++) {                 // six wiggling legs
          const w = Math.sin(t * 9 + i * 2) * 5;
          for (let sd = -1; sd <= 1; sd += 2) {
            ctx.beginPath();
            ctx.moveTo(i * 4 - 4, sd * r * 0.5);
            ctx.lineTo(i * 5 - 6 + w, sd * (r + 6));
            ctx.stroke();
          }
        }
        const sq = 1 + Math.sin(t * 6) * 0.07;
        ctx.scale(sq, 2 - sq);
        const g = ctx.createRadialGradient(-2, -2, 1, 0, 0, r);
        g.addColorStop(0, light); g.addColorStop(1, base);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(0, 0, r * 1.15, r * 0.95, 0, 0, TAU); ctx.fill();
      } else if (this.type === 'stalker') {
        const g = ctx.createLinearGradient(-r, 0, r * 1.6, 0);
        g.addColorStop(0, base); g.addColorStop(1, light);
        ctx.fillStyle = g;
        ctx.beginPath();                              // lean arrowhead body
        ctx.moveTo(r * 1.7, 0);
        ctx.quadraticCurveTo(r * 0.2, r * 1.1, -r * 1.2, r * 0.55);
        ctx.lineTo(-r * 0.7, 0);
        ctx.lineTo(-r * 1.2, -r * 0.55);
        ctx.quadraticCurveTo(r * 0.2, -r * 1.1, r * 1.7, 0);
        ctx.fill();
        ctx.strokeStyle = light; ctx.lineWidth = 2;   // flicking tail
        ctx.beginPath(); ctx.moveTo(-r * 0.7, 0);
        ctx.quadraticCurveTo(-r * 1.6, Math.sin(t * 12) * 6, -r * 2.2, Math.sin(t * 12 + 1) * 9); ctx.stroke();
      } else if (this.type === 'phantom') {
        ctx.rotate(-this.face);                       // ghost stays upright
        const g = ctx.createRadialGradient(0, -3, 2, 0, 0, r * 1.3);
        g.addColorStop(0, 'rgba(235,240,255,0.95)'); g.addColorStop(1, 'rgba(' + b[0] + ',' + b[1] + ',' + b[2] + ',0.55)');
        ctx.fillStyle = flash ? '#fff' : g;
        ctx.beginPath();
        ctx.arc(0, -2, r, Math.PI, 0);
        for (let i = 4; i >= 0; i--) {                // wavy hem
          ctx.lineTo(-r + (4 - i) * (r / 2), r + 2 + Math.sin(t * 7 + i) * 4 * (i % 2 ? 1 : -1));
        }
        ctx.closePath(); ctx.fill();
      } else if (this.type === 'brute') {
        const g = ctx.createRadialGradient(-4, -4, 3, 0, 0, r * 1.2);
        g.addColorStop(0, light); g.addColorStop(1, base);
        ctx.fillStyle = g;
        const br = 1 + Math.sin(t * 3) * 0.03;
        ctx.scale(br, br);
        ctx.beginPath(); ctx.ellipse(0, 0, r * 1.1, r * 1.2, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = flash ? '#fff' : '#3a1a22';   // spiked back + horns
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath(); ctx.moveTo(-r * 0.9, i * 8 - 4); ctx.lineTo(-r * 1.5, i * 8); ctx.lineTo(-r * 0.9, i * 8 + 4); ctx.fill();
        }
        ctx.beginPath(); ctx.moveTo(r * 0.5, -r * 0.9); ctx.lineTo(r * 1.4, -r * 1.5); ctx.lineTo(r * 0.9, -r * 0.4); ctx.fill();
        ctx.beginPath(); ctx.moveTo(r * 0.5, r * 0.9); ctx.lineTo(r * 1.4, r * 1.5); ctx.lineTo(r * 0.9, r * 0.4); ctx.fill();
      } else if (this.type === 'boss') {
        const pul = 1 + Math.sin(t * 2.5) * 0.04;
        ctx.scale(pul, pul);
        ctx.fillStyle = flash ? '#fff' : 'rgb(' + (b[0] - 20) + ',' + (b[1] - 15) + ',' + (b[2] - 20) + ')';
        for (let i = 0; i < 12; i++) {                // crown of writhing spikes
          const a = TAU / 12 * i + Math.sin(t + i) * 0.1;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a - 0.14) * r * 0.9, Math.sin(a - 0.14) * r * 0.9);
          ctx.lineTo(Math.cos(a) * r * (1.45 + 0.15 * Math.sin(t * 3 + i)), Math.sin(a) * r * (1.45 + 0.15 * Math.sin(t * 3 + i)));
          ctx.lineTo(Math.cos(a + 0.14) * r * 0.9, Math.sin(a + 0.14) * r * 0.9);
          ctx.fill();
        }
        const g = ctx.createRadialGradient(-8, -8, 4, 0, 0, r * 1.1);
        g.addColorStop(0, light); g.addColorStop(1, base);
        ctx.fillStyle = flash ? '#fff' : g;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      }
      ctx.restore();

      // health bar for tough enemies (only while exposed to light)
      if ((this.type === 'brute' || this.type === 'boss') && this.hp < this.maxHp && this.lit) {
        const w = this.r * 1.8;
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(this.x - w / 2, this.y - this.r - 14, w, 4);
        ctx.fillStyle = '#ff6a8a'; ctx.fillRect(this.x - w / 2, this.y - this.r - 14, w * Math.max(0, this.hp / this.maxHp), 4);
        ctx.restore();
      }
    }

    /** Drawn AFTER the darkness layer, additively: glowing eyes and attack telegraphs stay readable in the dark. */
    drawGlow(ctx, pdist) {
      if (this.spawnT > 0 && this.spawnT / this.spawnMax > 0.7) return;
      const d = this.def, e = d.eye;
      let a = 0.95;
      if (this.type === 'phantom') {
        a = this.vis > 0.35 ? 1 : (pdist < 75 ? 0.28 * (1 - pdist / 75) + 0.06 : 0);
      }
      if (this.spawnT > 0) a *= 1 - this.spawnT / this.spawnMax;
      const winding = this.state === 'windup' || this.state === 'telegraph';

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(this.x, this.y);

      if (winding) {                                  // red telegraph: the attack is coming
        const k = this.state === 'windup' ? 1 - Math.max(0, this.st) / this.wind : 1 - this.st;
        ctx.strokeStyle = 'rgba(255,70,70,' + (0.35 + 0.5 * k).toFixed(2) + ')';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, 0, this.r + 8 + (1 - k) * 12, 0, TAU); ctx.stroke();
        if (this.state === 'telegraph') {             // boss dash line
          ctx.strokeStyle = 'rgba(255,60,120,' + (0.25 + 0.4 * Math.sin(this.age * 30) ** 2).toFixed(2) + ')';
          ctx.lineWidth = this.r * 1.2;
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(this.dashDir) * 420, Math.sin(this.dashDir) * 420); ctx.stroke();
        }
      }
      if (this.state === 'summon') {
        ctx.strokeStyle = 'rgba(255,90,220,0.6)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, this.r + 10 + (1 - this.st / 0.9) * 40, 0, TAU); ctx.stroke();
      }

      if (a > 0.01) {
        ctx.rotate(this.face);
        const r = this.r;
        const eyes = this.type === 'boss'
          ? [[r * 0.45, -r * 0.4, 7], [r * 0.45, r * 0.4, 7], [r * 0.1, 0, 9], [-r * 0.2, -r * 0.55, 5], [-r * 0.2, r * 0.55, 5]]
          : this.type === 'stalker' ? [[r * 0.8, -r * 0.3, 3.2], [r * 0.8, r * 0.3, 3.2]]
          : this.type === 'brute' ? [[r * 0.55, -r * 0.35, 4.5], [r * 0.55, r * 0.35, 4.5]]
          : [[r * 0.45, -r * 0.35, 3.6], [r * 0.45, r * 0.35, 3.6]];
        const col = winding ? [255, 70, 70] : e;
        for (let i = 0; i < eyes.length; i++) {
          const ex = eyes[i][0], ey = eyes[i][1], er = eyes[i][2];
          const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, er * 2.6);
          g.addColorStop(0, 'rgba(255,255,255,' + a + ')');
          g.addColorStop(0.3, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + a * 0.9 + ')');
          g.addColorStop(1, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(ex, ey, er * 2.6, 0, TAU); ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  LL.Enemy = Enemy;
})(window.LL = window.LL || {});
