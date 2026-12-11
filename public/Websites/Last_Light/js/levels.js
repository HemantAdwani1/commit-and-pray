/* LAST LIGHT - levels.js : the 8 campaign levels plus Endless and Practice configurations
 *
 * obj types : tutorial | kill | killType | collect | survive | waves | boss
 * mix       : [enemyType, weight, unlock]  (unlock = seconds for timed levels, wave number for wave levels)
 * star3     : 'time' (finish under par seconds) or 'flawless' (take <= 20 damage)
 */
(function (LL) {
  'use strict';

  const D = (hp, speed, dmg, aggr) => ({ hp, speed, dmg, aggr });

  LL.LEVELS = [
    {
      id: 1, name: 'First Light', tag: 'Tutorial',
      desc: 'Learn to move, aim and burn the shadows away.',
      tutorial: true, obj: { type: 'tutorial' },
      mix: [['crawler', 1, 0]], max: 2, maxCap: 2, every: 4, everyMin: 4,
      lightRange: 330, ambient: 95, drain: 0.7, darkness: 0.95, obstacles: 0,
      supply: { every: 30, bias: null, maxField: 2 }, drops: { battery: 0.10, health: 0.10 },
      diff: D(0.8, 0.75, 0.6, 0.8), par: 200, star3: 'time', batteryMul: 1
    },
    {
      id: 2, name: 'The Shadows', tag: 'Battery run',
      desc: 'Your battery is draining. Collect 5 battery packs.',
      obj: { type: 'collect', count: 5 },
      mix: [['crawler', 1, 0]], max: 4, maxCap: 6, maxGrow: 1, every: 3.4, everyMin: 2.4,
      lightRange: 310, ambient: 85, drain: 1.5, darkness: 0.96, obstacles: 2,
      supply: { every: 6, bias: 'battery', maxField: 2 }, drops: { battery: 0.12, health: 0.08, orb: 0.08 },
      diff: D(0.9, 0.85, 0.8, 0.9), par: 80, star3: 'time', batteryMul: 1
    },
    {
      id: 3, name: 'The Stalkers', tag: 'Fast hunters',
      desc: 'Stalkers circle around to strike from your blind side. Defeat 14 enemies.',
      obj: { type: 'kill', count: 14 },
      mix: [['crawler', 3, 0], ['stalker', 2, 6]], max: 5, maxCap: 8, maxGrow: 1, every: 3.0, everyMin: 1.8,
      lightRange: 305, ambient: 80, drain: 1.5, darkness: 0.965, obstacles: 3,
      supply: { every: 12, bias: null, maxField: 3 }, drops: { battery: 0.12, health: 0.10, orb: 0.08, speed: 0.04 },
      diff: D(1, 0.95, 0.9, 1), par: 85, star3: 'time', batteryMul: 1
    },
    {
      id: 4, name: 'Lost in Darkness', tag: 'Phantoms',
      desc: 'Visibility is low and Phantoms hide in the dark. Survive 70 seconds.',
      obj: { type: 'survive', time: 70 },
      mix: [['crawler', 2, 0], ['stalker', 1, 0], ['phantom', 2, 8]], max: 5, maxCap: 9, maxGrow: 1, every: 3.0, everyMin: 1.8,
      lightRange: 225, ambient: 55, drain: 1.5, darkness: 0.985, obstacles: 4,
      supply: { every: 11, bias: null, maxField: 3 }, drops: { battery: 0.14, health: 0.10, orb: 0.10, shield: 0.05 },
      diff: D(1, 1, 1, 1), par: 0, star3: 'flawless', batteryMul: 1
    },
    {
      id: 5, name: 'The Hunt', tag: 'Enemy waves',
      desc: 'Big waves in a field full of pillars. Survive 4 waves.',
      obj: { type: 'waves', count: 4 }, waveBase: 7, waveGrow: 3,
      mix: [['crawler', 3, 1], ['stalker', 2, 2], ['phantom', 1, 3]], max: 9, maxCap: 9, every: 1.1, everyMin: 1.1,
      lightRange: 300, ambient: 80, drain: 1.55, darkness: 0.965, obstacles: 9,
      supply: { every: 14, bias: null, maxField: 3 }, drops: { battery: 0.12, health: 0.10, orb: 0.10, speed: 0.04, shield: 0.04 },
      diff: D(1.1, 1, 1, 1.05), par: 170, star3: 'time', batteryMul: 1
    },
    {
      id: 6, name: 'No Escape', tag: 'Brutes',
      desc: 'Brutes lumber in and enemies press hard. Defeat 3 Brutes.',
      obj: { type: 'killType', enemy: 'brute', count: 3 },
      mix: [['crawler', 3, 0], ['stalker', 2, 0], ['brute', 2, 6], ['phantom', 1, 25]], max: 6, maxCap: 10, maxGrow: 1, every: 2.6, everyMin: 1.5,
      lightRange: 300, ambient: 80, drain: 1.6, darkness: 0.97, obstacles: 7,
      supply: { every: 11, bias: null, maxField: 3 }, drops: { battery: 0.14, health: 0.12, orb: 0.12, speed: 0.04, shield: 0.06 },
      diff: D(1.15, 1.05, 1.1, 1.25), par: 130, star3: 'time', batteryMul: 1
    },
    {
      id: 7, name: 'Blackout', tag: 'Power failure',
      desc: 'Scarce batteries and power surges. Survive 90 seconds.',
      obj: { type: 'survive', time: 90 }, blackouts: true,
      mix: [['crawler', 3, 0], ['stalker', 2, 0], ['phantom', 2, 10], ['brute', 1, 30]], max: 6, maxCap: 10, maxGrow: 1, every: 2.8, everyMin: 1.7,
      lightRange: 255, ambient: 50, drain: 2.0, darkness: 0.985, obstacles: 6,
      supply: { every: 17, bias: 'battery', maxField: 2 }, drops: { battery: 0.08, health: 0.10, orb: 0.12, shield: 0.06 },
      diff: D(1.2, 1.1, 1.1, 1.15), par: 0, star3: 'flawless', batteryMul: 0.7
    },
    {
      id: 8, name: 'The Last Light', tag: 'Final boss',
      desc: 'Two huge waves, then Umbra itself. Defeat the boss.',
      obj: { type: 'boss', waves: 2 }, waveBase: 9, waveGrow: 5,
      mix: [['crawler', 3, 1], ['stalker', 2, 1], ['phantom', 1, 2], ['brute', 1, 2]], max: 10, maxCap: 10, every: 1.0, everyMin: 1.0,
      lightRange: 300, ambient: 75, drain: 1.6, darkness: 0.97, obstacles: 5,
      supply: { every: 10, bias: null, maxField: 3 }, drops: { battery: 0.14, health: 0.14, orb: 0.12, speed: 0.04, shield: 0.06 },
      diff: D(1.25, 1.1, 1.15, 1.2), par: 260, star3: 'time', batteryMul: 1
    }
  ];

  LL.ENDLESS = {
    id: 0, name: 'Endless Survival', tag: 'Endless', desc: 'Survive as many waves as you can.',
    obj: { type: 'endless' },
    mix: [['crawler', 4, 1], ['stalker', 2, 3], ['phantom', 2, 5], ['brute', 1, 7]],
    max: 9, maxCap: 16, every: 1.0, everyMin: 0.7,
    lightRange: 300, ambient: 80, drain: 1.5, darkness: 0.97, obstacles: 5,
    supply: { every: 13, bias: null, maxField: 3 }, drops: { battery: 0.12, health: 0.10, orb: 0.10, speed: 0.04, shield: 0.05 },
    diff: D(1, 1, 1, 1), par: 0, star3: 'time', batteryMul: 1
  };

  LL.PRACTICE = {
    id: 0, name: 'Practice Mode', tag: 'Practice', desc: 'No pressure. Learn the controls and the enemies.',
    obj: { type: 'practice' },
    mix: [['crawler', 3, 0], ['stalker', 2, 0], ['phantom', 2, 0], ['brute', 1, 0]],
    max: 5, maxCap: 5, every: 3.5, everyMin: 3.5,
    lightRange: 340, ambient: 95, drain: 0.5, darkness: 0.955, obstacles: 3,
    supply: { every: 9, bias: null, maxField: 4 }, drops: { battery: 0.2, health: 0.15, orb: 0.15, speed: 0.1, shield: 0.1 },
    diff: D(0.6, 0.75, 0.5, 0.7), par: 0, star3: 'time', batteryMul: 1
  };
})(window.LL = window.LL || {});
