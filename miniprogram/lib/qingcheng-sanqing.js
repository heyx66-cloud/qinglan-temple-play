/* Three Pure Ones shrine furnishing, using the world's static mesh batches.
 * Qingcheng layout: https://www.mzb.com.cn/mzbzj/dongtai/202510/t20251017_195740.html
 * Regional seated iconography: https://www.cqkaogu.cn/web/article/1420170280920895488/web/content_1420170280920895488.html
 * The individual prop dimensions and carvings are original game designs.
 */
(function (root) {
  'use strict';

  const PI = Math.PI;
  const FLOOR = .82;
  const SHRINE_Z = -7.84;
  // Left/right here are from the figures' perspective, facing the public aisle.
  const FIGURES = [
    { x: -1.37, role: 'fan', robe: '#687867', fold: '#4d5b54', beard: '#a99d84', scale: .91 },
    { x: 0, role: 'pearl', robe: '#a1694e', fold: '#75483d', beard: '#d5bc90', scale: 1.02 },
    { x: 1.37, role: 'ruyi', robe: '#567882', fold: '#3c545d', beard: '#55443d', scale: .91 }
  ];

  function lathe(world, profile, segments = 16) {
    const T = world.T;
    const shape = new T.LatheGeometry(profile.map(([radius, height]) => new T.Vector2(radius, height)), segments);
    world.geometries.push(shape);
    return shape;
  }

  function makePalette(world) {
    const matte = (color, shininess = 0) => world._material(color, { shininess });
    return {
      lacquer: matte('#754238', 12),
      dark: matte('#382c33', 9),
      inlay: matte('#b27745', 14),
      gilt: matte('#d3a45e', 22),
      lightGold: matte('#e3bd78', 23),
      face: matte('#d9ae78', 18),
      crown: matte('#4a393e', 9),
      bronze: matte('#67745e', 20),
      porcelain: matte('#d5d4bf', 21),
      textile: matte('#9c473f', 0),
      flame: world._material('#ffe3b1', { emissive: '#ffcd84', emissiveIntensity: .85, shininess: 0 })
    };
  }

  function makeShapes(world) {
    const T = world.T;
    const ring = new T.TorusGeometry(1, .037, 6, 28);
    const robe = lathe(world, [[0,0],[.53,0],[.61,.14],[.52,.34],[.42,.45],[.35,.66],[.39,.85],[.41,1.06],[.32,1.24],[.16,1.31],[0,1.31]]);
    const vase = lathe(world, [[0,0],[.64,0],[.73,.09],[.61,.24],[.86,.48],[.82,.67],[.49,.81],[.38,.93],[.52,1],[.44,1],[.30,.91]]);
    const censer = lathe(world, [[0,0],[.65,0],[.68,.07],[.86,.19],[.98,.46],[1,.66],[.94,.78],[.91,.92],[1,1],[.87,1],[.80,.83]]);
    const petal = new T.Shape();
    petal.moveTo(0,0); petal.quadraticCurveTo(.54,.55,0,1); petal.quadraticCurveTo(-.54,.55,0,0);
    const fan = new T.ExtrudeGeometry(petal, { depth: .04, bevelEnabled: false, curveSegments: 6 });
    world.geometries.push(ring, fan);
    return { ring, robe, vase, censer, fan };
  }

  function beadBorder(world, material, x, y, z, width, spacing) {
    const count = Math.floor(width / spacing);
    for (let i = 0; i <= count; i++) {
      const px = x - width / 2 + width * i / count;
      world._ball(material, px, y, z, .027, .027, .021);
    }
  }

  function flower(world, material, shape, x, y, z, radius) {
    world._ball(material, x, y, z + .008, radius * .19, radius * .19, .014);
    for (let i = 0; i < 5; i++) {
      world._put(shape, material, x, y, z, radius * .76, radius, .14, 0, 0, i * 2 * PI / 5);
    }
  }

  function altarBackdrop(world, p, g) {
    world._box(p.dark, 0, 2.35, -8.12, 5.55, 3.02, .115);
    world._box(p.lacquer, 0, 3.815, -8.035, 5.67, .16, .19);
    world._box(p.inlay, 0, 3.705, -7.96, 5.45, .055, .08);
    beadBorder(world, p.gilt, 0, 3.714, -7.905, 5.13, .15);
    world._box(p.dark, 0, .96, SHRINE_Z, 5.27, .28, .82);
    world._box(p.lacquer, 0, 1.11, SHRINE_Z, 5.43, .082, .87);
    world._box(p.inlay, 0, 1.153, SHRINE_Z, 5.40, .037, .88);
    world._rectCollider(0, SHRINE_Z, 5.53, .91, true);
    world._cameraBox(0, 2.34, -8.07, 5.55, 3.09, .19);

    for (let i = -2; i <= 2; i++) {
      const x = i * 1.15;
      if (Math.abs(i) === 2) {
        world._box(p.lacquer, x, 2.48, -8.02, .22, 2.44, .10);
        for (const side of [-1, 1]) {
          world._box(p.gilt, x + side * .083, 2.48, -7.959, .020, 2.153, .020);
        }
        for (let tile = 0; tile < 4; tile++) {
          flower(world, p.gilt, g.fan, x, 1.67 + tile * .49, -7.958, .064);
        }
      }
    }
    for (const figure of FIGURES) {
      const x = figure.x;
      world._box(p.lacquer, x, 2.30, -8.038, 1.23, 2.32, .065);
      world._box(p.dark, x, 2.31, -7.996, 1.03, 2.08, .036);
      world._put(g.ring, p.inlay, x, 2.95, -7.97, .468, .569, .15);
      world._put(g.ring, p.gilt, x, 2.95, -7.959, .415, .511, .11);
      for (const end of [-1, 1]) {
        world._box(p.inlay, x + end * .57, 2.29, -7.982, .036, 2.22, .034);
        flower(world, p.lightGold, g.fan, x + end * .47, 3.34, -7.964, .062);
      }
    }
  }

  function statue(world, p, g, figure) {
    const x = figure.x, foot = 1.265, z = -7.752, s = figure.scale;
    const robe = world._material(figure.robe, { shininess: 13 });
    const fold = world._material(figure.fold, { shininess: 11 });
    const beard = world._material(figure.beard, { shininess: 3 });
    const y = height => foot + height * s;
    const ball = (mat, dx, height, dz, sx, sy, sz) =>
      world._ball(mat, x + dx * s, y(height), z + dz, sx * s, sy * s, sz);
    const line = (mat, ax, ay, az, bx, by, bz, radius) =>
      world._beam(mat, [x + ax * s, y(ay), z + az], [x + bx * s, y(by), z + bz], radius * s);

    world._box(p.dark, x, 1.205, z, 1.06, .093, .75);
    world._box(p.inlay, x, 1.254, z, 1.07, .034, .76);
    world._put(g.robe, robe, x, foot, z, s, s, .49);
    for (const direction of [-1, 1]) {
      const d = direction;
      ball(robe, d * .275, .35, .238, .33, .229, .22);
      ball(fold, d * .371, .66, .16, .192, .358, .157);
      line(robe, d * .308, 1.005, .07, d * .42, .65, .28, .155);
      line(robe, d * .42, .65, .28, d * .174, .65, .353, .137);
      line(p.gilt, d * .285, 1.163, .196, 0, .995, .256, .021);
      line(p.inlay, d * .515, .273, .29, d * .32, .422, .39, .018);
      line(fold, d * .389, .155, .41, d * .16, .399, .36, .018);
      ball(p.face, d * .132, .695, .381, .103, .062, .103);
      ball(p.face, d * .174, 1.449, .079, .037, .078, .058);
      line(p.crown, d * .061, 1.503, .226, d * .122, 1.510, .209, .015);
      line(p.dark, d * .068, 1.468, .226, d * .111, 1.466, .219, .010);
      line(beard, 0, 1.329, .249, d * .087, 1.358, .225, .015);
    }
    ball(p.face, 0, 1.367, .034, .099, .116, .093);
    ball(p.face, 0, 1.489, .080, .177, .205, .146);
    ball(p.face, 0, 1.411, .223, .045, .058, .059);
    ball(beard, 0, 1.218, .186, .091, figure.role === 'fan' ? .245 : .172, .069);
    line(beard, -.059, 1.342, .239, -.045, 1.186, .246, .033);
    line(beard, .06, 1.339, .239, .047, 1.182, .246, .034);
    ball(p.crown, 0, 1.643, .04, .186, .108, .153);
    world._box(p.gilt, x, y(1.642), z + .152, .289 * s, .049 * s, .065);
    ball(p.crown, 0, 1.744, .04, .121, .155, .116);
    line(p.gilt, -.125, 1.714, .136, 0, 1.867, .080, .023);
    line(p.gilt, .125, 1.714, .136, 0, 1.867, .080, .023);
    ball(p.inlay, 0, 1.766, .149, .046, .079, .034);
    ball(p.lightGold, 0, 1.768, .173, .029, .043, .015);

    if (figure.role === 'pearl') {
      ball(p.lightGold, 0, .763, .43, .101, .101, .095);
    } else if (figure.role === 'ruyi') {
      line(p.gilt, -.16, .692, .47, .154, .795, .46, .026);
      line(p.gilt, .154, .795, .46, .207, .892, .451, .026);
      ball(p.bronze, .205, .882, .448, .082, .057, .043);
      ball(p.gilt, .246, .885, .477, .047, .032, .021);
    } else {
      line(p.gilt, .065, .66, .481, .133, .821, .497, .019);
      world._put(g.fan, p.lightGold, x + .134 * s, y(.815), z + .497, .33 * s, .30 * s, .43, 0, 0, -.41);
      line(p.inlay, .133, .821, .52, .237, 1.071, .525, .009);
    }
  }

  function offeringTable(world, p, g) {
    const y = FLOOR + .72, z = -7.34;
    world._box(p.lacquer, 0, y, z, 4.25, .123, .54);
    world._box(p.dark, 0, y - .15, z, 4.15, .18, .49);
    for (const direction of [-1, 1]) {
      world._box(p.lacquer, direction * 1.91, FLOOR + .302, z - .07, .16, .604, .27);
    }
    world._box(p.textile, 0, y - .24, z + .277, 3.62, .48, .035);
    world._box(p.gilt, 0, y - .06, z + .295, 3.61, .044, .014);
    world._box(p.inlay, 0, y - .434, z + .295, 3.61, .049, .014);
    for (let i = -7; i <= 7; i++) {
      const dx = i * .229;
      const top = y - .196, bottom = y - .352;
      world._beam(p.gilt, [dx - .081, y - .274, z + .302], [dx, top, z + .302], .011);
      world._beam(p.gilt, [dx, top, z + .302], [dx + .081, y - .274, z + .302], .011);
      world._beam(p.gilt, [dx + .081, y - .274, z + .302], [dx, bottom, z + .302], .011);
      world._beam(p.gilt, [dx, bottom, z + .302], [dx - .081, y - .274, z + .302], .011);
    }
    world._rectCollider(0, z, 4.25, .55, false);

    const top = y + .08;
    world._put(g.censer, p.bronze, 0, top + .052, z + .109, .236, .205, .173);
    world._put(g.ring, p.gilt, 0, top + .257, z + .109, .230, .168, .34, PI / 2);
    for (const side of [-1, 1]) {
      world._put(g.ring, p.bronze, side * .238, top + .229, z + .109, .074, .091, .53);
      world._post(p.bronze, side * .125, top + .035, z + .174, .046, .077);
      const candle = side * 1.1;
      world._post(p.bronze, candle, top + .033, z + .152, .099, .065);
      world._post(p.bronze, candle, top + .169, z + .152, .041, .287);
      world._post(p.gilt, candle, top + .281, z + .152, .087, .035);
      world._post(p.textile, candle, top + .372, z + .152, .030, .16);
      world._ball(p.flame, candle, top + .481, z + .152, .023, .050, .019);
      const bowl = side * .626;
      world._put(g.censer, p.porcelain, bowl, top, z + .139, .121, .067, .116);
      for (let fruit = 0; fruit < 3; fruit++) {
        world._ball(fruit % 2 === 0 ? p.gilt : p.inlay, bowl + (fruit - 1) * .055, top + .094, z + .134, .045, .048, .041);
      }
      const vase = side * 1.78;
      world._put(g.vase, p.porcelain, vase, top, z + .067, .137, .39, .127);
      for (let stem = -1; stem <= 1; stem++) {
        const bloom = [vase + stem * .121, top + .625 - Math.abs(stem) * .067, z + .091 + stem * .033];
        world._beam(p.bronze, [vase, top + .36, z + .067], bloom, .012);
        flower(world, p.textile, g.fan, bloom[0], bloom[1], bloom[2], .060);
        world._ball(p.lightGold, bloom[0], bloom[1], bloom[2] + .014, .017, .016, .020);
      }
    }
    for (let ash = -1; ash <= 1; ash++) {
      world._beam(p.textile, [ash * .070, top + .228, z + .107], [ash * .084, top + .463 + ash * .025, z + .107], .011);
      world._ball(p.flame, ash * .084, top + .465 + ash * .025, z + .107, .012, .013, .012);
    }
  }

  function sideFurnishings(world, p, g) {
    for (const side of [-1, 1]) {
      const x = side * 3.35, z = -7.80;
      world._box(p.lacquer, x, 2.86, -8.11, .56, 1.25, .078);
      world._box(p.dark, x, 2.85, -8.056, .42, 1.08, .032);
      for (let i = 0; i < 3; i++) {
        flower(world, p.gilt, g.fan, x, 2.51 + i * .32, -8.03, .109);
      }
      world._post(p.dark, x, FLOOR + .075, z, .204, .15);
      world._post(p.inlay, x, FLOOR + .51, z, .064, .86);
      world._post(p.gilt, x, FLOOR + .921, z, .174, .064);
      world._post(p.flame, x, FLOOR + 1.08, z, .117, .24);
      world._post(p.dark, x, FLOOR + 1.22, z, .173, .047);
      world._circleCollider(x, z, .21);
      world._cameraBox(x, FLOOR + .61, z, .405, 1.24, .404);
    }
  }

  function build(world) {
    const palette = makePalette(world), shapes = makeShapes(world);
    altarBackdrop(world, palette, shapes);
    FIGURES.forEach(figure => statue(world, palette, shapes, figure));
    offeringTable(world, palette, shapes);
    sideFurnishings(world, palette, shapes);
  }

  const api = { build };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.QingchengSanqing = api;
})(typeof window === 'undefined' ? globalThis : window);
