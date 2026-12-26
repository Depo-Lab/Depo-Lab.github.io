// Floor plans for the interior-design walk.
// Room rect: [x1, z1, x2, z2]. `s` = plan units per metre. Item `at` uses plan units, sizes are metres.
// rot: 0 faces +z (down on the plan), 90 faces +x, 180 faces -z, -90 faces -x.

const room = (id, name, r, floor, wall, more = {}) => ({ id, name, r, floor, wall, ...more });
const it = (t, x, z, rot = 0, o = {}) => ({ t, at: [x, z], rot, ...o });
const door = (x, z, w, o = {}) => ({ at: [x, z], w, ...o });
const win = (x, z, w, o = {}) => ({ at: [x, z], w, ...o });
const chairs = (x, z, dx, dz, n, color) => {
  const out = [];
  for (let i = 0; i < n; i++) {
    const cx = x + (i - (n - 1) / 2) * dx;
    out.push(it('chair', cx, z - dz, 0, { color }), it('chair', cx, z + dz, 180, { color }));
  }
  return out;
};

const CREAM = '#ece3cf';
const WHITE = '#e9e7e2';

// ---------------- 1. Teras Dubleks (the owner's two floor plans, checked against the walkthrough video) ----------------
// Plan units are pixels of the owner's drawings (66 px = 1 m). Both origins put the stairwell on the same spot.
const TERRA = '#a8552f';
const teras = {
  s: 66,
  railingStyle: 'turned',
  stairKind: 'teras',
  chapters: {
    'Teras Dubleks': ['alt', 'antre'], 'Antre': ['alt', 'antre'], 'Mutfak': ['alt', 'mutfak'], 'Salon': ['alt', 'salon'],
    'Yatak odası': ['alt', 'yatakB'], 'İkinci oda': ['alt', 'pembe'], 'Giyinme odası': ['alt', 'giyinme'],
    'Üst kata': ['ust', 'oturma'], 'Üst salon': ['ust', 'oturma'], 'Banyo': ['ust', 'banyo'], 'Teras': ['ust', 'teras'],
  },
  // first flight westwards from the hall, winders turning right, second flight back eastwards
  flights: [
    { x1: -3.57, x2: -1.97, z1: 0.31, z2: 1.36, axis: 'x', from: -1.97, to: -3.57, y1: 0, y2: 1.25 },
    { x1: -4.59, x2: -3.57, z1: -0.73, z2: 1.36, axis: 'z', from: 1.0, to: -0.2, y1: 1.25, y2: 1.85 },
    { x1: -3.57, x2: -1.97, z1: -0.73, z2: 0.31, axis: 'x', from: -3.57, to: -1.97, y1: 1.85, y2: 3.05 },
  ],
  rails: [
    { x1: -3.57, x2: -1.97, z1: 0.28, z2: 0.34 },
    { x1: -2.03, x2: -1.97, z1: -0.73, z2: 0.31, level: 0 },
  ],
  openings: [{ x1: -4.59, x2: -1.97, z1: -0.73, z2: 1.36 }],
  railings: [[-4.59, -0.73, -1.97, -0.73], [-1.97, 0.31, -1.97, 1.33]],
  floors: [
    {
      id: 'alt', name: 'Alt kat', origin: [1000, 440],
      rooms: [
        room('antre', 'Antre', [870, 298, 1100, 613], 'stone', CREAM, { view: [1045, 590, 930, 330] }),
        room('giris', 'Giriş', [870, 613, 995, 705], 'stone', CREAM, { hide: true }),
        room('salon', 'Salon', [1100, 298, 1432, 613], 'bamboo', CREAM, { view: [1135, 590, 1330, 380] }),
        room('mutfak', 'Mutfak', [995, 613, 1432, 885], 'stone', CREAM, { view: [1055, 650, 1330, 800] }),
        room('balkonM', 'Balkon', [995, 885, 1432, 955], 'stone', '#cfc6b4', { open: true }),
        room('yatakB', 'Büyük yatak odası', [522, 58, 870, 230], 'bamboo', CREAM, { view: [830, 205, 590, 110] }),
        room('giyinme', 'Giyinme', [522, 230, 870, 392], 'bamboo', CREAM, { view: [830, 345, 560, 300] }),
        room('pembe', 'Pembe oda', [870, 58, 1003, 298], 'bamboo', '#e8c3c6', { view: [955, 275, 925, 90] }),
        room('yatakB2', 'Yatak odası', [1003, 58, 1278, 298], 'bamboo', CREAM, { view: [1030, 265, 1210, 130] }),
        room('merdiven', 'Merdiven', [697, 392, 870, 530], 'granite', TERRA, { hide: true }),
        room('wc', 'Lavabo', [697, 530, 870, 608], 'darkTile', '#d8b274', { view: [845, 572, 720, 570] }),
        room('balkonY', 'Balkon', [522, 392, 697, 473], 'stone', '#cfc6b4', { open: true, hide: true }),
      ],
      doors: [
        door(870, 461, 138, { plain: true, full: true }), door(870, 345, 58, { style: 'oak' }), door(960, 298, 56, { style: 'oak' }), door(1040, 298, 56, { style: 'oak' }),
        door(1100, 557, 62, { style: 'oak' }), door(870, 575, 52, { style: 'oak' }), door(1065, 613, 60, { style: 'oak' }), door(932, 613, 120, { plain: true, full: true }),
        door(655, 230, 144, { plain: true }), door(628, 392, 58, { style: 'balcony' }), door(1345, 885, 60, { style: 'balcony' }),
      ],
      windows: [
        win(522, 150, 80), win(575, 392, 46, { sill: 0.9 }), win(938, 58, 90), win(1125, 58, 95), win(1325, 298, 60),
        win(1432, 465, 180), win(1432, 750, 130, { sill: 0.9 }), win(940, 705, 62, { entry: true }),
      ],
      items: [
        // hall
        it('rug', 992, 440, 0, { w: 2, d: 3.2, tex: 'tulip' }), it('console', 1083, 420, -90), it('roundMirror', 1092, 420, -90),
        it('radiator', 901, 307, 0, { w: 0.6 }), it('slideWardrobe', 892, 660, 90, { w: 1.2, white: true }),
        it('closet', 866, 424, 90, { w: 0.85 }),
        it('ceilDisc', 985, 350), it('ceilDisc', 985, 440), it('ceilDisc', 985, 530),
        // salon: TV wall on the west, two blue sofas, the cream set by the window
        it('tvUnit', 1116, 405, 90), it('sofa', 1215, 324, 0, { w: 2.5, tint: '#4f6f9e', flat: true }),
        it('sofa', 1235, 586, 180, { w: 2.2, tint: '#4f6f9e', flat: true }), it('sofa', 1402, 470, -90, { w: 2.2, color: '#e3dac8' }),
        it('armchair', 1388, 345, -40, { tint: '#efe2c6' }), it('coffee', 1330, 465, 90, { color: '#eee8dc' }),
        it('rug', 1225, 455, 90, { w: 2.4, d: 3, tex: 'grey' }), it('curtain', 1425, 465, -90, { w: 3.6, color: '#b9b4a8' }),
        it('ceilRing', 1270, 455),
        // kitchen, sideways beside the entrance: sink wall to the south, hob by the door, fridge and ovens to the north, table at the east end
        it('kitchen', 1119, 861, 180, { mods: ['drawers', 'door', 'dw', 'sink', 'drawers', 'corner'], splash: 'mosaic' }),
        it('kitchen', 1019, 765, 90, { mods: ['door', 'drawers', 'stove', 'door'], splash: 'mosaic' }),
        it('kitchen', 1220, 637.4, 0, { mods: ['drawers', 'door', 'door', 'fridge', 'tall'], uppers: ['none', 'none', 'none'] }),
        it('picture', 1145, 619, 0), it('wallTv', 1370, 619, 0), it('stool', 1372, 645),
        it('rug', 1175, 750, 90, { w: 1.5, d: 2.7, tex: 'grey' }), it('rug', 1345, 750, 0, { w: 2.1, d: 2.1, tex: 'grey' }),
        it('glassTable', 1345, 750, 0),
        it('chair', 1323, 713, 0, { tint: '#ddd3bd' }), it('chair', 1367, 713, 0, { tint: '#ddd3bd' }),
        it('chair', 1323, 787, 180, { tint: '#ddd3bd' }), it('chair', 1367, 787, 180, { tint: '#ddd3bd' }),
        it('radiator', 1274, 878, 180, { w: 0.8 }), it('curtain', 1424, 750, -90, { w: 3.6, color: '#cfc9bf' }),
        it('ceilDisc', 1100, 750), it('ceilDisc', 1220, 750), it('ceilDisc', 1345, 750),
        it('planter', 1045, 920), it('planter', 1385, 920),
        // big bedroom and its dressing room
        it('bed', 620, 133, 0, { w: 1.6, color: '#b9607f' }), it('rug', 735, 140, 0, { w: 1.2, d: 2.2, tex: 'grey' }),
        it('dresser', 848, 140, -90, { w: 1.6 }), it('chandelier', 700, 140),
        it('carvedWardrobe', 543, 310, 90, { w: 1.9, mirror: true }), it('ottoman', 700, 308),
        it('rug', 700, 308, 90, { w: 2, d: 2.6, tex: 'grey' }), it('dresser', 805, 253, 0, { w: 1.2 }),
        it('radiator', 575, 383, 180, { w: 0.65 }), it('chandelier', 700, 305),
        // pink room
        it('wallPanel', 997, 178, -90, { w: 3.4, color: '#d98c98' }), it('bed', 935, 130, -90, { w: 1.2, color: '#d993ab' }),
        it('sideTable', 980, 214), it('rug', 925, 225, 0, { w: 1.2, d: 1.5, tex: 'grey' }),
        it('dresser', 888, 262, 90, { w: 1, white: true }), it('pendant', 935, 160),
        // second bedroom
        it('bed', 1205, 150, -90, { w: 1.6, color: '#e8e2d6' }), it('slideWardrobe', 1150, 271, 180, { w: 1.8, white: true }),
        it('wallPanel', 1175, 293, 180, { w: 2.9, color: '#b3263c' }), it('tvUnit', 1019, 140, 90),
        it('sideTable', 1258, 82), it('rug', 1120, 150, 0, { w: 1.4, d: 2.2, tex: 'grey' }), it('pendant', 1140, 170),
        // washroom under the stairs
        it('harlequin', 783, 536, 0, { w: 2.45 }), it('vanity', 760, 548, 0), it('toilet', 718, 573, 90),
      ],
    },
    {
      id: 'ust', name: 'Üst kat', origin: [938, 535],
      rooms: [
        room('oturma', 'Oturma alanı', [808, 395, 1425, 808], 'bamboo', CREAM, { wave: true, view: [850, 640, 1330, 570] }),
        room('yemek', 'Yemek alanı', [808, 75, 1425, 395], 'bamboo', CREAM, { wave: true, view: [870, 375, 1270, 170] }),
        room('sahanlik', 'Sahanlık', [537, 320, 808, 487], 'bamboo', CREAM, { hide: true }),
        room('merdiven', 'Merdiven', [635, 487, 808, 625], 'granite', TERRA, { hide: true }),
        room('saft', 'Baca', [537, 487, 635, 625], 'bamboo', TERRA, { hide: true }),
        room('bosK', 'Boşluk', [537, 625, 808, 680], 'bamboo', CREAM, { hide: true }),
        room('banyo', 'Banyo', [537, 680, 808, 862], 'darkTile', '#c49a6c', { dark: true, view: [790, 745, 560, 785] }),
        room('bosG', 'Boşluk', [537, 862, 808, 918], 'bamboo', CREAM, { hide: true }),
        room('teras', 'Teras', [537, 75, 808, 320], 'stone', '#8f8a84', { open: true, view: [770, 290, 600, 110] }),
        room('utu', 'Ütü odası', [930, 808, 1330, 1090], 'bamboo', CREAM, { view: [965, 850, 1280, 1010] }),
        room('camasir', 'Çamaşır odası', [350, 320, 537, 560], 'stone', CREAM, { view: [515, 405, 370, 500] }),
      ],
      doors: [
        door(808, 403.5, 167, { plain: true, full: true }), door(808, 556, 138, { plain: true, full: true }),
        door(721.5, 487, 173, { plain: true, full: true }), door(859, 395, 102, { plain: true, full: true }),
        door(1155, 395, 400, { plain: true, full: true }),
        door(612, 320, 66, { style: 'balcony' }), door(537, 400, 60, { style: 'oak' }), door(808, 748, 60, { style: 'bath' }), door(1060, 808, 62, { style: 'oak' }),
      ],
      windows: [
        win(735, 320, 80, { sill: 0.9 }), win(1188, 75, 215), win(1425, 235, 200), win(1425, 590, 250),
        win(1085, 1090, 120), win(350, 450, 40, { sill: 1.5 }),
      ],
      items: [
        // seating: two carved sofas face to face, two armchairs by the window, striped rug, lace on the table
        it('rug', 1190, 605, 90, { w: 3.4, d: 4.6, tex: 'stripe' }),
        it('classicSofa', 1185, 478, 0, { w: 2.6 }), it('classicSofa', 1185, 728, 180, { w: 2.6 }),
        it('classicSofa', 1370, 560, -90, { w: 1.1 }), it('classicSofa', 1370, 650, -90, { w: 1.1 }),
        it('coffee', 1190, 603, 0, { color: '#efe9dc', wood: true }), it('lace', 1190, 603, 0, { w: 1.34, d: 0.84, y: 0.46 }),
        it('curtain', 1418, 590, -90, { w: 4.4, color: '#2e2530', ties: true }),
        it('radiator', 945, 800, 180, { w: 1 }), it('dresser', 852, 794, 180, { w: 0.9, white: true }), it('pot', 852, 794, 0, { s: 0.6 }),
        it('arch', 1155, 395, 0, { w: 6.1 }),
        it('ceilDisc', 1350, 440), it('ceilDisc', 900, 440), it('ceilDisc', 900, 700),
        // dining
        it('rug', 1175, 235, 90, { w: 3.2, d: 4.2, tex: 'stripe' }),
        it('table', 1175, 235, 0, { w: 2.8, d: 1.1 }), it('lace', 1175, 235, 0, { w: 2.86, d: 1.16, y: 0.79 }),
        ...chairs(1175, 235, 52, 52, 3, '#8a6a32'),
        it('dresser', 832, 165, 90, { w: 2 }), it('roundMirror', 815, 165, 90), it('dresser', 1010, 96, 0, { w: 1.3 }),
        it('vitrine', 1290, 378, 180), it('sideTable', 915, 374, 180),
        it('curtain', 1188, 82, 0, { w: 4, color: '#2e2530', ties: true }),
        it('curtain', 1418, 235, -90, { w: 3.8, color: '#2e2530', ties: true }),
        it('ceilDisc', 1350, 120), it('ceilDisc', 900, 120),
        // runner in front of the laundry door
        it('rug', 640, 400, 90, { w: 0.8, d: 2.8, tex: 'runner' }),
        // ironing room: a whole wall of beige sliding wardrobes, pink spotted bed, TV
        it('slideWardrobe', 1311, 948, -90, { w: 3.8, color: '#cfb58c' }), it('bed', 1000, 1010, 90, { w: 0.9, color: '#d86a93' }),
        it('ironingBoard', 1215, 900, 90), it('wallTv', 935, 900, 90), it('dresser', 945, 900, 90, { w: 1.1 }),
        it('rug', 1140, 950, 90, { w: 1.9, d: 2.5, tex: 'swirl' }), it('radiator', 1085, 1082, 180, { w: 1 }),
        it('curtain', 1085, 1082, 180, { w: 2.3, color: '#cfc9bf' }), it('pendant', 1130, 950),
        // laundry: oak units, L worktop with the sink, washer, red boiler and pots everywhere
        it('counter', 373, 420, 90, { w: 1.3, upper: true, wood: true }), it('counter', 425, 343, 0, { w: 1.1, sink: true, wood: true }),
        it('washer', 373, 505, 90), it('boiler', 358, 350, 45), it('plantShelf', 505, 325, 0, { w: 0.9 }),
        it('pot', 505, 530), it('pot', 465, 535, 0, { s: 1.2 }), it('pot', 510, 490, 0, { s: 0.8 }), it('pot', 420, 537, 0, { s: 0.9 }),
        // bathroom: beige tiles, shower cabin in the far corner, wall-hung toilet, vanity at the far end
        it('tileWall', 672, 685, 0, { w: 4.05 }), it('tileWall', 672, 857, 180, { w: 4.05 }), it('tileWall', 542, 771, 90, { w: 2.75 }),
        it('shower', 590, 728, 0), it('tiledBox', 695, 850, 180), it('toilet', 695, 831, 180), it('vanity', 562, 815, 90),
        it('rug', 680, 762, 90, { w: 0.9, d: 2.4, tex: 'bath' }), it('towelRail', 735, 690, 0),
        // terrace
        it('planter', 570, 100, 0), it('planter', 630, 100, 0), it('planter', 690, 100, 0), it('planter', 750, 100, 0),
        it('planter', 556, 165, 90), it('planter', 556, 225, 90), it('stool', 770, 130),
      ],
    },
  ],
};

