// Constants, route data and the two art directions.
(function () {
  var T = (globalThis.Trek = globalThis.Trek || {});

  var C = {
    TITLE: 'Next Ten Metres',
    SAVE_KEY: 'next-ten-metres.save.v1',
    STEP: 1 / 60,            // fixed update step in seconds
    PX: 0.1,                 // 1 world px = 0.1 scene units; speeds below are in world px per second
    WALK: 54,
    FAST: 1.5,
    CURRENT: 20,             // river current pushing back
    DIVE_IN: 110,            // he dives on his own this far into the water
    BREATH: 10,              // seconds under water before he rises on his own
    STILL_FOR_LIFE: 0.9,
    LIFE_PAUSE: 3.4,
    REST: { sit: 1, barsIn: 0.6, barsOut: 4.4, glow: 2.6, card: 3.9, cardLen: 6.2, leave: 10.5, skipAfter: 5.5 },
    WEATHER: { clear: [6, 24], spell: [12, 28], stormShare: 0.6, gustLen: [2, 6], gustGap: [5, 21], bolt: [1.5, 8.5], rainSlow: 2 / 3 },
    MAX_X: 1e7,              // the climb has no end; this only keeps a hostile save finite
    BRIDGE: { x0: 9100, x1: 9700, depth: 70 },
    START_ALT: 1420,         // metres at the first step; the climb only rises
    RIVER: { x0: 5500, x1: 6400, bedDepth: 130, lip: 8 },
    CAVE: { x0: 14700, x1: 15700, fall: 15350 },
    VILLAGE: { x0: 17300, x1: 19700 },
    LAKE: { x0: 24600, x1: 27700 },
    CLIMB_X: 28000,          // where the lake ends and the climb with no summit begins
    ALT_AT_CLIMB: 4600,      // metres at the first step of the climb
    ALT_PER_PX: 0.03,        // metres gained per px on the climb
    CLIMB_INTRO: { lineTime: 6.8, lookDelay: 7, lookTime: 9 },
    CAMP_GAP: 3000,          // px between camps; about a minute of walking at his pace
    DAY_HALF: 2000,          // px of day, then px of night; a full day is twice this
    ROPE_MAX: 5              // strangers shown on the rope
  };

  // Eight chapters, as chosen, then the climb that has no end.
  C.CHAPTERS = [
    { id: 'jungle', n: 'I', name: 'The jungle', from: 0, to: 4900 },
    { id: 'river', n: 'II', name: 'The river', from: 4900, to: 8100 },
    { id: 'bamboo', n: 'III', name: 'The bamboo bridge', from: 8100, to: 10200 },
    { id: 'rain', n: 'IV', name: 'The rain forest', from: 10200, to: 13900 },
    { id: 'cave', n: 'V', name: 'The waterfall cave', from: 13900, to: 17000 },
    { id: 'village', n: 'VI', name: 'The village', from: 17000, to: 20000 },
    { id: 'pass', n: 'VII', name: 'The high pass', from: 20000, to: 24000 },
    { id: 'lake', n: 'VIII', name: 'The glacier lake', from: 24000, to: 28000 },
    { id: 'climb', n: '', name: 'The climb', from: 28000, to: Infinity }
  ];

  C.CHECKPOINTS = [
    { id: 'banyan', n: 1, x: 4600, name: 'Banyan gate', line: 'Under the old banyan, the first rest.',
      find: 'A banyan seed', wisdom: 'Roots grow first. Nobody sees them, and everything stands on them.', reuse: null, sketch: 'seed' },
    { id: 'stone', n: 2, x: 7700, name: 'Warm stone', line: 'The river let him go. The stone was warm.',
      find: 'A river stone', wisdom: 'The current pushed back. He kept moving. Both shaped him.', reuse: null, sketch: 'stone' },
    { id: 'tea', n: 3, x: 13300, name: 'Tea house in the rain', line: 'A small house, a kettle and the rain.',
      find: 'A shared cup', wisdom: 'Carry someone\u2019s load a little way, and you both arrive.', reuse: null, sketch: 'cup' },
    { id: 'cairn', n: 4, x: 23200, name: 'Cairn field', line: 'Every stone here was set by someone he will never meet.',
      find: 'A trail marker', wisdom: 'Leave the trail clearer than you found it.', reuse: 'He sets the river stone on a cairn.', reuseFrom: ['stone'], sketch: 'marker' },
    { id: 'lake', n: 5, x: 27200, name: 'Glacier lake', line: 'A checkpoint. Not the end.',
      find: 'His reflection', wisdom: 'Look back. Every step behind is a lesson for the next one.', reuse: 'He plants the banyan seed.', reuseFrom: ['seed'], sketch: 'reflection' }
  ];

  // The rest places of the climb. Camp 6 to 11 are these in order; from camp 12 the pool repeats with numbered names.
  C.CAMP_POOL = [
    { id: 'bivouac', name: 'Starlight bivouac', line: 'A tent, a small fire and more stars than he had names for.',
      find: 'A lantern', wisdom: 'Rest is part of the climb.', reuse: 'Tea again, from the tea house cup.', reuseFrom: ['cup'], sketch: 'lantern' },
    { id: 'ledge', name: 'Cloud-sea ledge', line: 'The clouds lay below him like a sea that had gone quiet.',
      find: 'A feather', wisdom: 'The higher he climbs, the quieter he gets.', reuse: 'He puts the lantern out at dawn.', reuseFrom: ['lantern'], sketch: 'feather' },
    { id: 'ladder', name: 'Ladder over the ice', line: 'Someone had tied this ladder here long before him.',
      find: 'A spare rung', wisdom: 'Use what others built. Build for the ones after you.', reuse: 'His trail markers on the ice.', reuseFrom: ['marker'], sketch: 'rung' },
    { id: 'bench', name: 'Bench facing the next peak', line: 'A plain bench, pointed at the next peak.',
      find: 'A pencil stub', wisdom: 'There is always a next peak. That is the good news.', reuse: null, sketch: 'pencil' },
    { id: 'hut', name: 'Herder\u2019s hut', line: 'A herder\u2019s hut, smoke at the roof and a gate left open.',
      find: 'A borrowed map', wisdom: 'Ask for directions. Then give them.', reuse: 'He draws the trail markers onto the map.', reuseFrom: ['marker'], sketch: 'map' },
    { id: 'icecave', name: 'Ice cave of names', line: 'Names scratched into blue ice, none of them famous.',
      find: 'A journal', wisdom: 'Write down what you learned. Someone will need it.', reuse: 'Every find so far, in one journal.', reuseFrom: ['reflection', 'map'], sketch: 'journal' }
  ];

  // Checkpoint n as data. Camps cost one pool entry; nothing else is stored per camp.
  C.checkpoint = function (n) {
    if (n <= C.CHECKPOINTS.length) return C.CHECKPOINTS[n - 1];
    var k = n - C.CHECKPOINTS.length - 1, base = C.CAMP_POOL[k % C.CAMP_POOL.length];
    var cp = { n: n, x: C.CLIMB_X + (n - C.CHECKPOINTS.length) * C.CAMP_GAP, place: k % C.CAMP_POOL.length };
    for (var key in base) cp[key] = base[key];
    if (k >= C.CAMP_POOL.length) { cp.id = 'camp-' + n; cp.name = base.name + ', camp ' + n; }
    return cp;
  };
  // How many checkpoints lie at or before x.
  C.checkpointsUpTo = function (x) {
    var n = 0, st = C.CHECKPOINTS;
    while (n < st.length && st[n].x <= x) n++;
    if (n < st.length) return n;
    return x < C.CLIMB_X ? n : st.length + Math.floor((x - C.CLIMB_X) / C.CAMP_GAP);
  };
  // The camp number a find belongs to (6 and up), or 0 for the first five checkpoints and anything unknown.
  C.campNumber = function (id) {
    var m = /^camp-(\d+)$/.exec(id), n = C.CHECKPOINTS.length;
    if (m) return +m[1] >= n + C.CAMP_POOL.length + 1 ? +m[1] : 0;
    for (var i = 0; i < C.CAMP_POOL.length; i++) if (C.CAMP_POOL[i].id === id) return n + 1 + i;
    return 0;
  };
  C.isFindId = function (id) {
    return typeof id === 'string' && (C.CHECKPOINTS.some(function (c) { return c.id === id; }) || C.campNumber(id) > 0);
  };
  // A stranger joins at each camp, up to five. It only grows: finds are never removed.
  C.ropeTeam = function (finds) {
    var n = 0;
    for (var i = 0; i < finds.length; i++) if (C.campNumber(finds[i]) > 0) n++;
    return Math.min(C.ROPE_MAX, n);
  };

  // Lives he notices. He pauses beside each; it shows once he has stood still for 0.9 s.
  C.LIVES = [
    { x: 800, kind: 'butterflies', text: 'Butterflies, the first of the morning.' },
    { x: 1900, kind: 'hornbill', text: 'A great hornbill crosses the canopy.' },
    { x: 2900, kind: 'langurs', text: 'Two langurs sit close, grooming each other.' },
    { x: 3900, kind: 'deer', text: 'A barking deer lifts its head. It does not run.' },
    { x: 8700, kind: 'butterflies', text: 'Blue butterflies drift over the bamboo.' },
    { x: 9500, kind: 'langurs', text: 'The langurs followed the bridge, too.' },
    { x: 11000, kind: 'hornbill', text: 'The hornbill again, above the rain forest.' },
    { x: 12200, kind: 'deer', text: 'A deer drinks from a puddle of sky.' },
    { x: 14950, kind: 'bats', text: 'Bats hang in the dark above the falls and wait for evening.' },
    { x: 18200, kind: 'goats', text: 'Two goats on a stone wall, chewing as if nothing were urgent.' },
    { x: 21500, kind: 'marmot', text: 'A marmot stands up to look, then goes back to the grass.' },
    { x: 22600, kind: 'marmot', text: 'Another marmot whistles once. The pass answers.' },
    { x: 25600, kind: 'ducks', text: 'Ducks cross the still water. The mountains do not notice.' },
    { x: 26500, kind: 'vulture', text: 'A bearded vulture rides the cold air above the ice.' }
  ];
  var CLIMB_LIVES = [
    { kind: 'marmot', text: 'A marmot whistles once from the rocks.' },
    { kind: 'vulture', text: 'A bearded vulture turns slowly over the ridge.' },
    { kind: 'goats', text: 'Wild goats cross the ice as if it were a road.' }
  ];
  // Life i of the route: the fixed ones, then one halfway between each pair of camps on the climb.
  C.lifeAt = function (i) {
    if (i < C.LIVES.length) return C.LIVES[i];
    var k = i - C.LIVES.length, base = CLIMB_LIVES[k % CLIMB_LIVES.length];
    return { x: C.CLIMB_X + C.CAMP_GAP / 2 + k * C.CAMP_GAP, kind: base.kind, text: base.text };
  };
  // Indices of the lives within r px of x.
  C.livesNear = function (x, r) {
    var out = [], i, n = C.LIVES.length;
    for (i = 0; i < n; i++) if (Math.abs(C.LIVES[i].x - x) < r) out.push(i);
    var k0 = Math.round((x - C.CLIMB_X - C.CAMP_GAP / 2) / C.CAMP_GAP);
    for (var k = Math.max(0, k0 - 1); k <= k0 + 1; k++) if (x > C.CLIMB_X - r && Math.abs(C.lifeAt(n + k).x - x) < r) out.push(n + k);
    return out;
  };

  // Palettes ported from the approved art board: sky top, sky middle, horizon; far peaks, near peaks,
  // forest hills, meadow, path, foreground. fog equals the horizon colour on purpose.
  C.STYLES = {
    air: {
      name: 'Gradient air', from: 'dusk colour, haze and silhouettes', smooth: true,
      sky: ['#363d78', '#cf7b88', '#ffd2a0'], sun: '#fff3dc', sunGlow: 1,
      cols: ['#b47790', '#8f5f84', '#684a76', '#463563', '#2a2045', '#140e25'], grass: '#4a3868', path: '#94607c',
      fog: '#f2a98f', snow: '#f4cfd2', water: ['#f7c6a2', '#6d5488'], ink: '#140e25', acc: '#ffcf8a',
      night: { sky: ['#0e0e2c', '#2b2152', '#5d3d70'], stars: 0.95 },
      stars: 0.35, cloud: '#f5b9a6', silhouette: true, shirt: '#e9b88e', pack: '#cf7b88', skin: '#ffd2a0'
    },
    story: {
      name: 'Storybook pastel', from: 'soft painted layers and meadow flowers', smooth: true,
      sky: ['#78bde6', '#cfece9', '#ffe5bb'], sun: '#fffbe8', sunGlow: 0.8,
      cols: ['#b3b6dc', '#8ea6d2', '#5fa47e', '#b9d877', '#f2cd8a', '#579163'], grass: '#8fc47a', path: '#f2cd8a',
      fog: '#f6efd9', snow: '#fdfcf7', water: ['#a9dce6', '#5aa0bb'], ink: '#4b3b35', acc: '#d8604a',
      night: { sky: ['#162350', '#2f4a86', '#6c88b4'], stars: 0.9 },
      stars: 0, cloud: '#fffdf6', silhouette: false, shirt: '#d8604a', pack: '#8a6a3f', skin: '#e8b48a',
      flowers: ['#ffffff', '#f6b7c4', '#ffe08a', '#e98b74']
    }
  };
  C.STYLE_IDS = ['air', 'story'];
  C.DEFAULT_STYLE = 'air';

  // The mark's colours and paths are copied from the Ritulo project's logo (see README).
  C.RITULO = { pink: '#FFBCD6', ink: '#22211D' };

  T.C = C;
  if (typeof module === 'object' && module.exports) module.exports = C;
})();
