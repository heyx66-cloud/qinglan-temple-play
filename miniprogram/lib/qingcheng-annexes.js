/* Open rooms for the Qingcheng temple circuit.
 * Qingcheng Daoist Association account: https://www.mzb.com.cn/mzbzj/dongtai/202510/t20251017_195740.html
 * Changdao temple inventory: https://zh.daoinfo.org/index.php?title=%E9%9D%92%E5%9F%8E%E5%B1%B1%E5%B8%B8%E9%81%93%E8%A7%80&variant=zh-hans
 * The room sizes, furnishings and carvings are original interpretations for this walkable map.
 */
(function (root) {
  'use strict';

  const Figures = typeof module==='object'&&module.exports ? require('./qingcheng-figures.js') : root.QingchengFigures;

  const frontOf = site => site.z + site.depth / 2;
  const backOf = site => site.z - site.depth / 2;

  function interiorPoint(site) {
    return { x: site.x, z: frontOf(site) - .72 };
  }

  function containsInterior(site, x, z) {
    return Math.abs(x - site.x) < site.width / 2 - .14 && z < frontOf(site) && z > backOf(site) + .10;
  }

  function palette(world) {
    const paint = (color, shininess = 0) => world._material(color, { shininess });
    return {
      lacquer: paint('#793d34', 13), dark: paint('#49313a', 8), ochre: paint('#8f633e', 9),
      cloth: paint('#a4543b'), gold: paint('#cda35d', 20),
      face: paint('#e5bf80', 16), bronze: paint('#75836a', 19), porcelain: paint('#bac5b3', 22),
      clay: paint('#925b44', 11), indigo: paint('#405e68'), stone: paint('#797875', 6),
      stoneLight: paint('#a49681', 5), stoneDark: paint('#555457', 4)
    };
  }

  function shapeSet(world) {
    const T = world.T;
    function lathe(points) {
      const geometry = new T.LatheGeometry(points.map(pair => new T.Vector2(pair[0], pair[1])), 12);
      world.geometries.push(geometry);
      return geometry;
    }
    const ring = new T.TorusGeometry(1, .048, 6, 24);
    const niche = new T.Shape();
    niche.moveTo(-.5,0); niche.lineTo(-.5,.73);
    niche.bezierCurveTo(-.5,.87,-.25,1,0,1); niche.bezierCurveTo(.25,1,.5,.87,.5,.73);
    niche.lineTo(.5,0); niche.closePath();
    const arch = new T.ExtrudeGeometry(niche,{depth:1,bevelEnabled:false,curveSegments:12});
    world.geometries.push(ring,arch);
    return {
      ring, arch,
      jar: lathe([[0,0],[.64,0],[.76,.09],[.98,.55],[.83,.78],[.43,.93],[.51,1],[.41,1],[.36,.93]]),
      bowl: lathe([[0,0],[.52,0],[.54,.13],[.86,.43],[1,.94],[.98,1],[.90,.97],[.74,.44],[.39,.20],[0,.20]])
    };
  }

  function wall(world, material, x, y, z, width, height, depth) {
    world._box(material, x, y, z, width, height, depth);
    world._rectCollider(x, z, width, depth, true);
    world._cameraBox(x, y, z, width, height, depth);
  }

  function doorwayLeaf(world, mat, hingeX, floor, hingeZ, side, height) {
    // Each lattice leaf folds into a side bay, leaving the central aisle clear.
    const angle = side * 1.23;
    const panelWidth = .73;
    const place = (material, x, y, z, w, h, d) => {
      world._box(material, hingeX + x * Math.cos(angle) + z * Math.sin(angle), floor + y,
        hingeZ - x * Math.sin(angle) + z * Math.cos(angle), w, h, d, angle);
    };
    const inset = side * panelWidth * .5;
    place(mat.woodDark, inset, height * .5, 0, panelWidth, height, .096);
    place(mat.panelTeal, inset, height * .65, .056, .61, height * .51, .025);
    place(mat.wood, inset, height * .19, .058, .60, height * .29, .026);
    for (let i = -2; i <= 2; i++) place(mat.wood, inset + i * .116, height * .65, .072, .022, height * .52, .019);
    for (let row = 0; row < 4; row++) place(mat.wood, inset, height * (.44 + row * .13), .081, .60, .023, .018);
    place(mat.brass, side * .61, height * .38, .079, .067, .091, .022);
    const centerX = hingeX + inset * Math.cos(angle), centerZ = hingeZ - inset * Math.sin(angle);
    world._rectCollider(centerX, centerZ, .36, .73, true);
    world._cameraBox(centerX, floor + height / 2, centerZ, .36, height, .73);
  }

  function shell(world, site) {
    const { x, z, width, depth, floor, height } = site;
    const mat = world.mat, front = frontOf(site), back = backOf(site);
    const opening = Math.min(2.42, width * .61), jambHeight = Math.min(2.4, height - .28);
    world._box(mat.stoneDark, x, floor - .09, z, width + .34, .17, depth + .24);
    world._box(mat.hallFloor, x, floor - .028, z, width - .08, .068, depth - .02);
    for (let offset = .34; offset < width / 2 - .10; offset += .32) {
      for (const side of [-1, 1]) world._box(mat.wood, x + side * offset, floor + .006, z, .013, .006, depth - .11);
    }
    world._box(mat.stoneLight, x, floor + .01, front + .035, opening + .12, .045, .25);
    // End panels stop inside the side walls so they do not share the exterior plane.
    world._viewSection(() => wall(world,mat.wallWarm,x,floor+height/2,back+.09,width-.42,height,.18));
    for (const side of [-1, 1]) {
      const sideX = x + side * (width / 2 - .105);
      world._viewSection(() => {
      wall(world, mat.wallWarm, sideX, floor + height / 2, z, .21, height, depth);
      world._box(mat.woodDark, sideX - side * .116, floor + .21, z, .051, .36, depth - .21);
      world._box(mat.wood, sideX - side * .113, floor + height - .17, z, .088, .13, depth - .22);
      world._box(mat.panelTeal, sideX - side * .144, floor + 1.32, z + depth * .15, .031, .81, Math.min(1.04, depth * .45));
      for (const slat of [-.38, -.19, 0, .19, .38]) {
        world._box(mat.wood, sideX - side * .165, floor + 1.32, z + depth * .15 + slat, .041, .83, .026);
      }
      world._box(mat.wood, sideX - side * .157, floor + 1.32, z + depth * .15, .043, .038, Math.min(1.12, depth * .50));
      });

      world._viewSection(() => {
      const bay = (width - opening) / 2 - .21, bayX = x + side * (opening / 2 + bay / 2);
      wall(world, mat.wood, bayX, floor + jambHeight * .49, front - .018, bay, jambHeight * .98, .19);
      if (bay > .7) world._screen(bayX, front + .083, floor + 1.36, bay - .14, 1.52, true);
      const jambX = x + side * opening / 2;
      world._post(mat.pillarRed, jambX, floor + height / 2, front + .07, .096, height);
      world._post(mat.stoneDark, jambX, floor + .10, front + .07, .147, .20);
      world._circleCollider(jambX, front + .07, .13);
      world._cameraBox(jambX, floor + height / 2, front + .07, .25, height, .25);
      doorwayLeaf(world, mat, jambX, floor, front - .17, -side, jambHeight - .12);
      world._roofBrackets(x + side * (width * .42), floor + height - .24, front - .08);
      }).hideInside=Boolean(site.galleryWidth)||site.id==='kitchen';
    }
    world._viewSection(() => {
    world._box(mat.woodDark, x, floor + height - .05, front + .10, width + .32, .19, .27);
    world._box(mat.woodDark, x, floor + height - .28, front + .30, Math.min(2.3, width * .55), .43, .14);
    world._box(mat.brass, x, floor + height - .48, front + .37, Math.min(2.19, width * .52), .019, .012);
    world._box(mat.woodDark, x, floor + height + .012, z, width - .14, .10, depth - .15);
    for (let tile = 0; tile < 4; tile++) {
      world._box(mat.wood, x, floor + height - .16, back + depth * (.18 + tile * .21), width - .20, .15, .13);
    }
    world._foldRoof(x, floor + height + .19, z, width + .88, depth + .95, site.id==='huangdi'?.63:.88);
    world._cameraBox(x,floor+height+.43,z,width+.99,1.53,depth+1.1);
    world._cameraBox(x,floor+height-.28,front+.30,Math.min(2.3,width*.55),.43,.16);
    },site.id).hideInside=true;
  }

  function furniture(world, mat, x, y, z, width, depth, height) {
    world._box(mat.woodLight, x, y + height - .042, z, width, .084, depth);
    world._box(mat.woodDark, x, y + height - .127, z, width - .07, .099, depth - .055);
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      world._box(mat.wood, x + a * (width / 2 - .077), y + (height - .15) / 2,
        z + b * (depth / 2 - .073), .084, height - .15, .084);
    }
    world._rectCollider(x, z, width, depth, false);
  }

  function lamp(world, x, y, z, ceiling) {
    const m = world.mat;
    world._beam(m.woodDark, [x, ceiling, z], [x, y + .28, z], .023);
    world._post(m.warmPaper, x, y, z, .13, .39);
    world._post(m.brass, x, y + .207, z, .145, .047);
    world._post(m.brass, x, y - .208, z, .14, .038);
  }

  function mealRoom(world, site, p, shapes) {
    const { x, z, floor: y } = site, mat = world.mat;
    const rice = world._material('#f8ebcf', { shininess: 4 });
    const bowl = new world.T.Group(), chopsticks = new world.T.Group(), prop = new world.T.Group();
    prop.name = 'vegetarian-meal';
    prop.visible = false;
    prop.add(bowl, chopsticks);
    world.scene.add(prop);
    world.mealProps = { group: prop, bowl, chopsticks };
    world._mesh(shapes.bowl, p.porcelain, bowl, 0, 0, 0, .123, .088, .123);
    world._mesh(world.geo.sphere, rice, bowl, 0, .067, 0, .092, .043, .085);
    for (const side of [-1, 1]) {
      const stick = world._mesh(world.geo.box, p.ochre, chopsticks, side * .018, 0, .055, .011, .011, .24);
      stick.rotation.y = side * .06;
    }
    for (const side of [-1, 1]) {
      const tx = x + side * 1.22, tz = z - .29;
      furniture(world, mat, tx, y, tz, .68, 1.97, .69);
      world._bench(tx - side * .70,tz - side * .54,side * Math.PI / 2,.70,.39,.40).meal = true;
      world._box(p.indigo, tx, y + .70, tz, .52, .018, 1.69);
      for (let setting = -1; setting <= 1; setting++) {
        const dz = tz + setting * .54;
        world._put(shapes.bowl, p.porcelain, tx, y + .72, dz, .107, .081, .107);
        if (setting === -side) {
          world._put(world.geo.sphere, rice, tx, y + .778, dz, .079, .034, .076);
          for (let sprig = 0; sprig < 4; sprig++) {
            world._put(world.geo.leaf, mat.fern, tx + (sprig - 1.5) * .028, y + .79, dz - .23,
              .056, .095, 1, -Math.PI / 2, 0, sprig * 1.4);
          }
          world._put(shapes.bowl, p.indigo, tx, y + .718, dz - .23, .087, .043, .087);
        }
        world._box(p.ochre, tx - .139, y + .723, dz + .015, .022, .012, .25, .06);
        world._box(p.ochre, tx - .172, y + .723, dz + .015, .022, .012, .25, -.06);
        world._post(p.porcelain, tx + .17, y + .746, dz - .15, .049, .060);
      }
    }
    const rack = backOf(site) + .33;
    world._box(mat.woodDark, x, y + 1.10, rack, 2.41, 2.18, .29);
    for (let shelf = 0; shelf < 3; shelf++) {
      const base = y + .33 + shelf * .62;
      world._box(mat.woodLight, x, base - .035, rack + .12, 2.56, .075, .42);
      for (let item = -2; item <= 2; item++) {
        if (shelf === 2 && Math.abs(item) === 2) continue;
        const radius = .11 + ((item + 2) % 3) * .03;
        world._put(shelf === 1 ? shapes.bowl : shapes.jar, (item + shelf) % 2 ? p.porcelain : p.clay,
          x + item * .42, base, rack + .25, radius, shelf === 1 ? .10 : .28 + radius, radius);
      }
    }
    world._rectCollider(x, rack, 2.56, .56, true);
    // Two fitted bamboo steamers on the top shelf; bands and woven lid read at table height.
    const top=y+1.57,sx=x+.83,sz=rack+.23;
    for(let i=0;i<2;i++){
      world._post(p.ochre,sx,top+.075+i*.14,sz,.202,.14);
      world._post(mat.woodLight,sx,top+.130+i*.14,sz,.210,.028);
    }
    for(let i=-2;i<=2;i++){
      const span=Math.sqrt(.19*.19-(i*.062)**2)*2;
      world._box(mat.woodLight,sx+i*.062,top+.292,sz,.030,.012,span);
    }
    world._beam(p.ochre,[sx-.064,top+.294,sz],[sx,top+.353,sz],.021);
    world._beam(p.ochre,[sx,top+.353,sz],[sx+.064,top+.294,sz],.021);
    world._cameraBox(x, y + 1.10, rack, 2.56, 2.2, .48);
    lamp(world, x, y + 2.16, z + .06, y + site.height);
  }

  function backdrop(world, site, p, width, height) {
    const x = site.x, y = site.floor, z = backOf(site) + .216;
    world._box(p.dark, x, y + height * .47, z, width, height, .067);
    for (const side of [-1, 1]) {
      world._box(p.lacquer, x + side * (width / 2 - .035), y + height * .47, z + .043, .062, height, .055);
      world._box(p.gold, x + side * (width / 2 - .086), y + height * .47, z + .047, .017, height - .20, .025);
    }
    world._box(p.lacquer, x, y + height * .96, z + .058, width, .12, .085);
    world._box(p.gold, x, y + height * .92, z + .08, width - .11, .032, .038);
  }

  function incenseAndCandles(world, p, shapes, x, y, z, width) {
    world._put(shapes.bowl, p.bronze, x, y, z, .136, .128, .136);
    for (const side of [-1, 0, 1]) world._beam(p.cloth, [x + side * .039, y + .06, z], [x + side * .045, y + .29, z], .006);
    for (const side of [-1, 1]) {
      const dx = x + side * width;
      world._post(p.bronze, dx, y + .035, z, .069, .07);
      world._post(p.cloth, dx, y + .147, z, .024, .18);
      world._ball(world.mat.warmPaper, dx, y + .252, z, .016, .033, .016);
    }
  }

  function springCourt(world, site) {
    const m = world.mat, x = site.x + .65, y = site.floor, z = site.z - 1.13, T = world.T;
    const water = world._material('#4e8e88', { shininess: 38, specular: '#9fc1ac' });
    const glint = world._material('#9bb8a6', { shininess: 12 });
    const basin = new T.CylinderGeometry(1,1,1,27);
    world._put(basin,m.stoneDark,x,y+.052,z,1.50,.103,1.10);
    world._put(basin,water,x,y+.108,z,1.33,.017,.91);
    basin.dispose();
    for (let i = 0; i < 11; i++) {
      const a = i * Math.PI * 2 / 11 + .18;
      world._put(world.geo.rock,i%3?m.ridgeStone:m.ridgeMoss,x+Math.cos(a)*1.40,y+.088,z+Math.sin(a)*1.04,
        .35+.06*Math.cos(i*2),.18+.03*(i%3),.32,0,a,0);
    }
    world._rectCollider(x,z,2.85,1.98,false);
    for (let i = 0; i < 3; i++) {
      const ring = new T.RingGeometry(.92,1,32,1,.18+i*.65,Math.PI*(1.59-i*.21));
      ring.rotateX(-Math.PI/2);
      world._put(ring,glint,x+.23,y+.124+i*.003,z-.19,.18+i*.19,1,.14+i*.16);
      ring.dispose();
    }
    [[-.83,-.94,.75],[-.18,-1.19,1.24],[.59,-1.05,.91],[1.07,-.73,.55]].forEach(([dx,dz,h],i) => {
      world._put(world.geo.rock,i%2?m.ridgeStone:m.ridgeMoss,x+dx,y+h*.38,z+dz,.55,h*.66,.43,0,i*.87,.18);
      world._circleCollider(x+dx,z+dz,.33);
    });
    world._beam(glint,[x-.10,y+.81,z-.91],[x-.04,y+.14,z-.64],.040);
    world._beam(water,[x-.02,y+.77,z-.92],[x+.055,y+.13,z-.59],.032);
    for(let i=0;i<12;i++){
      const a=2.91+i*.078,rx=x+1.27*Math.cos(a),rz=z+.88*Math.sin(a);
      const tip=[rx+.20*Math.cos(i*2.4),y+.46+.21*Math.sin(i*1.54),rz+.15*Math.sin(i*2.4)];
      world._beam(m.fern,[rx,y+.10,rz],tip,.013);
      if(i%3===0)world._ball(m.woodDark,tip[0],tip[1],tip[2],.026,.075,.026);
    }
    world._foundationPlants(x-1.62,z-.6,x-1.62,z+.88,y,-1);
    world._foundationPlants(x+.34,z-1.48,x+1.43,z-.99,y,1);
    for (let i = 0; i < 4; i++) world._put(world.flagShapes[i%3],m.path[i%3],site.x-.46+i*.22,y-.019,site.z+1.9-i*.53,
      1.28,.067,.39,0,-.19-i*.16,0);
    world._bench(site.x-.91,site.z+.46,Math.PI*.5);
  }

  function yellowEmperorRoom(world, site, p, shapes, sculpt) {
    const x=site.x, y=site.floor, back=backOf(site), z=back+.46;
    const mat=world.mat;
    backdrop(world,site,p,3.90,3.02);
    world._put(shapes.arch,p.lacquer,x,y+.47,back+.30,2.61,2.37,.053);
    world._put(shapes.arch,p.gold,x,y+.52,back+.361,2.27,2.24,.024);
    world._put(shapes.arch,p.indigo,x,y+.55,back+.389,2.16,2.16,.018);
    world._put(shapes.ring,p.ochre,x,y+2.28,back+.424,.631,.625,.29);
    world._put(shapes.ring,p.gold,x,y+2.28,back+.439,.555,.555,.20);
    world._box(p.dark,x,y+.11,z+.07,2.92,.17,.94);
    world._box(p.lacquer,x,y+.32,z+.07,2.73,.29,.87);
    world._box(p.ochre,x,y+.472,z+.07,2.81,.053,.90);
    world._box(p.gold,x,y+.504,z+.07,2.85,.022,.932);
    for (const side of [-1,1]) {
      const post=x+side*1.46;
      world._post(p.lacquer,post,y+1.71,z,.096,2.64);
      world._post(p.gold,post,y+2.92,z,.13,.078);
      world._post(p.ochre,post,y+.52,z,.15,.118);
      world._put(shapes.jar,p.porcelain,x+side*1.11,y+.518,z+.06,.117,.34,.117);
      lamp(world,x+side*1.70,y+2.39,back+.97,y+site.height);
      for(let i=0;i<4;i++) {
        const px=x+side*(.21+i*.25);
        world._put(world.geo.box,p.ochre,px,y+.314,z+.511,.105,.105,.019,0,0,Math.PI/4);
      }
    }
    sculpt('huangdi',{x,y:y+.520,z:z+.086,scale:1.16,stone:false});
    world._rectCollider(x,z+.07,2.91,.94,true);
    const tableZ=back+1.77;
    furniture(world,mat,x,y,tableZ,1.88,.60,.70);
    world._box(p.cloth,x,y+.702,tableZ,.56,.011,.505);
    world._box(p.cloth,x,y+.55,tableZ+.301,.56,.281,.014);
    world._box(p.gold,x,y+.424,tableZ+.310,.54,.020,.011);
    for(const side of [-1,1]){
      for(let j=0;j<5;j++)world._box(p.ochre,x+side*(.27+j*.09),y+.569,tableZ+.274,.056,.056,.019,Math.PI/4);
    }
    incenseAndCandles(world,p,shapes,x,y+.711,tableZ,.70);
    world._put(shapes.bowl,p.porcelain,x+.34,y+.709,tableZ-.093,.103,.051,.103);
  }

  function threeSovereignsRoom(world, site, p, shapes, sculpt) {
    const x=site.x,y=site.floor,back=backOf(site),z=back+.49;
    backdrop(world,site,p,5.21,2.94);
    world._box(p.stoneDark,x,y+.15,z+.06,5.10,.28,.93);
    world._box(p.stone,x,y+.33,z+.06,4.97,.17,.88);
    world._box(p.stoneLight,x,y+.433,z+.060,5.02,.057,.91);
    world._rectCollider(x,z+.06,5.11,.94,true);
    const roles=['fuxi','shennong','huangdi'];
    roles.forEach((role,i)=>{
      const dx=x+(i-1)*1.51;
      world._put(shapes.arch,p.stoneLight,dx,y+.447,back+.310,1.43,2.15,.069);
      world._put(shapes.arch,p.stoneDark,dx,y+.480,back+.386,1.28,2.02,.033);
      world._box(p.stone,dx,y+.474,z+.104,1.27,.057,.692);
      world._box(p.stoneLight,dx,y+.517,z+.104,1.293,.031,.706);
      for(let petal=-2;petal<=2;petal++){
        world._ball(p.stoneLight,dx+petal*.21,y+.296,z+.516,.084,.075,.033);
      }
      world._put(shapes.ring,p.stoneLight,dx,y+1.95,back+.425,.431,.463,.16);
      for(const side of [-1,1]) {
        const px=dx+side*.664;
        world._post(p.stoneLight,px,y+1.237,back+.410,.038,1.50);
        world._box(p.stone,px,y+.489,back+.419,.088,.074,.12);
      }
      sculpt(role,{x:dx,y:y+.535,z:z-.026,scale:i===1?.94:.91,stone:true});
    });
    for(const side of [-1,1]) {
      const dx=x+side*2.17;
      lamp(world,dx,y+2.61,back+1.12,y+site.height);
      world._put(shapes.jar,p.clay,dx,y+.468,z+.25,.152,.261,.152);
    }
    world._box(p.stone,x,y+.24,back+1.17,.77,.46,.44);
    world._box(p.stoneLight,x,y+.475,back+1.17,.80,.064,.47);
    world._put(shapes.bowl,p.bronze,x,y+.508,back+1.17,.147,.102,.147);
    world._rectCollider(x,back+1.17,.82,.51,false);
  }

  function build(world, sites) {
    const p = palette(world), shapes = shapeSet(world), sculpt = Figures.create(world);
    const furnish = { kitchen: mealRoom, spring: springCourt, huangdi: yellowEmperorRoom, sanhuang: threeSovereignsRoom };
    sites.forEach(site => {
      if (site.openAir) furnish[site.id](world, site, p, shapes);
      else world._withViewRoom(site,()=>{
        shell(world,site);
        furnish[site.id](world, site, p, shapes, sculpt);
      });
    });
  }

  const api = { build, interiorPoint, containsInterior };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.QingchengAnnexes = api;
})(typeof window === 'undefined' ? globalThis : window);