// ---------------- 2. Galeri Dubleks (laid out from the walkthrough video; metres) ----------------
const GREIGE = '#d8d2c4';
const galeri = {
  s: 1,
  chapters: {
    'Galeri Dubleks': ['alt', 'hol'], 'Lobi': ['alt', 'hol'], 'Giriş holü': ['alt', 'hol'], 'Salon': ['alt', 'salon'],
    'Merdiven': ['alt', 'hol'], 'Galeri katı': ['ust', 'galeri'],
  },
  // two flights joined by winders in the north-east corner
  flights: [
    { x1: 1.4, x2: 2.5, z1: -2.5, z2: -0.6, axis: 'z', from: -0.6, to: -2.5, y1: 0, y2: 1.25 },
    { x1: 1.4, x2: 3.6, z1: -3.5, z2: -2.5, axis: 'x', from: 1.9, to: 3.1, y1: 1.25, y2: 1.85 },
    { x1: 2.5, x2: 3.6, z1: -2.5, z2: -0.6, axis: 'z', from: -2.5, to: -0.6, y1: 1.85, y2: 3.05 },
  ],
  rails: [
    { x1: 2.47, x2: 2.53, z1: -2.5, z2: -0.6 },
    { x1: 1.37, x2: 1.43, z1: -3.5, z2: -0.6 },
    { x1: 2.5, x2: 3.6, z1: -0.66, z2: -0.6, level: 0 },
  ],
  openings: [{ x1: -1.8, x2: 1.4, z1: -1.6, z2: 1.5 }, { x1: 1.4, x2: 3.6, z1: -3.5, z2: -0.6 }],
  railings: [
    [-1.8, -1.6, 1.4, -1.6], [-1.8, 1.5, 1.4, 1.5], [-1.8, -1.6, -1.8, 1.5],
    [1.4, -1.6, 1.4, 1.5], [1.4, -3.45, 1.4, -1.6], [1.4, -0.6, 2.5, -0.6],
  ],
  floors: [
    {
      id: 'alt', name: 'Alt kat', origin: [0, 0],
      rooms: [
        room('hol', 'Giriş holü', [-3.6, -3.5, 3.6, 3.5], 'checker', GREIGE, { view: [0.1, 3.05, 0.5, -1] }),
        room('salon', 'Salon', [-9.2, -1.2, -3.6, 6.4], 'greyoak', '#dcd8d2', { view: [-4.2, 5.7, -7.4, 0.4] }),
        room('yatak', 'Yatak odası', [-3.6, -7, -1.25, -3.5], 'greyoak', '#ded6c8'),
        room('calisma', 'Çalışma odası', [-1.25, -7, 1.4, -3.5], 'greyoak', '#d6dbd6'),
        room('banyo', 'Banyo', [-6.4, -3.5, -3.6, -1.6], 'cream', '#d9c4a4'),
        room('oda', 'Oda', [3.6, -1.2, 7, 2.6], 'greyoak', '#dcd3d0'),
      ],
      doors: [
        door(-3.6, 1.5, 1.5, { style: 'frost' }),
        door(-2.1, -3.5, 0.95, { style: 'dark' }), door(-0.4, -3.5, 0.95, { style: 'frost' }),
        door(-3.6, -2.3, 0.95, { style: 'frost' }), door(3.6, 0.1, 0.95, { style: 'dark' }),
      ],
      windows: [
        win(-6.4, -1.2, 3.4),
        win(-2.4, -7, 1.2), win(0.1, -7, 1.4), win(7, 0.7, 1.6),
        win(0.3, 3.5, 1.05, { entry: true, style: 'steel' }),
      ],
      items: [
        // hall
        it('flowers', -3.2, -3.1), it('topiary', 3.25, 0.95), it('ringCabinet', 3.3, 2.35, -90, { w: 1.7, h: 2.35 }),
        it('ringCabinet', -1.9, 3.24, 180, { w: 1.8, h: 0.92 }),
        it('fretCeil', 0, 2.55, 0, { w: 4.6, d: 0.55 }), it('fretCeil', -2.7, 0, 0, { w: 0.55, d: 4.2 }),
        it('fretCeil', -0.6, -2.55, 0, { w: 3.4, d: 0.55 }),
        // rooms behind the hall doors (representative: they were not filmed)
        it('bed', -2.55, -6.2, 90, { w: 1.1, color: '#8f9bab' }), it('slideWardrobe', -3.22, -4.5, 90, { w: 1.4, white: true }), it('pendant', -2.4, -5.3),
        it('sofa', 0.05, -6.45, 0, { w: 1.9, color: '#8a8378' }), it('table', 0.95, -4.9, 90, { w: 1.1, d: 0.6 }), it('chair', 0.45, -4.9, 90),
        it('rug', 0.05, -5.4, 0, { w: 1.6, d: 1.8, tex: 'grey' }), it('pendant', 0.1, -5.3),
        it('washer', -6.0, -3.1, 0), it('toilet', -5.95, -2.05, 90), it('vanity', -4.7, -3.15, 0),
        it('bed', 5.9, 1.3, -90, { w: 1.5, color: '#c9b79a' }), it('slideWardrobe', 5.6, -0.8, 0, { w: 1.8, white: true }), it('pendant', 5.1, 0.7),
        // salon
        it('mirrorPanels', -6.4, 2.6, 0, { w: 3.6, d: 5.6 }),
        it('curtain', -6.4, -1.05, 0, { w: 5.2, color: '#a7a39c' }),
        it('sofa', -8.6, 1, 90, { w: 2.6, tint: '#efe2c6' }), it('sofa', -4.5, 0.1, -90, { w: 2.3, tint: '#6d4a6e' }),
        it('armchair', -8.4, -0.5, 40, { tint: '#efe2c6' }), it('armchair', -5.3, -0.55, -30, { tint: '#efe2c6' }),
        it('coffee', -6.6, 0.9, 90), it('rug', -6.6, 0.9, 0, { w: 3, d: 3, tex: 'grey' }),
        it('table', -6.5, 4.2, 90, { w: 2.6, d: 1.15, tint: '#fff0d0' }),
        it('chair', -7.35, 3.45, 90, { tint: '#e9d9b4' }), it('chair', -7.35, 4.2, 90, { tint: '#e9d9b4' }), it('chair', -7.35, 4.95, 90, { tint: '#e9d9b4' }),
        it('chair', -5.65, 3.45, -90, { tint: '#e9d9b4' }), it('chair', -5.65, 4.2, -90, { tint: '#e9d9b4' }), it('chair', -5.65, 4.95, -90, { tint: '#e9d9b4' }),
        it('accentWall', -9.2, 4.3, 90, { w: 3 }),
        it('sconce', -9.2, 0, 90), it('sconce', -9.2, 2.2, 90), it('sconce', -3.6, 3.4, -90), it('sconce', -3.6, 5.4, -90),
      ],
    },
    {
      id: 'ust', name: 'Galeri katı', origin: [0, 0],
      rooms: [
        room('galeri', 'Galeri katı', [-3.6, -3.5, 3.6, 3.5], 'greyoak', GREIGE, { view: [2.9, 2.7, -0.9, -0.7] }),
        room('oturma', 'Üst oturma odası', [-7, -3.5, -3.6, 0.35], 'greyoak', '#dcd8d2'),
        room('balkon', 'Balkon', [-5.2, 0.35, -3.6, 2.4], 'stone', '#cfc6b4', { open: true }),
        room('ustYatak', 'Üst yatak odası', [3.6, -0.2, 7, 3.5], 'greyoak', '#ded6c8'),
      ],
      doors: [
        door(-3.6, -0.7, 1.5, { style: 'dark' }), door(-3.6, 1.0, 0.95, { style: 'balcony' }),
        door(3.6, 1.3, 0.95, { style: 'frost' }),
      ],
      windows: [win(-7, -1.6, 1.6), win(7, 1.6, 1.6)],
      items: [
        it('sofa', -6.5, -1.6, 90, { w: 2.2, color: '#9a8f7d' }), it('coffee', -5.4, -1.6, 90), it('tvUnit', -5.3, -3.22, 0),
        it('rug', -5.4, -1.6, 0, { w: 2, d: 2.4, tex: 'grey' }), it('pendant', -5.3, -1.6),
        it('armchair', -4.7, 1.85, 120), it('planter', -5.0, 1.0, 90),
        it('bed', 5.95, 2.45, -90, { w: 1.4, color: '#b98f8c' }), it('slideWardrobe', 5.5, 0.2, 0, { w: 1.8, white: true }), it('pendant', 5.1, 1.7),
        it('wallPlates', -0.3, 3.5, 180), it('armchair', -2.9, 2.75, 140, { tint: '#e0b45c' }),
        it('screen', -3.0, -2.55, 50), it('sideTable', -1.7, 3.05),
        it('curtain', -3.47, 1.0, 90, { w: 1.6, color: '#b9b2a6' }),
        it('fretCeil', 0, 2.45, 0, { w: 4.6, d: 0.5 }), it('fretCeil', -2.55, -0.2, 0, { w: 0.5, d: 3.8 }),
        it('ceilBox', 0.6, -2.4, 0, { w: 1.7, d: 1.1 }),
      ],
    },
  ],
};

