// The places you can drive. Each theme picks a road style (see roadStream.js) and
// everything you see: sky, light, fog, ground, trees, road markings and what drifts
// through the air. Colours are plain hex numbers so they're easy to tweak.

export const THEMES = {
  // Japanese mountain pass at golden hour: cherry blossoms, pines, hairpins,
  // double yellow centre line, white guardrails on the drop side.
  touge: {
    label: 'Japan — mountain pass',
    road: 'touge', seed: 7,
    sky: { top: 0x6b98d0, horizon: 0xd6e0e4, bottom: 0xa8b4a0, sun: 0xfff0d6, sunDir: [0.45, 0.5, 0.75] },
    fog: { color: 0xc8d4d6, near: 60, far: 460 },
    hemi: { sky: 0xeaf2ff, ground: 0x3e4a2e, intensity: 1.35 },
    sunLight: { color: 0xfff0dc, intensity: 2.4 },
    exposure: 1.0,
    ground: { verge: 0x5e7a3a, a: 0x3f6a32, b: 0x56763a, rock: 0x7d7a70 },
    asphalt: 0x5c5e63, shoulder: 0x7c7a70, roadRough: 0.85,
    centre: 'single', centreColor: 0xf1f0ea, edgeColor: 0xf3f2ec,
    bendStripes: true,     // red-and-white painted bands on the bends, like the Irohazaka-style passes
    terrain: { up: 0.55, upMax: 60, down: 0.35, downMax: 24, sideWave: 700, noise: 4 },
    guardrails: true,
    trees: { perTile: 72, nearRoad: 2.6, kinds: [['round', 5], ['autumn', 5], ['pine', 2], ['birch', 1]] },
    palette: {
      round: [0x3d6b2f, 0x4f7d34, 0x2f5a2a, 0x6a8a36, 0x58803a],
      autumn: [0xd9662a, 0xc23e22, 0xe89a2e, 0xf0b93a, 0xb8441f],
      pine: [0x2c4d30, 0x355a36], birch: [0xe8c440, 0xd9b23a],
    },
    ridges: { near: 0x6f8494, far: 0xa3b3bf, height: 160 },
    roadLitter: { colors: [0xd9662a, 0xe89a2e, 0xc23e22, 0x6a8a36], perChunk: 50, size: 0.14 },
    air: { colors: [0xe07b2c, 0xf0b93a, 0xc94a24], count: 120, size: 0.24, fall: 0.8, sway: 1.4 },
    birds: 0.8,
    smoke: 0xeceeee,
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
