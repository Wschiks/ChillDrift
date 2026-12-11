// The places you can drive. Each theme picks a road style (see roadStream.js) and
// everything you see: sky, light, fog, ground, trees, road markings and what drifts
// through the air. Colours are plain hex numbers so they're easy to tweak.

export const THEMES = {
  // Japanese mountain pass at golden hour: cherry blossoms, pines, hairpins,
  // double yellow centre line, white guardrails on the drop side.
  touge: {
    label: 'Touge — cherry pass',
    road: 'touge', seed: 7,
    sky: { top: 0x5674b0, horizon: 0xf7b98a, bottom: 0xd99a74, sun: 0xffd29a, sunDir: [0.5, 0.16, 1] },
    fog: { color: 0xe9b997, near: 45, far: 420 },
    hemi: { sky: 0xffe1c4, ground: 0x4c5a3a, intensity: 1.15 },
    sunLight: { color: 0xffc98f, intensity: 2.6 },
    exposure: 1.0,
    ground: { verge: 0x6f8a45, a: 0x5d7d3a, b: 0x7c8e44, rock: 0x857a6c },
    asphalt: 0x4a4b50, shoulder: 0x8a7f6c, roadRough: 0.8,
    centre: 'double', centreColor: 0xf2c230, edgeColor: 0xf3f1ea,
    terrain: { up: 0.55, upMax: 60, down: 0.35, downMax: 24, sideWave: 700, noise: 4 },
    guardrails: true,
    trees: { perTile: 34, nearRoad: 3.5, kinds: [['pine', 5], ['blossom', 4], ['round', 1]] },
    palette: { pine: [0x2f5a35, 0x3b6b3c, 0x284d30], blossom: [0xf7b6cc, 0xf3a3bf, 0xfbc8d8, 0xffe0ea], round: [0x5b7f3b, 0x6d8c3f] },
    ridges: { near: 0x8a7a96, far: 0xb59aa8, height: 150 },
    roadLitter: { colors: [0xf7b9cd, 0xfbd3e0, 0xf2a6c0], perChunk: 90, size: 0.13 },
    air: { colors: [0xfbc3d6, 0xffd9e6, 0xf5a9c3], count: 260, size: 0.22, fall: 0.6, sway: 1.2 },
    birds: 0.6,
    smoke: 0xeee6e4,
  },

  // Deep autumn forest: dense orange/red/yellow trees right up to the road,
  // soft filtered light, a damp road with fallen leaves.
  autumn: {
    label: 'Autumn forest',
    road: 'forest', seed: 11,
    sky: { top: 0x7f93a8, horizon: 0xe8c49a, bottom: 0x9c7a55, sun: 0xffe2b0, sunDir: [-0.5, 0.3, 0.8] },
    fog: { color: 0xc9a982, near: 25, far: 260 },
    hemi: { sky: 0xffe6c8, ground: 0x5a3e24, intensity: 1.2 },
    sunLight: { color: 0xffd6a0, intensity: 2.0 },
    exposure: 1.0,
    ground: { verge: 0x8a6a35, a: 0x7a5a2e, b: 0x9a6b2c, rock: 0x6e6258 },
    asphalt: 0x3a3b3f, shoulder: 0x6e5838, roadRough: 0.62,
    centre: 'dashed', centreColor: 0xe9b92a, edgeColor: 0xe9e6dc,
    terrain: { up: 0.16, upMax: 12, down: 0.1, downMax: 6, sideWave: 500, noise: 1.6 },
    guardrails: false,
    trees: { perTile: 70, nearRoad: 2.4, kinds: [['autumn', 7], ['pine', 2], ['birch', 2]] },
    palette: { autumn: [0xd9662a, 0xc94a24, 0xe89a2e, 0xf0b93a, 0xb8441f, 0xe07b2c], pine: [0x34503a, 0x2c4632], birch: [0xf1c440, 0xe8b13a, 0xf5d35a] },
    ridges: { near: 0x7d6a58, far: 0xa8917a, height: 70 },
    roadLitter: { colors: [0xd9662a, 0xc94a24, 0xe89a2e, 0xf0b93a, 0x9a4a22], perChunk: 260, size: 0.16 },
    air: { colors: [0xe07b2c, 0xd9662a, 0xf0b93a, 0xc94a24], count: 220, size: 0.26, fall: 0.9, sway: 1.6 },
    birds: 1,
    smoke: 0xd9cbb8,
  },

  // Open golden hills at sunset: long sweepers, golden grass, a few lone trees.
  hills: {
    label: 'Golden hills',
    road: 'hills', seed: 5,
    sky: { top: 0x3f5c9e, horizon: 0xffa465, bottom: 0xe08d5a, sun: 0xffc070, sunDir: [0.6, 0.1, 1] },
    fog: { color: 0xf2ac78, near: 80, far: 600 },
    hemi: { sky: 0xffd7b0, ground: 0x6b5a30, intensity: 1.45 },
    sunLight: { color: 0xffb870, intensity: 2.8 },
    exposure: 1.0,
    ground: { verge: 0x9c8f45, a: 0xb79f4a, b: 0x8f8a3e, rock: 0x8a7558 },
    asphalt: 0x45464b, shoulder: 0x9c8a62, roadRough: 0.85,
    centre: 'double', centreColor: 0xf2c230, edgeColor: 0xf3f1ea,
    terrain: { up: 0.12, upMax: 20, down: 0.1, downMax: 14, sideWave: 900, noise: 5 },
    guardrails: false,
    fence: true,
    trees: { perTile: 4, nearRoad: 8, kinds: [['round', 3], ['pine', 1]] },
    palette: { round: [0x5f6f33, 0x6d7a35, 0x55652e], pine: [0x3d5a35] },
    ridges: { near: 0x9a7c88, far: 0xc69a92, height: 110 },
    roadLitter: { colors: [0xc9a85a], perChunk: 20, size: 0.1 },
    air: { colors: [0xffe2a8, 0xfff0c8], count: 140, size: 0.12, fall: 0.05, sway: 0.6 },
    birds: 0.4,
    smoke: 0xe6cfa6,
  },
};

export const THEME_ORDER = ['touge', 'autumn', 'hills'];
