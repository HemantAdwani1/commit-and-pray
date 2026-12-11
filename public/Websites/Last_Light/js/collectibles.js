/* LAST LIGHT - collectibles.js : battery, health kit, energy orb, speed boost, shield */
(function (LL) {
  'use strict';

  const TAU = 6.2832;

  const KINDS = {
    battery: { color: [255, 235, 90],  label: 'Battery',      life: 26 },
    health:  { color: [255, 100, 130], label: 'Health Kit',   life: 28 },
    orb:     { color: [190, 120, 255], label: 'Energy Orb',   life: 24 },
    speed:   { color: [110, 255, 170], label: 'Speed Boost',  life: 20 },
    shield:  { color: [110, 190, 255], label: 'Shield',       life: 20 }
  };
  LL.PICKUP_KINDS = KINDS;

  class Pickup {
    constructor(kind, x, y) {
      this.kind = kind; this.def = KINDS[kind];
      this.x = x; this.y = y; this.r = 11;
      this.age = Math.random() * 6;
      this.life = this.def.life;
      this.dead = false;
    }

    update(dt) {
      this.age += dt;
      this.life -= dt;
      if (this.life <= 0) this.dead = true;
    }

    /** Apply the effect to the game. */
    collect(g) {
      const p = g.player, P = LL.Particles;
      let msg = '', pts = 0;
      switch (this.kind) {
        case 'battery': p.battery = Math.min(100, p.battery + 42); pts = 25; msg = '+ Battery'; LL.Audio.play('pickup'); g.stats.batteries++; break;
        case 'health':  p.hp = Math.min(p.maxHp, p.hp + 35); pts = 25; msg = '+ Health'; LL.Audio.play('pickup'); break;
        case 'orb':     p.energy = Math.min(100, p.energy + 60); pts = 15; msg = '+ Energy'; LL.Audio.play('crystal'); break;
        case 'speed':   p.speedT = 8; pts = 15; msg = 'Speed Boost!'; LL.Audio.play('power'); break;
        case 'shield':  p.shield = 8; pts = 15; msg = 'Shield!'; LL.Audio.play('power'); break;
      }
      g.addScore(pts);
      P.emit(this.x, this.y, { n: 16, color: this.def.color, speed: 150, life: 0.6, size: 2.8 });
      P.ring(this.x, this.y, 46, this.def.color, 0.4, 3);
      P.text(this.x, this.y - 14, msg, 'rgb(' + this.def.color.join(',') + ')');
      this.dead = true;
    }

    /** Body (drawn under the darkness: you only see pickups inside your light). */
    draw(ctx) {
      const c = this.def.color, bob = Math.sin(this.age * 3) * 2.5;
      const blink = this.life < 5 && Math.sin(this.age * 16) < 0;
      if (blink) return;
      ctx.save();
      ctx.translate(this.x, this.y + bob);
      ctx.fillStyle = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
      switch (this.kind) {
        case 'battery':
          ctx.fillRect(-6, -9, 12, 18); ctx.strokeRect(-6, -9, 12, 18);
          ctx.fillRect(-3, -12, 6, 3);
          ctx.fillStyle = '#5a4a00'; ctx.fillRect(-1.5, -5, 3, 8);
          break;
        case 'health':
          ctx.fillRect(-9, -9, 18, 18);
          ctx.fillStyle = '#fff'; ctx.fillRect(-2.5, -6.5, 5, 13); ctx.fillRect(-6.5, -2.5, 13, 5);
          break;
        case 'orb': {
          const g = ctx.createRadialGradient(-2, -2, 1, 0, 0, 10);
          g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgb(' + c.join(',') + ')');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.fill();
          break;
        }
        case 'speed':
          ctx.beginPath(); ctx.moveTo(2, -11); ctx.lineTo(-7, 2); ctx.lineTo(-1, 2); ctx.lineTo(-3, 11); ctx.lineTo(7, -3); ctx.lineTo(1, -3); ctx.closePath();
          ctx.fill(); ctx.stroke();
          break;
        case 'shield':
          ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(9, -6); ctx.lineTo(7, 5); ctx.lineTo(0, 11); ctx.lineTo(-7, 5); ctx.lineTo(-9, -6); ctx.closePath();
          ctx.fill(); ctx.stroke();
          break;
      }
      ctx.restore();
    }

    /** Glow (drawn after the darkness, so pickups are findable as faint beacons in the dark). */
    drawGlow(ctx) {
      const c = this.def.color, pulse = 0.55 + 0.45 * Math.sin(this.age * 4);
      if (this.life < 5 && Math.sin(this.age * 16) < 0) return;
      const R = 26 + pulse * 6;
      const g = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, R);
      g.addColorStop(0, 'rgba(' + c.join(',') + ',' + (0.55 * pulse).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(' + c.join(',') + ',0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(this.x, this.y, R, 0, TAU); ctx.fill();
    }
  }

  LL.Pickup = Pickup;
})(window.LL = window.LL || {});