// ---------------- 3. Ferah Daire (laid out from the walkthrough video, metres) ----------------
const PALE = '#dddddb';
const greyChair = (x, z, rot) => it('chair', x, z, rot, { tint: '#d8c9a8' });
const ferah = {
  s: 1,
  chapters: {
    'Ferah Daire': ['kat', 'antre'], 'Lobi': ['kat', 'antre'], 'Antre': ['kat', 'antre'], 'Mutfak': ['kat', 'mutfak'],
    'Salon': ['kat', 'salon'], 'Misafir salonu': ['kat', 'misafir'], 'Oda': ['kat', 'oda'], 'Banyo': ['kat', 'banyo'],
    'Ebeveyn odası': ['kat', 'ebeveyn'],
  },
  floors: [
    {
      id: 'kat', name: 'Daire',
      rooms: [
        room('antre', 'Antre', [0, 0, 3.6, 8.2], 'cream', PALE, { view: [2.3, 7.7, 0.7, 3.6] }),
        room('salon', 'Salon', [-8.4, 0, 0, 5], 'cherry', PALE, { view: [-0.6, 4.1, -6, 1.6] }),
        room('mutfak', 'Mutfak', [-6.8, 5, 0, 8.2], 'cream', PALE, { view: [-0.55, 5.7, -4.5, 7] }),
        room('misafir', 'Misafir salonu', [-2.4, -4.6, 1.7, 0], 'cherry', PALE, { view: [0.9, -0.5, -0.9, -3.8] }),
        room('oda', 'Oda', [1.7, -4.6, 5.4, 0], 'cherry', PALE, { view: [3.7, -0.5, 3.2, -3.8] }),
        room('koridor', 'Koridor', [3.6, 0.9, 7.8, 2.3], 'cream', PALE, { view: [3.9, 1.6, 7.6, 1.6] }),
        room('wc', 'Lavabo', [3.6, 2.3, 5.4, 4.6], 'cream', '#b9936c', { view: [4.55, 2.6, 3.9, 4.2] }),
        room('banyo', 'Banyo', [5.4, 2.3, 7.8, 6.2], 'cream', '#d6bd97', { view: [6.5, 2.7, 6.5, 5.6] }),
        room('ebeveyn', 'Ebeveyn odası', [7.8, -1.2, 12.2, 3.6], 'cherry', PALE, { view: [8.2, 2, 11, 0] }),
      ],
      doors: [
        door(0.9, 0, 1, { style: 'wenge' }), door(2.6, 0, 1, { style: 'wenge' }), door(0, 3.9, 1.6, { style: 'wenge' }),
        door(0, 5.6, 1, { style: 'wenge', ajar: true }), door(3.6, 1.6, 1.3, { plain: true }), door(4.5, 2.3, 0.85, { style: 'wenge' }),
        door(6.5, 2.3, 0.95, { style: 'wenge' }), door(7.8, 1.6, 1, { style: 'wenge' }), door(-6.8, 6, 0.95, { style: 'balcony' }),
      ],
      windows: [
        win(-8.4, 2.5, 3.8), win(-0.4, -4.6, 2.6), win(-2.4, -2.4, 2.4), win(3.3, -4.6, 2), win(-6.8, 7.4, 1.1, { sill: 1 }),
        win(10, -1.2, 2.2), win(2.1, 8.2, 1.1, { entry: true }),
      ],
      items: [
        // hall: white console under two round mirrors, mirrored coat units, diamond rug
        it('whiteConsole', 0.36, 2.2, 90), it('closet', 3.24, 3.5, -90, { w: 1.6 }), it('rug', 1.8, 4.2, 0, { w: 2.1, d: 5.4, tex: 'diamond' }),
        it('rug', 5.7, 1.6, 90, { w: 0.8, d: 2.4, color: '#77777a' }),
        it('ceilDisc', 1.8, 1.4), it('ceilDisc', 1.8, 4.2), it('ceilDisc', 1.8, 6.8), it('ceilDisc', 5.6, 1.6),
        // salon: sitting by the curtains, cream dining set for eight by the double door
        it('curtain', -8.3, 2.5, 90, { w: 4.4, color: '#b9b8b6' }),
        it('armchair', -7.6, 1.1, 60, { tint: '#efe6cf', flat: true }), it('armchair', -7.6, 3.9, 120, { tint: '#efe6cf', flat: true }),
        it('sideTable', -7.8, 2.5, 90),
        it('sofa', -5.7, 0.6, 0, { w: 2.5, tint: '#66666c', flat: true }), it('sofa', -5.7, 4.4, 180, { w: 2.5, tint: '#66666c', flat: true }),
        it('armchair', -3.7, 1.1, -55, { tint: '#66666c', flat: true }), it('armchair', -3.7, 3.9, -125, { tint: '#66666c', flat: true }),
        it('rug', -5.6, 2.5, 0, { w: 3.4, d: 2.9, color: '#d9d6cf' }), it('coffee', -5.6, 2.5, 0, { color: '#cfd8da' }),
        it('table', -1.7, 2.2, 90, { w: 2.4, d: 1, tint: '#efe8da' }),
        greyChair(-2.42, 1.45, 90), greyChair(-2.42, 2.2, 90), greyChair(-2.42, 2.95, 90),
        greyChair(-0.98, 1.45, -90), greyChair(-0.98, 2.2, -90), greyChair(-0.98, 2.95, -90),
        greyChair(-1.7, 0.55, 0), greyChair(-1.7, 3.85, 180),
        it('dresser', -3.2, 0.34, 0, { w: 1.5 }), it('wallClock', -5.3, 0.08, 0), it('wallClock', -6.3, 0.08, 0),
        it('picture', -0.08, 2.2, -90), it('niches', -4.4, 4.92, 180), it('pendant', -1.7, 2.2), it('pendant', -5.6, 2.5),
        it('plant', -8, 4.5),
        // kitchen, the first door on the left: cherry L, sink wall and oven to the south, hob by the door, table by the balcony
        it('kitchen', -2.18, 7.82, 180, { front: 'wood', mods: ['corner', 'drawers', 'door', 'sink', 'dw', 'door', 'stove'] }),
        it('kitchen', -0.38, 6.85, -90, { front: 'wood', mods: ['stove', 'drawers'] }),
        it('whiteFridge', -1.6, 5.42, 0), it('rug', -2.6, 6.45, 90, { w: 1.2, d: 3, tex: 'diamond' }),
        it('table', -5.35, 6.6, 90, { w: 1.3, d: 0.85 }),
        it('chair', -6, 6.3, 90), it('chair', -6, 6.9, 90), it('chair', -4.7, 6.3, -90), it('chair', -4.7, 6.9, -90),
        it('curtain', -6.7, 6.7, 90, { w: 2.8, color: '#c9c6bf' }), it('ceilDisc', -2.4, 6.6), it('ceilDisc', -5.3, 6.6),
        // guest room: rose sofa and armchairs under the curtains, cream sofa opposite the window
        it('curtain', -0.4, -4.5, 0, { w: 3.6, color: '#d4d2ce' }), it('curtain', -2.3, -2.4, 90, { w: 3.2, color: '#d4d2ce' }),
        it('sofa', 0, -3.95, 0, { w: 2.4, tint: '#a9636c', flat: true }),
        it('armchair', -1.75, -3.8, 45, { tint: '#a9636c', flat: true }), it('sideTable', -1.8, -2.6, 90),
        it('armchair', -1.75, -1.5, 110, { tint: '#e6dabb', flat: true }),
        it('sofa', 1.18, -2.2, -90, { w: 2.2, tint: '#e6dabb', flat: true }),
        it('rug', -0.4, -2.3, 0, { w: 2.6, d: 2.8, color: '#bfd0c8' }), it('pendant', -0.3, -2.3),
        // study bedroom: red bed, gaming chair at the desk, drawers and pine wardrobe
        it('curtain', 3.3, -4.5, 0, { w: 2.8, color: '#c9b79a' }), it('bed', 2.9, -3.6, 90, { w: 1.1, color: '#8c1f3c' }),
        it('dresser', 5.08, -3.1, -90, { w: 1.1 }), it('carvedWardrobe', 5.02, -1.7, -90, { w: 1.2 }),
        it('desk', 2.1, -1.5, 90), it('rug', 3.6, -2.4, 0, { w: 2.2, d: 2.8, color: '#cfc6b2' }), it('pendant', 3.5, -2.3),
        // washroom
        it('tileWall', 3.67, 3.45, 90, { w: 2.25, color: '#6a3a2c', dx: 0.5, dy: 0.3 }), it('tileWall', 4.5, 4.53, 180, { w: 1.75, color: '#6a3a2c', dx: 0.5, dy: 0.3 }),
        it('vanity', 3.95, 3.2, 90), it('toilet', 4.95, 4.2, 180), it('rug', 4.6, 3.3, 0, { w: 0.6, d: 1, color: '#b9b4aa' }),
        // bathroom: screened bath at the far end, toilet left, washer, tall white cabinet and vanity right
        it('tileWall', 6.6, 6.13, 180, { w: 2.35, color: '#c9a67c' }), it('tileWall', 5.47, 4.25, 90, { w: 3.85, color: '#c9a67c' }), it('tileWall', 7.73, 4.25, -90, { w: 3.85, color: '#c9a67c' }),
        it('bathScreen', 6.6, 5.75, 180), it('washer', 5.8, 2.75, 90), it('tallWhite', 5.73, 3.45, 90), it('vanity', 5.85, 4.45, 90),
        it('toilet', 7.4, 3.7, -90), it('rug', 6.65, 3.9, 0, { w: 1.3, d: 2.4, tex: 'zigzag' }),
        // main bedroom: yellow bed with a gilded headboard, white mirrored wardrobe
        it('curtain', 10, -1.1, 0, { w: 3, color: '#dad8d3' }), it('bed', 11.05, 0.8, -90, { w: 1.8, color: '#d8cf4a' }), it('gildedHead', 12.08, 0.8, -90),
        it('dresser', 9.6, -0.88, 0, { w: 1, white: true }), it('mirror', 9.6, -1.1, 0),
        it('closet', 9.6, 3.25, 180, { w: 2.4 }), it('dresser', 11.6, -0.88, 0, { w: 0.55, white: true }),
        it('rug', 9.4, 1.3, 90, { w: 1.2, d: 2.2, color: '#d5d0c4' }), it('pendant', 10, 1.1),
      ],
    },
  ],
};

export const PLANS = { teras, galeri, ferah };
