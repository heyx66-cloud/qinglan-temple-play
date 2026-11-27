/* 灯予 · Third-person village. Three.js r108 / threejs-miniprogram 0.0.8.
 * No DOM, network access or wish text. The host owns its RAF.
 * setMove(x,y): x right, y down; y=-1 walks forward relative to the camera.
 * Static geometry is merged per material to keep a detailed village affordable.
 */
(function (root) {
  'use strict';
  var Dumpling = typeof module === 'object' && module.exports ? require('./dumpling.js') : root.Dumpling;

  var PI = Math.PI, TAU = PI * 2;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function angle(a) { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; }
  function hash(s) { s = String(s); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var n = seed >>> 0; return function () { n += 0x6D2B79F5; var t = n; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function safe(fn, value) { if (typeof fn === 'function') fn(value); }
  function finite(v, fallback) { return typeof v === 'number' && isFinite(v) ? v : fallback; }

  function LanternWorld(THREE, canvas, options) {
    options = options || {};
    this.T = THREE; this.canvas = canvas; this.options = options;
    this.width = options.width || 390; this.height = options.height || 844;
    this.dead = false; this.ready = false; this.time = 'night';
    this.elapsed = 0; this.lastTimestamp = null; this.lastStateTime = -1;
    this.move = { x: 0, y: 0 }; this.pointer = null; this.route = [];
    this.colliders = []; this.cameraObstacles = []; this.seats = []; this.pavilionSteps = []; this.batches = Object.create(null);
    this.geometries = []; this.materials = []; this.textures = []; this.dynamicLights = []; this.glowQueue = [];
    this.lanternMap = Object.create(null); this.lanternRows = [];
    this.realVisitors = Object.create(null); this.demoEnabled = true; this.demoActors = [];
    this.avatarStyle='traveler';this.avatarPreview=false;this.avatarCache=Object.create(null);
    this.playerAction = 'stand'; this.actionTime = 0; this.selectedSeat = null;
    this.targetYaw = 0.57; this.yaw = 0.57; this.pitch = 0.34; this.targetPitch = 0.34;
    this.distance = 13.5; this.targetDistance = 13.5;
    this.random = rng(362017);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#8bafba');
    this.scene.fog = new THREE.FogExp2('#9fb7b8', 0.012);
    this.camera = new THREE.PerspectiveCamera(48, this.width / this.height, 0.1, 230);
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(options.pixelRatio || 1, 2));
      this.renderer.setSize(this.width, this.height, false);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.gammaOutput = true; this.renderer.gammaFactor = 2.2;
      this.renderer.toneMapping = THREE.ReinhardToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.renderer.setClearColor('#8bafba', 1);
    } catch (error) {
      safe(options.onError, '3D 画面暂时无法启动，请使用支持 WebGL 的较新设备。');
      throw error;
    }
    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.intersection = new THREE.Vector3();
    this.cameraLook = new THREE.Vector3(0, 1.8, 8.5);
    this._palette(); this._lighting(); this._buildVillage(); this._flush(); this._makeStaticGlows();
    this.player = this._traveler(0, true);this.avatarCache.traveler=this.player;
    this.player.group.position.set(1.5, 0.43, 11);
    this.player.group.rotation.y = PI + 0.28;
    this.scene.add(this.player.group);
    this._makeDemoVisitors(); this._makeMarker(); this._makeSky();
    this.setTime('night'); this._camera(1); this.ready = true;
    this._notify(true);
  }

  LanternWorld.prototype._material = function (color, extra) {
    var p = { color: color, shininess: 15 };
    if (extra) for (var key in extra) p[key] = extra[key];
    var m = new this.T.MeshPhongMaterial(p);
    // Palette hex values are authored in sRGB; linearize before gamma output.
    // Otherwise bright outdoor lighting turns every earth/wood color into cream.
    m.color.convertSRGBToLinear();
    if (m.emissive) m.emissive.convertSRGBToLinear();
    this.materials.push(m); return m;
  };
  LanternWorld.prototype._palette = function () {
    var m=this.mat={},T=this.T,self=this;
    var colors={ground:'#bdc6bf',groundEdge:'#718f98',paperEdge:'#bba98c',wall:'#eee5d0',wallWarm:'#d7c7ae',snow:'#dbe4df',stone:'#a8bdc0',stoneLight:'#d5ddd0',stoneDark:'#607c87',wood:'#72503b',woodLight:'#a78a64',woodDark:'#3f3430',roof:'#26312f',roofAlt:'#35403b',roofEdge:'#53635a',metal:'#c5a36f',red:'#b95343',ribbon:'#da8a64',tree:'#877d72',skin:'#e9c6a0',hair:'#514b43',eye:'#3c3d39',pants:'#3c566b',shoe:'#55534b',hat:'#d8c6a1',grass:'#929c86'};
    Object.keys(colors).forEach(function(k){m[k]=self._material(colors[k],{shininess:0});});
    m.lanternRed=this._material('#d14b35',{emissive:'#ba3419',emissiveIntensity:.78,shininess:0});
    m.willow=this._material('#849877',{side:T.DoubleSide,shininess:0});m.willowDark=this._material('#4f6a56',{side:T.DoubleSide,shininess:0});
    m.avatarCloth=this._material('#f4ead4',{shininess:6});m.avatarSkin=this._material('#f2c9a7',{shininess:8});m.avatarHair=this._material('#342a25',{shininess:2});m.avatarBlush=this._material('#dc917f',{shininess:0});m.avatarEye=this._material('#3c2926',{shininess:22});m.avatarWhite=this._material('#fff3d7',{emissive:'#fff3d7',emissiveIntensity:.17});m.spiritPaper=this._material('#f6e7bc',{emissive:'#e5a849',emissiveIntensity:.40,shininess:0});m.spiritCore=this._material('#ffc96c',{emissive:'#ffb742',emissiveIntensity:1.0});
    m.paper=this._material('#f4dbac',{emissive:'#d68b32',emissiveIntensity:.42,shininess:0,side:T.DoubleSide});
    m.window=this._material('#f7d29a',{emissive:'#ffc270',emissiveIntensity:.8,shininess:0});
    m.windowSoft=this._material('#dab77e',{emissive:'#eca447',emissiveIntensity:.45,shininess:0});
    m.lightCore=this._material('#fff0bc',{emissive:'#ffd17e',emissiveIntensity:1,shininess:0});
    m.path=['#cbd3c8','#b6c9c5','#d6d9ca'].map(function(c){return self._material(c,{shininess:0});});
    m.mountain=['#284458','#355465','#496c78'].map(function(c){return self._material(c,{shininess:0});});
    m.coats=[m.red,this._material('#517d8a'),this._material('#b69b61'),this._material('#6b8d82')];
    m.scarves=[this._material('#efd39d'),this._material('#d88b61'),this._material('#bac9ba')];
    this.geo={box:new T.BoxGeometry(1,1,1),sphere:new T.SphereGeometry(1,10,6),fineCylinder:new T.CylinderGeometry(1,1,1,4,1,true),rock:new T.IcosahedronGeometry(1,0),cylinder:new T.CylinderGeometry(1,1,1,8),cone:new T.ConeGeometry(1,1,4)};
    this.geo.avatarRound=new T.SphereGeometry(1,20,12);
    this.geo.avatarTunic=new T.LatheGeometry([[0,0],[.22,0],[.265,.018],[.27,.07],[.242,.29],[.25,.45],[.205,.56],[.135,.61],[0,.61]].map(function(p){return new T.Vector2(p[0],p[1]);}),20);
    this.geo.avatarTrouser=new T.LatheGeometry([[0,-.5],[.86,-.5],[.98,-.43],[1,.30],[.92,.49],[0,.5]].map(function(p){return new T.Vector2(p[0],p[1]);}),12);
    var hair=new T.Geometry(),hairRings=12,hairSides=28;
    for(var hr=0;hr<=hairRings;hr++)for(var hs=0;hs<=hairSides;hs++){var az=hs/hairSides*TAU,front=Math.max(0,Math.cos(az)),limit=1.43-.45*Math.cos(az)+.10*Math.cos(3*az)*front,polar=hr/hairRings*limit;hair.vertices.push(new T.Vector3(Math.sin(az)*Math.sin(polar),Math.cos(polar),Math.cos(az)*Math.sin(polar)));}
    for(var hi=0;hi<hairRings;hi++)for(var hj=0;hj<hairSides;hj++){var ha=hi*(hairSides+1)+hj,hc=ha+hairSides+1;hair.faces.push(new T.Face3(ha,hc,ha+1),new T.Face3(ha+1,hc,hc+1));}hair.computeFaceNormals();hair.computeVertexNormals();this.geo.avatarHairCap=hair;
    function ribbon(points,width){var rg=new T.Geometry();for(var ri=0;ri<points.length;ri++){var prev=points[Math.max(0,ri-1)],next=points[Math.min(points.length-1,ri+1)],dx=next[0]-prev[0],dy=next[1]-prev[1],len=Math.hypot(dx,dy)||1;rg.vertices.push(new T.Vector3(points[ri][0]-dy/len*width/2,points[ri][1]+dx/len*width/2,points[ri][2]),new T.Vector3(points[ri][0]+dy/len*width/2,points[ri][1]-dx/len*width/2,points[ri][2]));if(ri){var ra=ri*2;rg.faces.push(new T.Face3(ra-2,ra-1,ra),new T.Face3(ra-1,ra+1,ra));}}rg.computeFaceNormals();return rg;}
    this.geo.avatarCollarLeft=ribbon([[-.12,1.23,.12],[-.10,1.15,.175],[-.02,1.035,.197]],.055);
    this.geo.avatarCollarRight=ribbon([[.12,1.23,.12],[.075,1.14,.182],[-.075,.98,.197]],.055);
    this.geo.avatarBagStrap=ribbon([[-.16,1.20,.145],[-.06,1.07,.196],[.09,.88,.205],[.255,.76,.145]],.038);
    this.geo.spiritRib=new T.TorusGeometry(1,.012,3,24);
this.geo.avatarSmile=new T.TorusGeometry(.055,.009,4,10,PI*.72);
    var face=new T.Shape(),w=.38,h=.42,r=.09;
    face.moveTo(-w/2+r,-h/2);face.lineTo(w/2-r,-h/2);face.quadraticCurveTo(w/2,-h/2,w/2,-h/2+r);face.lineTo(w/2,h/2-r);face.quadraticCurveTo(w/2,h/2,w/2-r,h/2);face.lineTo(-w/2+r,h/2);face.quadraticCurveTo(-w/2,h/2,-w/2,h/2-r);face.lineTo(-w/2,-h/2+r);face.quadraticCurveTo(-w/2,-h/2,-w/2+r,-h/2);
    this.geo.face=new T.ExtrudeGeometry(face,{depth:.25,steps:1,bevelEnabled:true,bevelThickness:.025,bevelSize:.025,bevelSegments:1,curveSegments:3});this.geo.face.translate(0,0,-.125);
    var star=new T.Shape();for(var i=0;i<10;i++){var ang=i/10*TAU+PI/2,rad=i%2?.42:1;if(!i)star.moveTo(Math.cos(ang)*rad,Math.sin(ang)*rad);else star.lineTo(Math.cos(ang)*rad,Math.sin(ang)*rad);}star.closePath();
    this.geo.star=new T.ExtrudeGeometry(star,{depth:.04,steps:1,bevelEnabled:false,curveSegments:1});
    var leaf=new T.Shape();leaf.moveTo(0,.5);leaf.quadraticCurveTo(.15,0,0,-.5);leaf.quadraticCurveTo(-.15,0,0,.5);this.geo.leaf=new T.ShapeGeometry(leaf,3);
    this.geo.lamp=new T.CylinderGeometry(.32,.24,.76,4,1,false);this.geo.lamp.rotateY(PI/4);
    var coat=new T.Geometry();coat.vertices=[new T.Vector3(-.25,.32,-.145),new T.Vector3(.25,.32,-.145),new T.Vector3(.25,.32,.145),new T.Vector3(-.25,.32,.145),new T.Vector3(-.29,-.32,-.17),new T.Vector3(.29,-.32,-.17),new T.Vector3(.29,-.32,.17),new T.Vector3(-.29,-.32,.17)];
    [[0,3,2],[0,2,1],[4,5,6],[4,6,7],[3,7,6],[3,6,2],[0,1,5],[0,5,4],[0,4,7],[0,7,3],[1,2,6],[1,6,5]].forEach(function(f){coat.faces.push(new T.Face3(f[0],f[1],f[2]));});coat.computeFaceNormals();this.geo.coat=coat;
    var cap=new T.Geometry();cap.vertices=[new T.Vector3(-.23,0,-.16),new T.Vector3(.23,0,-.16),new T.Vector3(.23,0,.16),new T.Vector3(-.23,0,.16),new T.Vector3(-.12,.13,-.11),new T.Vector3(.12,.13,-.11),new T.Vector3(.12,.13,.11),new T.Vector3(-.12,.13,.11)];
    [[0,3,2],[0,2,1],[4,5,6],[4,6,7],[3,7,6],[3,6,2],[0,1,5],[0,5,4],[0,4,7],[0,7,3],[1,2,6],[1,6,5]].forEach(function(f){cap.faces.push(new T.Face3(f[0],f[2],f[1]));});cap.computeFaceNormals();this.geo.cap=cap;
    var lapel=new T.Geometry();lapel.vertices=[new T.Vector3(-.15,.08,0),new T.Vector3(.07,-.18,0),new T.Vector3(.14,.11,0)];lapel.faces=[new T.Face3(0,1,2),new T.Face3(2,1,0)];lapel.computeFaceNormals();this.geo.lapel=lapel;
    for(var key in this.geo)this.geometries.push(this.geo[key]);
  };
  LanternWorld.prototype._lighting=function(){
    var T=this.T;this.hemi=new T.HemisphereLight('#d5e6f0','#667b86',.9);this.scene.add(this.hemi);
    this.sun=new T.DirectionalLight('#c6deed',.75);this.sun.position.set(-20,35,14);this.sun.castShadow=true;
    this.sun.shadow.mapSize.width=1024;this.sun.shadow.mapSize.height=1024;this.sun.shadow.camera.left=-35;this.sun.shadow.camera.right=35;this.sun.shadow.camera.top=32;this.sun.shadow.camera.bottom=-32;this.sun.shadow.camera.near=1;this.sun.shadow.camera.far=100;this.sun.shadow.bias=-.0007;this.scene.add(this.sun);
    this.fill=new T.DirectionalLight('#ffd7a2',.28);this.fill.position.set(24,12,20);this.scene.add(this.fill);
    [[-12,2.6,-5.8],[16,2.6,14],[9,2.2,3],[-5,2,5.5]].forEach(function(p){var l=new T.PointLight('#ffc47c',1.4,12,2);l.position.set(p[0],p[1],p[2]);this.scene.add(l);this.dynamicLights.push(l);},this);
  };

  // Static builders merge into a handful of draw calls, including all leaves/tiles.
  LanternWorld.prototype._put = function (geometry, material, x, y, z, sx, sy, sz, rx, ry, rz) {
    var T = this.T, mesh = new T.Mesh(geometry, material);
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.scale.set(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz);
    mesh.rotation.set(rx || 0, ry || 0, rz || 0); mesh.updateMatrix();
    var key = String(material.id);
    if (!this.batches[key]) this.batches[key] = { geo: new T.Geometry(), material: material };
    this.batches[key].geo.merge(geometry, mesh.matrix);
  };
  LanternWorld.prototype._box = function (mat, x, y, z, w, h, d, ry) { this._put(this.geo.box, mat, x, y, z, w, h, d, 0, ry || 0, 0); };
  LanternWorld.prototype._ball = function (mat, x, y, z, sx, sy, sz) { this._put(this.geo.sphere, mat, x, y, z, sx, sy, sz); };
  LanternWorld.prototype._post = function (mat, x, y, z, r, height) { this._put(this.geo.cylinder, mat, x, y, z, r, height, r); };
  LanternWorld.prototype._beam = function (mat, from, to, radius) {
    var T = this.T, a = new T.Vector3(from[0], from[1], from[2]), b = new T.Vector3(to[0], to[1], to[2]);
    var delta = b.clone().sub(a), geometry = radius <= 0.04 ? this.geo.fineCylinder : this.geo.cylinder, mesh = new T.Mesh(geometry, mat);
    mesh.position.copy(a.add(b).multiplyScalar(0.5));
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.clone().normalize());
    mesh.scale.set(radius, delta.length(), radius); mesh.updateMatrix();
    var key = String(mat.id);
    if (!this.batches[key]) this.batches[key] = { geo: new T.Geometry(), material: mat };
    this.batches[key].geo.merge(geometry, mesh.matrix);
  };
  LanternWorld.prototype._flush = function () {
    for (var k in this.batches) {
      var batch = this.batches[k];
      // Mapped bark has a UV for every face. Unmapped batches can mix UV-less
      // roofs with stock primitives, which leaves gaps in Geometry.merge's arrays.
      if (!batch.material.map) batch.geo.faceVertexUvs = [[], []];
      var buffer = new this.T.BufferGeometry().fromGeometry(batch.geo);
      this.geometries.push(buffer); batch.geo.dispose();
      var mesh = new this.T.Mesh(buffer, batch.material);
      if (batch.material === this.reflectionMaterial || batch.material === this.rippleMaterial) mesh.renderOrder = 2;
      mesh.castShadow = batch.material !== this.mat.ground && this.mat.mountain.indexOf(batch.material) === -1;
      mesh.receiveShadow = true; mesh.name = 'village-' + k; this.scene.add(mesh);
    }
    this.batches = Object.create(null);
  };
  LanternWorld.prototype._circleCollider = function (x, z, radius) { this.colliders.push({ type: 'circle', x: x, z: z, r: radius, tall: true }); };
  LanternWorld.prototype._rectCollider = function (x,z,w,d,tall,yaw) {
    var collider={ type:'rect',x:x,z:z,w:w/2,d:d/2,tall:!!tall };
    if(yaw) {collider.cos=Math.cos(yaw);collider.sin=Math.sin(yaw);}
    this.colliders.push(collider);
  };
  LanternWorld.prototype._cameraBox = function (x, y, z, w, h, d) {
    var T = this.T;
    this.cameraObstacles.push(new T.Box3(new T.Vector3(x - w / 2, y - h / 2, z - d / 2), new T.Vector3(x + w / 2, y + h / 2, z + d / 2)));
  };

  LanternWorld.prototype._buildVillage=function(){
    var m=this.mat,r=this.random;
    // Layered cut-card banks visibly expose their thickness at the waterfront.
    [[18,24],[-19,26]].forEach(function(bank){this._box(m.groundEdge,0,-.22,bank[0],76,.95,bank[1]);this._box(m.wallWarm,0,.19,bank[0],76,.11,bank[1]+.15);this._box(m.ground,0,.31,bank[0],76,.16,bank[1]+.35);},this);
    this._box(m.paperEdge,0,.40,6.15,76,.08,.15);this._box(m.paperEdge,0,.40,-6.15,76,.08,.15);
    this._water();this._paperMountains();
    for(var i=-30;i<=30;i++){this._box(m.path[(i+30)%3],i*1.04,.435,8.1+Math.sin(i*.1)*.55,1.01,.07,2.45);this._box(m.path[(i+31)%3],i*1.04,.435,-7-Math.sin(i*.09)*.3,1.01,.07,1.55);}
    for(var row=0;row<10;row++)this._box(m.path[row%3],2+Math.sin(row*.3)*.6,.44,10+row*1.35,2.7,.07,1.28);
    this._paperHouse(-12,-10.1,7.4,6,4.25,0,'lantern');this._paperHouse(-21,-10.6,6.3,6,3.6,0,'home');this._paperHouse(-2.5,-12,5.7,6.2,4.7,0,'home');this._paperHouse(6,-10.5,7,6.3,4.5,0,'home');this._paperHouse(15,-11.2,7.3,6.2,3.7,0,'home');this._paperHouse(24,-13,6.4,6.4,5.1,0,'home');this._paperHouse(16,10.5,7,6,3.75,0,'tea');this._paperHouse(-17,15.5,6,5.5,3.6,PI,'home');this._paperHouse(-26,18,6.2,5.5,4.25,PI,'home');
    this._paperBridge(-5,3.4);this._paperBridge(23,2.7);this._dock(9,3.1);this._entry(3,21);
    this._bench(2,7.2,PI);this._bench(-12,-6.45,0);this._bench(16,15.7,PI);this._bench(10.6,2.2,-PI/2);
    [[-9,10.5,1.05],[7.8,12.9,.9],[-23,-6.7,1],[11,-7,1],[22,17.5,1.1],[-20,22,.8]].forEach(function(p){this._winterTree(p[0],p[1],p[2]);},this);
    for(var lamp=-25;lamp<29;lamp+=6){
      this._streetLamp(lamp,6.7);
      // Keep the north-bank alley at x=-17 clear beside the wish shop.
      var northLampX=lamp+2;
      this._streetLamp(northLampX===-17?-18:northLampX,-6.65);
    }
    this._beam(m.woodDark,[-16,4.3,-6.7],[-8,4.1,-6.7],.018);
    for(var ribbon=0;ribbon<5;ribbon++){var sx=-15+ribbon*1.45,sy=3.65-Math.sin(ribbon/4*PI)*.25;this._beam(m.woodDark,[sx,4.2,-6.7],[sx,sy+.3,-6.7],.012);this._staticLantern(sx,sy,-6.7,.48);}
    for(var j=0;j<100;j++){var x=(r()-.5)*60,z=(r()>.5?1:-1)*(7+r()*18);if(this._inBuilding(x,z)||Math.abs(x-2)<2||Math.abs(z)<9)continue;for(var blade=0;blade<3;blade++)this._beam(m.grass,[x+blade*.055,.4,z],[x+blade*.055+(r()-.5)*.17,.65+r()*.18,z+.05],.014);}
    this._foldedBoat(-16,1.1);this._foldedBoat(17,-2);
  };
  LanternWorld.prototype._paperMountains=function(){
    var T=this.T,m=this.mat;
    for(var layer=0;layer<3;layer++){var shape=new T.Shape();shape.moveTo(-80,-4);for(var i=0;i<=24;i++)shape.lineTo(-80+i*6.7,7+Math.sin(i*1.31+layer)*3+Math.sin(i*.5+layer)*5+layer*2);shape.lineTo(81,-4);shape.closePath();var g=new T.ExtrudeGeometry(shape,{depth:.45,steps:1,bevelEnabled:false});this.geometries.push(g);this._put(g,m.mountain[2-layer],0,0,-32-layer*13,1,1,1);}
  };
  LanternWorld.prototype._water=function(){
    var T=this.T;this.waterMaterial=this._material('#426d80',{specular:'#aac8c8',shininess:55,transparent:false,opacity:1});this.waterGeometry=new T.PlaneGeometry(90,12,45,10);this.waterGeometry.rotateX(-PI/2);this.geometries.push(this.waterGeometry);this.water=new T.Mesh(this.waterGeometry,this.waterMaterial);this.water.position.set(0,.07,0);this.water.receiveShadow=true;this.scene.add(this.water);
    this.reflectionMaterial=new T.MeshBasicMaterial({color:'#f8c987',transparent:true,opacity:.33,depthWrite:false});this.materials.push(this.reflectionMaterial);this.rippleMaterial=new T.MeshBasicMaterial({color:'#b5d0ce',transparent:true,opacity:.13,depthWrite:false});this.materials.push(this.rippleMaterial);
    var r=rng(441);[-21,-15,-12,-9,-2.5,4,7,14,18,24].forEach(function(x){for(var i=0;i<12;i++)this._box(this.reflectionMaterial,x+(r()-.5)*.4,.104,-5.35+i*.57,(.18+r()*.65)*(1+i*.05),.009,.025+r()*.035);},this);for(var j=0;j<70;j++)this._box(this.rippleMaterial,(r()-.5)*72,.108,(r()-.5)*11,.4+r()*1.5,.007,.017);
  };
  LanternWorld.prototype._gable=function(x,y,z,w,rise,depth,material){var T=this.T,shape=new T.Shape();shape.moveTo(-w/2,0);shape.lineTo(0,rise);shape.lineTo(w/2,0);shape.closePath();var g=new T.ExtrudeGeometry(shape,{depth:depth,steps:1,bevelEnabled:false});this.geometries.push(g);this._put(g,material,x,y,z,1,1,1);};
  LanternWorld.prototype._foldRoof=function(x,y,z,w,d,rise){
    var m=this.mat,half=d/2,segments=7;
    // Ridge runs horizontally along the river. Shallow curved eaves carry tile rows.
    function level(t){return rise*(1-t)+.15*Math.pow(t,5);}
    for(var side=-1;side<=1;side+=2){
      for(var j=0;j<segments;j++){var a=j/segments,b=(j+1)/segments,za=side*half*a,zb=side*half*b,ya=level(a),yb=level(b),length=Math.hypot(zb-za,yb-ya),rx=Math.atan2(-(yb-ya),zb-za);this._put(this.geo.box,j%2?m.roof:m.roofAlt,x,y+(ya+yb)/2,z+(za+zb)/2,w,.105,length,rx,0,0);}
      for(var tile=-w/2+.13;tile<w/2;tile+=.25){for(var n=0;n<segments;n++){var t0=n/segments,t1=(n+1)/segments;this._beam(m.roofEdge,[x+tile,y+level(t0)+.045,z+side*half*t0],[x+tile,y+level(t1)+.045,z+side*half*t1],.025);}}
      this._box(m.roofEdge,x,y+.13,z+side*half,w+.10,.16,.12);
    }
    this._box(m.roofEdge,x,y+rise+.075,z,w+.12,.15,.16);
    for(var end=-1;end<=1;end+=2){this._beam(m.roofEdge,[x+end*w/2,y+rise+.08,z],[x+end*(w/2+.07),y+rise+.25,z],.07);}
  };
  LanternWorld.prototype._paperHouse=function(x,z,w,d,height,yaw,kind){
    var m=this.mat,base=.43,facing=yaw===PI?-1:1,front=z+facing*d/2;
    this._box(m.paperEdge,x,.46,z,w+.38,.13,d+.38);this._box(m.wallWarm,x,.56,z,w+.24,.10,d+.24);this._box(m.wall,x,base+height/2,z,w,height,d);this._box(m.wallWarm,x-w/2+.03,base+height/2,z,.075,height,d+.025);this._box(m.paperEdge,x+w/2-.02,base+height/2,z,.045,height,d+.04);
    for(var e=-1;e<=1;e+=2)this._box(m.wallWarm,x+e*(w/2-.14),base+height/2,front+facing*.035,.035,height,.06);
    this._box(m.wallWarm,x,.68,front+facing*.05,w,.11,.07);this._foldRoof(x,base+height,z,w+.75,d+.8,1.65);
    // Stepped white fire walls are perpendicular to the street-facing eaves.
    for(var end=-1;end<=1;end+=2){for(var step=0;step<5;step++){var zz=z+(step-2)*d/5,rise=2.05-Math.abs(step-2)*.61;this._box(m.wall,x+end*(w/2-.05),base+height+rise/2,zz,.20,rise,d/5+.04);this._box(m.roofEdge,x+end*(w/2-.05),base+height+rise+.025,zz,.30,.10,d/5+.13);}}
    this._rectCollider(x,z,w+.05,d+.05,true);this._cameraBox(x,base+height*.55,z,w+.35,height*1.1,d+.35);
    // Include the eave's thickness below its plane and the projecting ridge ends.
    this._cameraBox(x,base+height+1.07,z,w+1.05,2.4,d+1.05);
    var doorX=x+(kind==='lantern'?-1.3:0),doorY=base+1.15;
    this._box(m.woodDark,doorX,doorY,front+facing*.035,1.05,2.2,.06);this._box(m.windowSoft,doorX,doorY+.13,front+facing*.075,.82,1.80,.035);this._box(m.wood,doorX,doorY,front+facing*.105,.05,2.15,.04);this._box(m.wood,doorX,doorY-.35,front+facing*.105,1,.06,.04);
    [-1,1].forEach(function(side){var wx=x+side*w*.30,wy=base+height*.58;this._box(m.woodDark,wx,wy,front+facing*.055,1.28,1.38,.10);this._box(m.window,wx,wy,front+facing*.115,1.10,1.20,.05);this._box(m.wallWarm,wx,wy,front+facing*.16,.055,1.32,.035);this._box(m.wallWarm,wx,wy,front+facing*.16,1.22,.055,.035);this._box(m.paperEdge,wx,wy-.72,front+facing*.18,1.42,.10,.22);for(var lattice=-2;lattice<=2;lattice++){this._box(m.wood,wx+lattice*.19,wy,front+facing*.17,.035,1.18,.045);}for(var cross=-1;cross<=1;cross++)this._box(m.wood,wx,wy+cross*.32,front+facing*.175,1.10,.035,.045);},this);
    for(var sy=-1;sy<=1;sy+=2){this._box(m.woodDark,x+sy*(w/2+.03),base+height*.56,z,.08,1.5,1.35);this._box(m.windowSoft,x+sy*(w/2+.08),base+height*.56,z,.035,1.30,1.15);this._box(m.wallWarm,x+sy*(w/2+.10),base+height*.56,z,.025,1.35,.05);this._box(m.wallWarm,x+sy*(w/2+.10),base+height*.56,z,.025,.05,1.20);}
    this._staticLantern(x-w*.43,base+2.4,front+facing*.48,.66);this._box(m.wood,x-w*.43,base+2.93,front+facing*.28,.07,.07,.65);this._box(m.wallWarm,x,base+height-.42,front+facing*.06,1.8,.55,.11);this._box(m.paperEdge,x,base+height-.42,front+facing*.13,1.58,.37,.04);this._box(m.woodDark,x,base+height-.42,front+facing*.17,1.48,.30,.045);
    if(kind==='lantern'){this._box(m.woodLight,x+1.25,.85,front+.58,2.7,.68,.8);this._box(m.wall,x+1.25,1.22,front+.58,2.9,.06,.9);for(var l=0;l<3;l++)this._staticLantern(x+.4+l*.8,1.70,front+.6,.62+l*.03);this._rectCollider(x+1.25,front+.58,2.9,.9);this._box(m.woodDark,x,base+2.85,front+.50,w-.3,.11,1);for(var f=-1;f<=1;f++)this._box(m.roof,x,base+2.92+f*.025,front+.5+f*.30,w-.2,.09,.32);this._box(m.woodDark,x,base+2.38,front+.13,2.35,.64,.12);this._box(m.metal,x,base+2.38,front+.205,2.15,.47,.035);this._box(m.woodDark,x,base+2.38,front+.23,1.99,.33,.025);}
    if(kind==='tea'){this._box(m.woodLight,x-1.9,.85,front+.80,1.6,.10,.85);this._post(m.wood,x-1.9,.64,front+.80,.08,.45);this._post(m.wall,x-2.15,1.03,front+.75,.09,.19);this._post(m.wall,x-1.65,1.03,front+.75,.09,.19);this._box(m.red,x+1.9,base+2.55,front+.22,.80,1,.04);}
  };
  LanternWorld.prototype._paperBridge=function(x,width){
    var T=this.T,m=this.mat;
    // Two stone spandrels leave a genuine open arch below the walking deck.
    var outline=new T.Shape();for(var a=0;a<=32;a++){var z=-6.5+a*13/32,y=this._bridgeHeight(z)-.13;if(a===0)outline.moveTo(z,y);else outline.lineTo(z,y);}for(var b=32;b>=0;b--){var zz=-6.5+b*13/32,under=-.18+1.22*Math.pow(Math.max(0,Math.sin((zz+6.5)/13*PI)),.72);outline.lineTo(zz,under);}outline.closePath();
    var arch=new T.ExtrudeGeometry(outline,{depth:.24,steps:1,bevelEnabled:false});this.geometries.push(arch);
    for(var side=-1;side<=1;side+=2)this._put(arch,m.stone,x+side*(width/2-.10),0,0,1,1,1,0,PI/2,0);
    for(var i=0;i<25;i++){var pz=-6.4+i*.535,py=this._bridgeHeight(pz);this._box(i%2?m.stoneLight:m.stone,x,py-.09,pz,width,.18,.55);for(var sign=-1;sign<=1;sign+=2){var px=x+sign*(width/2-.04);this._box(m.stone,px,py+.23,pz,.18,.46,.55);this._box(m.stoneLight,px,py+.48,pz,.25,.09,.57);if(i%4===0){this._box(m.stoneLight,px,py+.30,pz,.28,.65,.25);this._ball(m.stoneLight,px,py+.67,pz,.16,.12,.16);}}}
    for(var end=-1;end<=1;end+=2)this._staticLantern(x-width/2-.35,1.65,end*5.6,.60);
    // Stone posts and their caps extend inward from the old open bridge edge.
    // Cover the whole railing, including the bank-side ends outside _inPond.
    for(var railSide=-1;railSide<=1;railSide+=2)this._rectCollider(x+railSide*(width/2-.04),.02,.32,13.5);
  };
  LanternWorld.prototype._dock=function(x,z){var m=this.mat;this._box(m.woodDark,x,.22,z,6.4,.40,4.9);this._box(m.paperEdge,x,.44,z,6.65,.10,5.1);for(var i=0;i<13;i++)this._box(i%2?m.woodLight:m.wallWarm,x-3+i*.5,.525,z,.47,.08,5);this._box(m.woodLight,x,.50,6,2.2,.16,1.2);for(var side=-1;side<=1;side+=2)for(var end=-1;end<=1;end+=2){this._box(m.wood,x+side*3.1,.70,z+end*2.35,.16,1.35,.16);this._staticLantern(x+side*3.1,1.62,z+end*2.35,.64);this._box(m.red,x+side*3.1,1,z+end*2.35,.24,.13,.20);}this._box(m.paperEdge,x,1,z-2.42,5.8,.09,.12);this._rectCollider(x,z-2.45,6.2,.12);this._box(m.paperEdge,x+3.2,1,z,.10,.09,4.7);this._box(m.paperEdge,x-3.2,1,z,.10,.09,4.7);};
  LanternWorld.prototype._entry=function(x,z){var m=this.mat;this._box(m.woodDark,x-2.4,1.55,z,.11,2.2,.14);this._box(m.woodLight,x-1.9,2.52,z,.95,.10,.12);this._box(m.wall,x-1.85,2.10,z,.80,.65,.055);this._box(m.woodDark,x-1.85,2.10,z+.04,.62,.47,.03);this._staticLantern(x+2.3,1.6,z,.55);this._post(m.wood,x+2.3,1,z,.05,1.3);for(var i=0;i<3;i++)this._box(m.path[i],x,.44,z+i*1.15,4.2,.07,1.07);};
  LanternWorld.prototype._streetLamp=function(x,z){if(Math.abs(z)<7){if(Math.abs(x+5)<1.7)x=-2.65;else if(Math.abs(x-23)<1.35)x=25;}var m=this.mat;this._box(m.paperEdge,x,.53,z,.42,.24,.42);this._box(m.woodDark,x,1.5,z,.085,1.9,.085);this._box(m.wood,x+.22,2.42,z,.54,.065,.085);this._staticLantern(x+.4,2.02,z,.52);this._circleCollider(x,z,.13);};
  LanternWorld.prototype._staticLantern=function(x,y,z,size){
    this.glowQueue.push({x:x,y:y,z:z,size:size});var m=this.mat;
    this._ball(m.lanternRed,x,y,z,.38*size,.36*size,.38*size);
    this._post(m.metal,x,y+.32*size,z,.23*size,.055*size);this._post(m.metal,x,y-.32*size,z,.23*size,.055*size);
    for(var rib=0;rib<8;rib++){var a=rib/8*TAU;for(var band=0;band<4;band++){var t0=-1.15+band*.575,t1=t0+.575;this._beam(m.metal,[x+Math.cos(a)*Math.cos(t0)*.382*size,y+Math.sin(t0)*.36*size,z+Math.sin(a)*Math.cos(t0)*.382*size],[x+Math.cos(a)*Math.cos(t1)*.382*size,y+Math.sin(t1)*.36*size,z+Math.sin(a)*Math.cos(t1)*.382*size],.008*size);}}
    this._beam(m.metal,[x,y+.34*size,z],[x,y+.51*size,z],.012*size);
    this._post(m.metal,x,y-.41*size,z,.06*size,.10*size);
    for(var tassel=-2;tassel<=2;tassel++)this._beam(m.red,[x+tassel*.025*size,y-.46*size,z],[x+tassel*.03*size,y-.73*size,z+.015*size],.015*size);
  };
  LanternWorld.prototype._bench=function(x,z,yaw){var m=this.mat,c=Math.cos(yaw),sn=Math.sin(yaw),base=this._heightAt(x,z);this._box(m.woodLight,x,base+.43,z,1.75,.12,.57,yaw);[-.6,.6].forEach(function(o){this._box(m.paperEdge,x+o*c,base+.20,z-o*sn,.10,.42,.43,yaw);},this);this.seats.push({x:x,z:z,y:base+.50,yaw:yaw,type:'bench'});};
  LanternWorld.prototype._winterTree=function(x,z,scale){
    var m=this.mat,top=4.4*scale;this._beam(m.tree,[x,.4,z],[x+.22,top,z],.12*scale);
    for(var b=0;b<9;b++){var a=b*2.399,spread=(1.4+(b%3)*.30)*scale,bx=x+Math.sin(a)*spread,bz=z+Math.cos(a)*spread,by=top+(.3+(b%3)*.22)*scale;this._beam(m.tree,[x+.1,top-.65,z],[bx,by,bz],.028*scale);
      for(var strand=0;strand<2;strand++){var hx=bx+Math.sin(a+strand)*.36*scale,hz=bz+Math.cos(a+strand)*.36*scale;
        // Leaves imply the hanging branch; only three subtle woody segments remain.
        for(var branch=0;branch<3;branch++)this._beam(m.willowDark,[hx,by-branch*.62*scale,hz],[hx+.04*scale,by-(branch+1)*.62*scale,hz+.03*scale],.004*scale);
        for(var k=0;k<6;k++){var py=by-k*.34*scale,px=hx+Math.sin(k*.3+a)*.13*scale,pz=hz+Math.cos(k*.25+a)*.12*scale,leaf=k%2?m.willow:m.willowDark;this._put(this.geo.leaf,leaf,px+.11*scale,py,pz,.46*scale,.53*scale,1,.2,a+k*.32,.35);this._put(this.geo.leaf,leaf,px-.11*scale,py+.06,pz,.42*scale,.48*scale,1,-.2,a-k*.32,-.38);}
      }
    }
    this._circleCollider(x,z,.21*scale);
  };
  LanternWorld.prototype._foldedBoat=function(x,z){var T=this.T,m=this.mat,g=new T.Geometry();g.vertices=[new T.Vector3(-.9,0,0),new T.Vector3(.9,0,0),new T.Vector3(0,.36,-.36),new T.Vector3(0,.36,.36),new T.Vector3(0,-.12,0)];g.faces=[new T.Face3(0,1,2),new T.Face3(1,0,3),new T.Face3(0,4,2),new T.Face3(2,4,1),new T.Face3(1,4,3),new T.Face3(3,4,0)];g.computeFaceNormals();this.geometries.push(g);this._put(g,m.wall,x,.24,z,1,1,1,0,.35,0);this._staticLantern(x,.72,z,.45);};

  LanternWorld.prototype._glow=function(parent,x,y,z,size){
    var T=this.T;
    if(!this.glowMaterial){
      var data=new Uint8Array(32*32*4);for(var iy=0;iy<32;iy++)for(var ix=0;ix<32;ix++){var dx=(ix-15.5)/15.5,dy=(iy-15.5)/15.5,rad=Math.sqrt(dx*dx+dy*dy),off=(iy*32+ix)*4;data[off]=255;data[off+1]=255;data[off+2]=255;data[off+3]=Math.round(Math.pow(Math.max(0,1-rad),2.4)*255);}
      this.glowTexture=new T.DataTexture(data,32,32,T.RGBAFormat);this.glowTexture.needsUpdate=true;this.glowTexture.minFilter=T.LinearFilter;this.glowTexture.magFilter=T.LinearFilter;this.textures.push(this.glowTexture);
      this.glowMaterial=new T.SpriteMaterial({map:this.glowTexture,color:'#ffc178',transparent:true,opacity:.23,depthWrite:false,blending:T.AdditiveBlending});this.materials.push(this.glowMaterial);
    }
    var sprite=new T.Sprite(this.glowMaterial);sprite.position.set(x,y,z);sprite.scale.set(size,size,1);parent.add(sprite);return sprite;
  };
  LanternWorld.prototype._makeStaticGlows=function(){
    var queue=this.glowQueue.slice().sort(function(a,b){return Math.hypot(a.x-1.5,a.z-3)-Math.hypot(b.x-1.5,b.z-3);});
    for(var i=0;i<Math.min(20,queue.length);i++){var q=queue[i];this._glow(this.scene,q.x,q.y,q.z,q.size*2.5);}
    this.glowQueue=[];
  };

  LanternWorld.prototype._mesh = function (geometry, material, parent, x, y, z, sx, sy, sz) {
    var mesh = new this.T.Mesh(geometry, material);
    mesh.position.set(x || 0, y || 0, z || 0); mesh.scale.set(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz);
    mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  };
  LanternWorld.prototype._traveler=function(index,player){
    if(player) return Dumpling.createDumpling(this,'girl');
    var T=this.T,m=this.mat,g=this.geo,group=new T.Group(),body=new T.Group(),head=new T.Group();group.add(body);head.position.y=1.43;body.add(head);
    var coat=player?m.avatarCloth:m.coats[index%4],arms=[],legs=[],eyes=[],hands=[],self=this;
    function round(mat,parent,x,y,z,sx,sy,sz){return self._mesh(player?g.avatarRound:g.sphere,mat,parent,x,y,z,sx,sy,sz);}
    var solidBody=this._mesh(g.avatarTunic,coat,body,0,.64,0,1,1,.72);
    // Overlapping soft cloth collar, a vermilion waist cord and a small cross-body bag.
    this._mesh(g.avatarCollarLeft,m.avatarCloth,body,0,0,0);this._mesh(g.avatarCollarRight,m.wallWarm,body,0,0,.006);
    round(m.red,body,0,.75,.01,.267,.026,.191);round(m.red,body,.16,.71,.20,.048,.045,.025);
    var cord=round(m.red,body,.18,.64,.20,.019,.12,.018);cord.rotation.z=.16;
    this._mesh(g.avatarBagStrap,m.woodLight,body,0,0,.010);
    round(m.wallWarm,body,.28,.76,.06,.15,.18,.09);round(m.woodLight,body,.28,.83,.13,.14,.06,.025);
    round(m.avatarSkin,head,0,0,0,.31,.31,.265);
    for(var ear=-1;ear<=1;ear+=2)round(m.avatarSkin,head,ear*.30,-.015,0,.043,.065,.040);
    this._mesh(g.avatarHairCap,m.avatarHair,head,0,.012,-.008,.322,.315,.278);
    round(m.avatarHair,head,0,.305,-.13,.09,.075,.085);round(m.red,head,0,.29,-.125,.091,.014,.082);
    for(var side=-1;side<=1;side+=2){
      var eye=new T.Group();eye.position.set(side*.105,.018,.25);head.add(eye);eyes.push(eye);
      round(m.avatarEye,eye,0,0,0,.040,.061,.019);round(m.avatarWhite,eye,-.010,.022,.016,.013,.016,.008);
      var brow=round(m.avatarHair,head,side*.108,.125,.249,.059,.012,.011);brow.rotation.z=-side*.10;
      round(m.avatarBlush,head,side*.185,-.075,.215,.052,.023,.012);
      var arm=new T.Group();arm.position.set(side*.28,1.12,0);body.add(arm);round(coat,arm,side*.035,-.15,0,.11,.22,.12);hands.push(round(m.avatarSkin,arm,side*.045,-.34,.016,.075,.085,.075));arms.push(arm);
      var leg=new T.Group();leg.position.set(side*.132,.61,0);group.add(leg);self._mesh(g.avatarTrouser,m.pants,leg,0,-.20,0,.105,.39,.11);round(m.woodDark,leg,0,-.46,.075,.125,.072,.18);legs.push(leg);
    }
    var mouth=this._mesh(g.avatarSmile,m.avatarEye,head,0,-.105,.259,1,1,1);mouth.rotation.z=PI*1.14;
    round(m.avatarSkin,head,0,-.045,.267,.027,.022,.027);
    group.scale.setScalar(player?1.02:.95+(index%3)*.025);
    return{group:group,body:body,head:head,arms:arms,legs:legs,eyes:eyes,hands:hands,solidBody:solidBody,labelHeight:1.98,holdLift:.35,holdReach:.06,lanternScale:1.1,style:'traveler',phase:index*1.7,state:'stand',gait:0,target:null,scale:group.scale.x,isPlayer:!!player};
  };
  LanternWorld.prototype._spirit=function(){
    var T=this.T,m=this.mat,g=this.geo,group=new T.Group(),body=new T.Group(),head=new T.Group(),self=this,arms=[],legs=[],eyes=[],hands=[];group.add(body);body.add(head);head.position.y=.80;
    function round(mat,parent,x,y,z,sx,sy,sz){return self._mesh(g.avatarRound,mat,parent,x,y,z,sx,sy,sz);}
    // Solid paper body stays inside the shared .28 walking radius, including scale.
    var solidBody=round(m.spiritPaper,head,0,0,0,.265,.34,.245);
    round(m.metal,head,0,.30,0,.165,.023,.15);round(m.red,head,0,.322,0,.125,.014,.12);
    round(m.metal,head,0,-.30,0,.165,.023,.15);
    round(m.spiritCore,head,0,-.16,.226,.082,.060,.016);
    for(var fold=-2;fold<=2;fold++){var rib=self._mesh(g.spiritRib,m.wallWarm,head,0,0,0,.266,.34,.245);rib.rotation.y=fold*.55;}
    for(var side=-1;side<=1;side+=2){
      var eye=new T.Group();eye.position.set(side*.092,.055,.233);head.add(eye);eyes.push(eye);round(m.avatarEye,eye,0,0,0,.029,.040,.014);round(m.avatarWhite,eye,-.007,.014,.012,.009,.011,.006);
      var brow=round(m.avatarEye,head,side*.092,.134,.218,.041,.008,.009);brow.rotation.z=side*.11;
      round(m.avatarBlush,head,side*.157,-.032,.199,.041,.019,.009);
      var arm=new T.Group();arm.position.set(side*.245,.84,0);body.add(arm);round(m.spiritPaper,arm,side*.03,-.07,0,.055,.095,.056);hands.push(round(m.spiritPaper,arm,side*.037,-.15,.01,.051,.049,.051));arms.push(arm);
      var leg=new T.Group();leg.position.set(side*.11,.43,0);group.add(leg);round(m.spiritPaper,leg,0,-.15,0,.050,.16,.055);round(m.red,leg,0,-.33,.04,.075,.05,.11);legs.push(leg);
    }
    var mouth=this._mesh(g.avatarSmile,m.avatarEye,head,0,-.047,.247,.78,.75,1);mouth.rotation.z=PI*1.14;
    round(m.red,head,0,.39,0,.033,.05,.025);var knot=round(m.red,head,.055,.40,0,.068,.035,.025);knot.rotation.z=.30;
    for(var tassel=-1;tassel<=1;tassel++)round(m.red,head,tassel*.023,-.40,.05,.012,.08,.012);
    group.scale.setScalar(1.02);
    return{group:group,body:body,head:head,arms:arms,legs:legs,eyes:eyes,hands:hands,solidBody:solidBody,labelHeight:1.44,holdLift:.25,holdReach:.04,lanternScale:.8,style:'spirit',phase:0,state:'stand',gait:0,target:null,scale:1.02,isPlayer:true};
  };
  LanternWorld.prototype.setAvatarStyle=function(style){
    if(this.dead||!this.ready||(style!=='traveler'&&style!=='boy'&&style!=='spirit'))return false;
    if(style===this.avatarStyle)return true;
    var old=this.player,next=this.avatarCache[style];if(!next){next=style==='spirit'?this._spirit():Dumpling.createDumpling(this,style==='boy'?'boy':'girl');this.avatarCache[style]=next;}
    next.group.position.copy(old.group.position);next.group.rotation.copy(old.group.rotation);next.body.position.copy(old.body.position);next.gait=old.gait;
    for(var i=0;i<2;i++){next.arms[i].rotation.copy(old.arms[i].rotation);next.legs[i].rotation.copy(old.legs[i].rotation);}
    this.scene.remove(old.group);this.scene.add(next.group);this.player=next;this.avatarStyle=style;this._notify(true);return true;
  };
  LanternWorld.prototype.setAvatarPreview=function(enabled){
    if(this.dead||!this.ready)return false;enabled=!!enabled;if(enabled===this.avatarPreview)return true;
    if(enabled){this.stopNavigation();this.cancelInput();this.previewSaved={yaw:this.yaw,targetYaw:this.targetYaw,pitch:this.pitch,targetPitch:this.targetPitch,distance:this.distance,targetDistance:this.targetDistance,look:this.cameraLook.clone(),cameraPosition:this.camera.position.clone(),cameraQuaternion:this.camera.quaternion.clone(),rotation:this.player.group.rotation.y};this.previewYaw=this.player.group.rotation.y;this.previewDistance=4.8;
      var origin=this.player.group.position.clone().add(new this.T.Vector3(0,.78,0)),bestClear=-1,bestYaw=this.previewYaw,hit=new this.T.Vector3();
      for(var side=0;side<16;side++){var offset=side===0?0:Math.ceil(side/2)*(side%2?1:-1)*PI/8,az=this.previewSaved.rotation+offset,direction=new this.T.Vector3(Math.sin(az)*4.8,.47,Math.cos(az)*4.8),length=direction.length(),ray=new this.T.Ray(origin,direction.normalize()),clear=length;
        for(var box=0;box<this.cameraObstacles.length;box++){if(ray.intersectBox(this.cameraObstacles[box],hit))clear=Math.min(clear,origin.distanceTo(hit)-.25);}
        if(clear>bestClear){bestClear=clear;bestYaw=az;}if(clear>=length-.01)break;
      }
      this.previewYaw=bestYaw;this.previewDistance=Math.max(1.6,Math.min(4.8,bestClear));this.player.group.rotation.y=bestYaw;this.avatarPreview=true;
      if(!this.avatarKeyLight){this.avatarKeyLight=new this.T.DirectionalLight('#fff0da',1.25);this.avatarKeyLight.color.convertSRGBToLinear();this.scene.add(this.avatarKeyLight);this.scene.add(this.avatarKeyLight.target);}this.avatarKeyLight.visible=true;
    }else{var saved=this.previewSaved;this.avatarPreview=false;if(saved){this.yaw=saved.yaw;this.targetYaw=saved.targetYaw;this.pitch=saved.pitch;this.targetPitch=saved.targetPitch;this.distance=saved.distance;this.targetDistance=saved.targetDistance;this.cameraLook.copy(saved.look);this.camera.position.copy(saved.cameraPosition);this.camera.quaternion.copy(saved.cameraQuaternion);this.camera.updateMatrixWorld();this.player.group.rotation.y=saved.rotation;}if(this.avatarKeyLight)this.avatarKeyLight.visible=false;this.previewSaved=null;}
    if(enabled)this._camera(1);this._notify(true);return true;
  };
  LanternWorld.prototype._animateTraveler=function(actor,dt,action){
    var walking=action==='walk',sitting=action==='sit',greeting=action==='greet',holding=actor.isPlayer&&this.launchPoseUntil>this.elapsed;
    actor.gait+=dt*(walking?7.8:1);var gait=actor.gait+actor.phase,swing=walking?Math.sin(gait)*.46:Math.sin(this.elapsed*1.3+actor.phase)*.014,t=Math.min(1,dt*11);
    actor.body.position.y=lerp(actor.body.position.y,sitting?-(actor.sitBodyDrop==null?.27:actor.sitBodyDrop):walking?Math.abs(Math.sin(gait))*.022:Math.sin(this.elapsed*1.3+actor.phase)*.004,t);
    if(actor.eyes){var blinkPhase=(this.elapsed+actor.phase*.3)%4.3,blink=blinkPhase>4.12?Math.max(.06,Math.abs(blinkPhase-4.21)/.09):1;actor.eyes.forEach(function(eye){eye.scale.y=blink;});}
    actor.body.scale.y=1+Math.sin(this.elapsed*1.7+actor.phase)*.008;
    actor.head.rotation.z=lerp(actor.head.rotation.z,greeting&&!holding?-.06:0,t);
    for(var i=0;i<2;i++){var side=i===0?-1:1;
      var armX=holding?-1.05:sitting?-.55:greeting&&i===1?-2.45:swing*side*.7;
      var armZ=holding?-side*.25:sitting?-side*.12:greeting&&i===1?-.32+Math.sin(this.elapsed*7)*.13:-side*.04;
      actor.arms[i].rotation.x=lerp(actor.arms[i].rotation.x,armX,t);actor.arms[i].rotation.z=lerp(actor.arms[i].rotation.z,armZ,t);
      actor.legs[i].rotation.x=lerp(actor.legs[i].rotation.x,sitting?(actor.sitLegAngle==null?-1.15:actor.sitLegAngle):-swing*side,t);actor.legs[i].rotation.z=lerp(actor.legs[i].rotation.z,sitting?side*.14:0,t);
    }
    if(actor.animate) actor.animate(dt,action,this.elapsed,gait,holding);
  };
  LanternWorld.prototype._makeDemoVisitors=function(){
    var points=[[-3,8],[6,8],[2,7.2],[16,15.7],[-10,-6.6],[-5,1],[10,3.3],[-6,-6.8]];
    for(var i=0;i<points.length;i++){var actor=this._traveler(i+1,false);actor.group.position.set(points[i][0],this._heightAt(points[i][0],points[i][1]),points[i][1]);actor.home={x:points[i][0],z:points[i][1]};actor.group.rotation.y=i*1.7;actor.wait=2+i*1.3;this.scene.add(actor.group);this.demoActors.push(actor);}
  };
  LanternWorld.prototype._updateVisitors = function (dt) {
    for (var i = 0; i < this.demoActors.length; i++) {
      var actor = this.demoActors[i]; actor.group.visible = this.demoEnabled;
      if (!this.demoEnabled) continue;
      var action = 'stand'; actor.wait -= dt;
      if (i === 2 || i === 3) action = 'sit';
      else {
        if (!actor.target && actor.wait < 0) {
          var a = this.elapsed * 0.13 + i * 2.4, tx = actor.home.x + Math.sin(a) * 2.0, tz = actor.home.z + Math.cos(a) * 2.5;
          if (this._walkable(tx, tz, 0.30)) actor.target = { x: tx, z: tz };
          else actor.wait = 3;
        }
        if (actor.target) {
          var p = actor.group.position, dx = actor.target.x - p.x, dz = actor.target.z - p.z, len = Math.sqrt(dx * dx + dz * dz);
          if (len < 0.15) { actor.target = null; actor.wait = 4 + i; }
          else {
            var nx = p.x + dx / len * dt * 0.65, nz = p.z + dz / len * dt * 0.65;
            if (this._walkable(nx, nz, 0.27)) {
              p.set(nx, this._heightAt(nx, nz), nz); actor.group.rotation.y += angle(Math.atan2(dx, dz) - actor.group.rotation.y) * Math.min(1, dt * 5); action = 'walk';
            } else { actor.target = null; actor.wait = 3; }
          }
        }
      }
      this._animateTraveler(actor, dt, action);
    }
    for (var key in this.realVisitors) {
      var visitor = this.realVisitors[key], p2 = visitor.actor.group.position, data = visitor.data;
      var dist = Math.sqrt((data.x - p2.x) * (data.x - p2.x) + (data.z - p2.z) * (data.z - p2.z));
      p2.x = lerp(p2.x, data.x, Math.min(1, dt * 7)); p2.z = lerp(p2.z, data.z, Math.min(1, dt * 7)); p2.y = this._heightAt(p2.x, p2.z);
      visitor.actor.group.rotation.y += angle(data.rotation - visitor.actor.group.rotation.y) * Math.min(1, dt * 6);
      this._animateTraveler(visitor.actor, dt, data.action === 'sit' ? 'sit' : data.action === 'greet' ? 'greet' : dist > 0.08 ? 'walk' : 'stand');
    }
  };
  LanternWorld.prototype.setDemoVisitors = function (enabled) { this.demoEnabled = !!enabled; this._notify(true); };
  LanternWorld.prototype.setVisitors = function (rows) {
    var keep = Object.create(null), count = 0;
    (Array.isArray(rows) ? rows : []).slice(0, 20).forEach(function (row) {
      if (!row || row.id == null || !isFinite(row.x) || !isFinite(row.z)) return;
      var key = String(row.id); keep[key] = true;
      if (!this.realVisitors[key]) {
        var actor = this._traveler(count + 2, false); actor.group.position.set(row.x, this._heightAt(row.x, row.z), row.z); this.scene.add(actor.group);
        this.realVisitors[key] = { actor: actor, data: null };
      }
      this.realVisitors[key].data = { x: clamp(row.x, -28, 28), z: clamp(row.z, -26, 29), rotation: finite(row.rotation, 0), action: row.action || 'stand' }; count++;
    }, this);
    for (var key in this.realVisitors) if (!keep[key]) { this.scene.remove(this.realVisitors[key].actor.group); delete this.realVisitors[key]; }
    this._notify(true);
  };

  LanternWorld.prototype._makeMarker = function () {
    var T = this.T, geometry = new T.RingGeometry(0.26, 0.32, 32);
    this.geometries.push(geometry);
    this.markerMaterial = new T.MeshBasicMaterial({ color: '#ffde9a', transparent: true, opacity: 0.75, side: T.DoubleSide, depthWrite: false }); this.materials.push(this.markerMaterial);
    this.marker = new T.Mesh(geometry, this.markerMaterial); this.marker.rotation.x = -PI / 2; this.marker.visible = false; this.scene.add(this.marker);
  };
  LanternWorld.prototype._makeSky = function () {
    var T = this.T, geometry = new T.BufferGeometry(), data = [], r = rng(8161);
    for (var i = 0; i < 240; i++) {
      var a = r() * TAU, elev = r() * 1.15 + 0.12, dist = 120;
      data.push(Math.sin(a) * Math.cos(elev) * dist, Math.sin(elev) * dist, Math.cos(a) * Math.cos(elev) * dist);
    }
    geometry.addAttribute('position', new T.Float32BufferAttribute(data, 3)); this.geometries.push(geometry);
    this.starMaterial = new T.PointsMaterial({ color: '#f0e9d4', size: 0.35, transparent: true, opacity: 0, fog: false }); this.materials.push(this.starMaterial);
    this.stars = new T.Points(geometry, this.starMaterial); this.scene.add(this.stars);
    var moonMaterial = new T.MeshBasicMaterial({ color: '#fff0ce', fog: false }); this.materials.push(moonMaterial);
    this.moon = new T.Mesh(this.geo.sphere, moonMaterial); this.moon.position.set(-44, 54, -94); this.moon.scale.setScalar(2.1); this.scene.add(this.moon);
  };
  LanternWorld.prototype.setTime=function(value){
    this.time=value==='dusk'?'dusk':'night';var night=this.time==='night';
    this.scene.background.set(night?'#102338':'#91abb6');this.scene.fog.color.set(night?'#192f43':'#91abb6');this.scene.fog.density=night?.009:.008;
    this.hemi.color.set(night?'#789ebc':'#e2e7da').convertSRGBToLinear();this.hemi.groundColor.set(night?'#17394a':'#a8997e').convertSRGBToLinear();this.hemi.intensity=night?.48:.87;
    this.sun.color.set(night?'#91bddd':'#ffe1ad').convertSRGBToLinear();this.sun.intensity=night?.32:.88;
    this.fill.color.set(night?'#ffcf9e':'#ffe1bb').convertSRGBToLinear();this.fill.intensity=night?.12:.21;
    this.mat.paper.emissiveIntensity=night?1.7:.30;this.mat.window.emissiveIntensity=night?2:.35;this.mat.windowSoft.emissiveIntensity=night?1:.25;
    this.dynamicLights.forEach(function(light){light.intensity=night?2:.65;});
    if(this.starMaterial)this.starMaterial.opacity=night?.70:.08;
    if(this.waterMaterial)this.waterMaterial.color.set(night?'#426d80':'#759b9c').convertSRGBToLinear();
    if(this.reflectionMaterial)this.reflectionMaterial.opacity=night?.34:.18;
    if(this.glowMaterial)this.glowMaterial.opacity=night?.23:.06;
    this._notify(true);
  };
  LanternWorld.prototype._inPond=function(x,z){return Math.abs(z)<5.95;};
  LanternWorld.prototype._inBuilding=function(x,z){return this.colliders.some(function(c){return c.type==='rect'&&Math.abs(x-c.x)<c.w+.4&&Math.abs(z-c.z)<c.d+.4;});};
  LanternWorld.prototype._bridgeHeight=function(z){return .43+Math.sin(clamp((z+6.5)/13,0,1)*PI)*1.12;};
  LanternWorld.prototype._heightAt=function(x,z){
    if(Math.abs(z)<6.6&&(Math.abs(x+5)<1.75||Math.abs(x-23)<1.4))return this._bridgeHeight(z)+.01;
    if(x>5.7&&x<12.3&&z>.6&&z<5.7)return .58;
    if(Math.abs(x-9)<1.15&&z>=5.7&&z<6.65)return .59;
    return .44;
  };
  LanternWorld.prototype._walkable=function(x,z,radius){
    var r=radius==null?.28:radius;
    var bounds=this.navigationBounds;
    if(bounds ? x<bounds.minX||x>bounds.maxX||z<bounds.minZ||z>bounds.maxZ : x< -27.8||x>27.8||z< -24.5||z>26)return false;
    if(this._inPond(x,z)){
      var bridge=Math.abs(x+5)<1.7-r||Math.abs(x-23)<1.35-r;
      var dock=x>5.85+r&&x<12.15-r&&z> .72+r&&z<5.6;
      var gangway=Math.abs(x-9)<1.1-r&&z>=5.35;
      if(!bridge&&!dock&&!gangway)return false;
    }
    // Tall walls and trunks must clear the rounded head; low bridge rails only need body clearance.
    // Keep this envelope across styles so switching beside a wall stays safe.
    for(var i=0;i<this.colliders.length;i++) {
      var c=this.colliders[i],dx=x-c.x,dz=z-c.z,clearance=c.tall?Math.max(r,.55):r;
      if(c.type==='circle') {
        if(dx*dx+dz*dz<(c.r+clearance)*(c.r+clearance)) return false;
      } else {
        var u=c.sin==null?dx:dx*c.cos-dz*c.sin;
        var v=c.sin==null?dz:dx*c.sin+dz*c.cos;
        if(Math.abs(u)<c.w+clearance&&Math.abs(v)<c.d+clearance) return false;
      }
    }
    return true;
  };

  // A compact binary-heap A* routes clicks around trees, pond banks and counters.
  LanternWorld.prototype._findRoute = function (tx, tz, spacing) {
    var origin = this.player.group.position;
    var step = spacing || 1, clearance = spacing ? .28 : .34, world = this;
    var sx = Math.round(origin.x / step), sz = Math.round(origin.z / step);
    if (!this._walkable(tx, tz)) {
      var found = null;
      for (var ring = 1; ring <= 4 && !found; ring++) for (var n = 0; n < 16 && !found; n++) {
        var a = n / 16 * TAU, nx = tx + Math.sin(a) * ring * 0.6, nz = tz + Math.cos(a) * ring * 0.6;
        if (this._walkable(nx, nz)) found = { x: nx, z: nz };
      }
      if (!found) return [];
      tx = found.x; tz = found.z;
    }
    function id(x, z) { return x + ',' + z; }
    function segmentClear(ax, az, bx, bz, radius, endpointsChecked) {
      var count = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.12));
      var margin = endpointsChecked ? 1 : 0;
      for (var s = margin; s <= count - margin; s++) {
        if (!world._walkable(lerp(ax, bx, s / count), lerp(az, bz, s / count), radius)) return false;
      }
      return true;
    }
    function heuristic(x, z) { return Math.hypot(tx - x * step, tz - z * step) * (spacing ? 1.8 : 1); }
    var walkableCells = spacing ? Object.create(null) : null;
    function walkableCell(x, z) {
      if (!walkableCells) return world._walkable(x * step, z * step, clearance);
      var key = id(x, z);
      if (walkableCells[key] === undefined) walkableCells[key] = world._walkable(x * step, z * step, clearance);
      return walkableCells[key];
    }
    var open = [], best = Object.create(null), closed = Object.create(null);
    function push(node) { var i = open.length; open.push(node); while (i > 0) { var p = (i - 1) >> 1; if (open[p].f <= node.f) break; open[i] = open[p]; i = p; } open[i] = node; }
    function pop() { var first = open[0], end = open.pop(); if (open.length) { var i = 0; while (true) { var left = i * 2 + 1; if (left >= open.length) break; var right = left + 1, child = right < open.length && open[right].f < open[left].f ? right : left; if (open[child].f >= end.f) break; open[i] = open[child]; i = child; } open[i] = end; } return first; }
    // A rounded cell may lie across a narrow water gap. Seed only grid anchors
    // reachable from the actual position, keeping that connecting leg in the route.
    for (var ax = sx - 2; ax <= sx + 2; ax++) for (var az = sz - 2; az <= sz + 2; az++) {
      var startX = ax * step, startZ = az * step;
      if (!world._walkable(startX, startZ, clearance) || !segmentClear(origin.x, origin.z, startX, startZ, 0.28)) continue;
      var cost = Math.hypot(startX - origin.x, startZ - origin.z);
      var start = { x: ax, z: az, g: cost, f: cost + heuristic(ax, az), parent: null };
      push(start); best[id(ax, az)] = cost;
    }
    var endpoint = null, explored = 0, dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
    var limit = spacing ? 18000 : 4500;
    while (open.length && explored++ < limit) {
      var current = pop(), ck = id(current.x, current.z); if (closed[ck]) continue; closed[ck] = true;
      var currentX = current.x * step, currentZ = current.z * step;
      if (Math.abs(currentX - tx) < 1.5 && Math.abs(currentZ - tz) < 1.5 && segmentClear(currentX, currentZ, tx, tz, 0.28)) { endpoint = current; break; }
      for (var d = 0; d < dirs.length; d++) {
        var nx2 = current.x + dirs[d][0], nz2 = current.z + dirs[d][1], nk = id(nx2, nz2);
        var nextX = nx2 * step, nextZ = nz2 * step;
        if (closed[nk] || !walkableCell(nx2, nz2)) continue;
        if (d >= 4 && (!walkableCell(current.x, nz2) || !walkableCell(nx2, current.z))) continue;
        if (!segmentClear(currentX, currentZ, nextX, nextZ, clearance, true)) continue;
        var g = current.g + step * (d >= 4 ? Math.SQRT2 : 1);
        if (best[nk] != null && best[nk] <= g) continue;
        best[nk] = g; push({ x: nx2, z: nz2, g: g, f: g + heuristic(nx2, nz2), parent: current });
      }
    }
    if (!endpoint) return !spacing && this.navigationFallback ? this._findRoute(tx, tz, this.navigationFallback) : [];
    var route = [{ x: tx, z: tz }];
    while (endpoint) { route.push({ x: endpoint.x * step, z: endpoint.z * step }); endpoint = endpoint.parent; }
    return route.reverse();
  };
  LanternWorld.prototype._goTo = function (x, z) {
    if(this.avatarPreview)return false;
    if (!isFinite(x) || !isFinite(z)) return false;
    var bounds=this.navigationBounds;
    var route = bounds ? this._findRoute(clamp(x,bounds.minX,bounds.maxX),clamp(z,bounds.minZ,bounds.maxZ)) :
      this._findRoute(clamp(x,-27,27),clamp(z,-25,29));
    if (!route.length) return false;
    this.route = route; this.playerAction = 'stand'; this.selectedSeat = null;
    var end = route[route.length - 1]; this.marker.position.set(end.x, this._heightAt(end.x, end.z) + 0.025, end.z); this.marker.visible = true;
    return true;
  };
  LanternWorld.prototype.teleport = function (name) {
    var destinations = { pavilion: [-13.4, -6.45], pond: [-5, 0], tea: [16, 15.2], release: [9, 3.2], gate: [3, 20] };
    var p = destinations[name]; if (!p) return false; return this._goTo(p[0], p[1]);
  };

  LanternWorld.prototype.pointerDown = function (x, y) { if (!this.ready || this.dead) return; this.pointer = { x: x, y: y, startX: x, startY: y, moved: false }; };
  LanternWorld.prototype.pointerMove = function (x, y) {
    if (!this.pointer || this.dead) return;
    var p = this.pointer, dx = x - p.x, dy = y - p.y;
    if (Math.abs(x - p.startX) + Math.abs(y - p.startY) > 6) p.moved = true;
    if (p.moved) { this.launchFocusUntil = 0; this.targetYaw -= dx * 0.006; this.targetPitch = clamp(this.targetPitch + dy * 0.004, 0.22, 1.0); }
    p.x = x; p.y = y;
  };
  LanternWorld.prototype.pointerUp = function (x, y) {
    var p = this.pointer; this.pointer = null; if (!p || p.moved || this.dead) return;
    this.ndc.set(x / this.width * 2 - 1, -(y / this.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    var targets = [], map = this.lanternMap;
    for (var key in map) targets.push(map[key].shell);
    var hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length) { var item = hits[0].object.userData.lantern; if (item) safe(this.options.onSelect, item); return; }
    var point = this.raycaster.ray.intersectPlane(this.groundPlane, this.intersection);
    if (point) this._goTo(point.x, point.z);
  };
  LanternWorld.prototype.zoom = function (delta) { if (isFinite(delta)) this.targetDistance = clamp(this.targetDistance + delta * 0.008, 6.8, 21); };
  LanternWorld.prototype.cancelInput = function () { this.pointer = null; this.move.x = 0; this.move.y = 0; };
  LanternWorld.prototype.stopNavigation = function () {
    this.cancelInput(); this.route = []; if (this.marker) this.marker.visible = false;
    if (this.playerAction === 'walk') this.playerAction = 'stand';
  };
  LanternWorld.prototype.setMove = function (x, y) {
    if(this.avatarPreview)return;
    var mx = clamp(finite(x, 0), -1, 1), my = clamp(finite(y, 0), -1, 1);
    if (Math.abs(mx) + Math.abs(my) > 0.05) { this.route = []; this.marker.visible = false; if (this.playerAction === 'sit' || this.playerAction === 'greet') this.action('stand'); }
    this.move.x = mx; this.move.y = my;
  };
  LanternWorld.prototype.resetCamera = function () { this.targetYaw = 0.57; this.targetPitch = 0.34; this.targetDistance = 13.5; };
  LanternWorld.prototype.action = function (name) {
    if (!this.ready || this.dead) return;
    if (name !== 'greet' && name !== 'sit' && name !== 'stand') return;
    this.route = []; this.move.x = 0; this.move.y = 0; this.marker.visible = false;
    this.playerAction = name; this.actionTime = 0;
    if (name === 'sit') {
      var seat = this._nearestSeat(); this.selectedSeat = seat && seat.distance < 1.6 ? seat.seat : null;
      if (this.selectedSeat) this.player.group.rotation.y = this.selectedSeat.yaw;
    } else this.selectedSeat = null;
    this._notify(true);
  };
  LanternWorld.prototype._nearestSeat = function () {
    var p = this.player.group.position, best = null;
    for (var i = 0; i < this.seats.length; i++) {
      var s = this.seats[i], d = Math.sqrt((s.x - p.x) * (s.x - p.x) + (s.z - p.z) * (s.z - p.z));
      if (!best || d < best.distance) best = { seat: s, distance: d };
    }
    return best;
  };
  LanternWorld.prototype._movementYaw = function () { return this.yaw; };
  LanternWorld.prototype._updatePlayer = function (dt) {
    var p = this.player.group.position, dx = 0, dz = 0, manual = Math.abs(this.move.x) + Math.abs(this.move.y) > 0.05;
    this.actionTime += dt;
    if (manual) {
      var yaw = this._movementYaw(), cos = Math.cos(yaw), sin = Math.sin(yaw);
      dx = cos * this.move.x + sin * this.move.y;
      dz = -sin * this.move.x + cos * this.move.y;
    }
    else if (this.route.length) {
      var target = this.route[0]; dx = target.x - p.x; dz = target.z - p.z;
      if (dx * dx + dz * dz < (this.navigationFallback ? .0049 : .08)) { this.route.shift(); if (!this.route.length) this.marker.visible = false; }
    }
    var len = Math.sqrt(dx * dx + dz * dz), walking = len > 0.05;
    if (walking) {
      this.playerAction = 'walk'; this.selectedSeat = null;
      var speed = 2.8 * dt, nx = p.x + dx / len * Math.min(speed, manual ? speed : len), nz = p.z + dz / len * Math.min(speed, manual ? speed : len);
      if (this._walkable(nx, nz)) { p.x = nx; p.z = nz; }
      else if (this._walkable(nx, p.z)) p.x = nx;
      else if (this._walkable(p.x, nz)) p.z = nz;
      else if (!manual) { this.route = []; this.marker.visible = false; }
      this.player.group.rotation.y += angle(Math.atan2(dx, dz) - this.player.group.rotation.y) * Math.min(1, dt * 11);
    } else if (this.playerAction === 'walk') this.playerAction = 'stand';
    if (this.playerAction === 'greet' && this.actionTime > 2.8) this.playerAction = 'stand';
    if (this.playerAction === 'sit' && this.selectedSeat) {
      p.x = lerp(p.x, this.selectedSeat.x, Math.min(1, dt * 5)); p.z = lerp(p.z, this.selectedSeat.z, Math.min(1, dt * 5));
      // Character-specific seated contact height keeps the short legs on the bench.
      p.y = lerp(p.y, this.selectedSeat.y - (this.player.seatHipHeight==null?.59:this.player.seatHipHeight), Math.min(1, dt * 8));
    } else p.y = lerp(p.y, this._heightAt(p.x, p.z) - (this.playerAction === 'sit' ? (this.player.groundSitDrop==null?.30:this.player.groundSitDrop) : 0), Math.min(1, dt * 12));
    this._animateTraveler(this.player, dt, this.playerAction);
  };
  LanternWorld.prototype._camera = function (dt) {
    var p = this.player.group.position, t = Math.min(1, dt * 6);
    if(this.avatarPreview){var facing=this.previewYaw,spirit=this.avatarStyle==='spirit',distance=Math.min(spirit?3.45:4.8,this.previewDistance||4.8),view=new this.T.Vector3(p.x,p.y+(spirit?.53:.78),p.z);this.cameraLook.copy(view);this.camera.position.set(p.x+Math.sin(facing)*distance,p.y+(spirit?.85:1.25),p.z+Math.cos(facing)*distance);this.camera.lookAt(view);this.camera.updateMatrixWorld();if(this.avatarKeyLight){this.avatarKeyLight.position.copy(this.camera.position).add(new this.T.Vector3(-.7,1.2,0));this.avatarKeyLight.target.position.set(p.x,p.y+1,p.z);}return;}
    this.yaw += angle(this.targetYaw - this.yaw) * t; this.pitch = lerp(this.pitch, this.targetPitch, t); this.distance = lerp(this.distance, this.targetDistance, t);
    var lookY = p.y + (this.playerAction === 'sit' ? 1.25 : 1.5);
    var lookAhead=2.6,lookX=p.x-Math.sin(this.yaw)*lookAhead,lookZ=p.z-Math.cos(this.yaw)*lookAhead;
    while(lookAhead>.1&&this._inBuilding(lookX,lookZ)){lookAhead=Math.max(0,lookAhead-.4);lookX=p.x-Math.sin(this.yaw)*lookAhead;lookZ=p.z-Math.cos(this.yaw)*lookAhead;}
    if(this.launchFocusUntil>this.elapsed){lookY+=Math.min(8.0,(this.elapsed-this.launchFocusAt)*1.2);}
    this.cameraLook.lerp(new this.T.Vector3(lookX, lookY, lookZ), Math.min(1, dt * 5));
    var horizontal = Math.cos(this.pitch) * this.distance;
    var desired = new this.T.Vector3(this.cameraLook.x + Math.sin(this.yaw) * horizontal, this.cameraLook.y + Math.sin(this.pitch) * this.distance, this.cameraLook.z + Math.cos(this.yaw) * horizontal);
    desired.y = Math.max(desired.y, this._heightAt(desired.x, desired.z) + 0.6);
    var direction = desired.clone().sub(this.cameraLook), maxDistance = direction.length();
    var cameraRay = new this.T.Ray(this.cameraLook, direction.normalize()), hit = new this.T.Vector3();
    for (var i = 0; i < this.cameraObstacles.length; i++) {
      if (cameraRay.intersectBox(this.cameraObstacles[i], hit)) {
        var distance = this.cameraLook.distanceTo(hit);
        if (distance > 0.35 && distance < maxDistance) maxDistance = Math.max(1.3, distance - 0.28);
      }
    }
    desired.copy(this.cameraLook).addScaledVector(direction, maxDistance);
    this.camera.position.copy(desired); this.camera.lookAt(this.cameraLook); this.camera.updateMatrixWorld();
  };

  LanternWorld.prototype._floatingLantern=function(row){
    var T=this.T,group=new T.Group();
    if(!this.flyingShellGeometry){this.flyingShellGeometry=new T.CylinderGeometry(.28,.21,.70,4,1,false);this.flyingShellGeometry.rotateY(PI/4);this.geometries.push(this.flyingShellGeometry);
      var frame=new T.Geometry(),rim=new T.Mesh(this.geo.box,this.mat.paperEdge);[[0,-.35,-.15,.32,.025,.025],[0,-.35,.15,.32,.025,.025],[-.15,-.35,0,.025,.025,.32],[.15,-.35,0,.025,.025,.32],[0,.36,0,.39,.035,.39]].forEach(function(v){rim.position.set(v[0],v[1],v[2]);rim.scale.set(v[3],v[4],v[5]);rim.updateMatrix();frame.merge(this.geo.box,rim.matrix);},this);this.flyingRimGeometry=frame;this.geometries.push(frame);}
    var shell=this._mesh(this.flyingShellGeometry,this.mat.paper,group,0,0,0,1,1,1);shell.castShadow=false;shell.userData.lantern=row;
    var rim=this._mesh(this.flyingRimGeometry,this.mat.paperEdge,group,0,0,0,1,1,1);rim.castShadow=false;
    var flame=this._mesh(this.geo.box,this.mat.lightCore,group,0,-.27,0,.08,.12,.08);flame.castShadow=false;
    var r=rng(hash(row.id)),depth=20+r()*16,target=new T.Vector3(1.5-Math.sin(.57)*depth+(r()-.5)*8,6.5+r()*3.5,11-Math.cos(.57)*depth);this._glow(group,0,0,0,1.55);group.position.copy(target);group.scale.setScalar(.95+r()*.65);this.scene.add(group);
    return{row:row,group:group,shell:shell,flame:flame,target:target,phase:r()*TAU,scale:group.scale.x,flight:null};
  };
  LanternWorld.prototype.setLanterns = function (rows) {
    var unique = [], seen = Object.create(null);
    // Refreshes may arrive while a just-created lantern is still leaving the hands.
    // Keep those flights in front of remote rows, without ever exceeding forty.
    for (var activeKey in this.lanternMap) {
      var active = this.lanternMap[activeKey];
      if (active.flight) { seen[activeKey] = true; unique.push(active.row); }
    }
    (Array.isArray(rows) ? rows : []).forEach(function (row) { if (row && row.id != null && !seen[String(row.id)]) { seen[String(row.id)] = true; unique.push(row); } });
    // The service returns newest first; retain its latest 40 and every active flight.
    unique = unique.slice(0, 40); var keep = Object.create(null);
    unique.forEach(function (row) {
      var key = String(row.id); keep[key] = true;
      if (!this.lanternMap[key]) this.lanternMap[key] = this._floatingLantern(row);
      else { this.lanternMap[key].row = row; this.lanternMap[key].shell.userData.lantern = row; }
    }, this);
    for (var key in this.lanternMap) if (!keep[key]) { this.scene.remove(this.lanternMap[key].group); delete this.lanternMap[key]; }
    this.lanternRows = unique;
  };
  LanternWorld.prototype.launch = function (row) {
    if (!row || row.id == null || !this.ready) return;
    var key = String(row.id), item = this.lanternMap[key];
    if (!item) { item = this._floatingLantern(row); this.lanternMap[key] = item; }
    item.row = row; item.shell.userData.lantern = row;
    var p = this.player.group.position, yaw = this.player.group.rotation.y;
    this.action('greet');this.launchPoseUntil=this.elapsed+2.3;this.launchFocusAt=this.elapsed;this.launchFocusUntil=this.elapsed+7.8;
    this._animateTraveler(this.player,.2,'greet');this.player.group.updateMatrixWorld(true);
    var start=new this.T.Vector3(),handPoint=new this.T.Vector3();
    this.player.hands.forEach(function(hand){hand.getWorldPosition(handPoint);start.add(handPoint);});start.multiplyScalar(.5);
    start.y+=this.player.holdLift;start.x+=Math.sin(yaw)*this.player.holdReach;start.z+=Math.cos(yaw)*this.player.holdReach;
    var launchScale=this.player.lanternScale;
    // A physical continuous trajectory; it never snaps from hands to a remote sky slot.
    var rr = rng(hash(row.id));
    var drift = 4 + rr() * 3.5, across = (rr() - 0.5) * 1.2;
    item.target.set(start.x - Math.sin(this.yaw) * drift + Math.cos(this.yaw) * across,
      start.y + 12 + rr() * 5, start.z - Math.cos(this.yaw) * drift - Math.sin(this.yaw) * across);
    item.flight = { start: start, at: this.elapsed, duration: 7.5, fromScale: launchScale };
    item.group.position.copy(start); item.group.scale.setScalar(launchScale);
    this.lanternRows = [row].concat(this.lanternRows.filter(function (x) { return String(x.id) !== key; })).slice(0, 40);
    var retained = Object.create(null); this.lanternRows.forEach(function (x) { retained[String(x.id)] = true; });
    for (var oldKey in this.lanternMap) if (!retained[oldKey]) { this.scene.remove(this.lanternMap[oldKey].group); delete this.lanternMap[oldKey]; }
  };
  LanternWorld.prototype._updateLanterns = function (dt) {
    var stale = [], rows = this.lanternRows, known = Object.create(null);
    rows.forEach(function (row) { known[String(row.id)] = true; });
    for (var key in this.lanternMap) {
      var item = this.lanternMap[key], phase = item.phase, f = item.flight;
      if (f) {
        var progress = clamp((this.elapsed - f.at) / f.duration, 0, 1);
        var lift = progress < 0.12 ? progress / 0.12 * 0.035 : 0.035 + Math.pow((progress - 0.12) / 0.88, 1.35) * 0.965;
        item.group.position.copy(f.start).lerp(item.target, lift);
        item.group.position.x += Math.sin(progress * PI * 2) * progress * 0.35;
        var unfoldingScale=lerp(f.fromScale,item.scale,ease(progress));
        item.group.scale.set(unfoldingScale,unfoldingScale*lerp(.45,1,ease(progress/.12)),unfoldingScale);
        if (progress >= 1) item.flight = null;
      } else {
        item.group.position.set(item.target.x + Math.sin(this.elapsed * 0.18 + phase) * 0.35, item.target.y + Math.sin(this.elapsed * 0.22 + phase) * 0.20, item.target.z + Math.cos(this.elapsed * 0.16 + phase) * 0.25);
        if (!known[key]) stale.push(key);
      }
      item.group.rotation.z = Math.sin(this.elapsed * 0.6 + phase) * 0.06;
      item.group.rotation.y = Math.sin(this.elapsed * 0.12 + phase) * 0.2;
      item.flame.scale.y = 0.14 * (1 + Math.sin(this.elapsed * 8 + phase) * 0.13);
    }
    stale.forEach(function (key) { this.scene.remove(this.lanternMap[key].group); delete this.lanternMap[key]; }, this);
  };

  LanternWorld.prototype.resize = function (width, height, dpr) {
    if (!(width > 0 && height > 0) || this.dead) return;
    this.width = width; this.height = height; this.camera.aspect = width / height; this.camera.updateProjectionMatrix();
    if (dpr) this.renderer.setPixelRatio(Math.min(dpr, 2)); this.renderer.setSize(width, height, false);
  };
  LanternWorld.prototype.update = function (timestampMs) {
    if (!this.ready || this.dead) return;
    var now = finite(timestampMs, Date.now()), dt = this.lastTimestamp == null ? 0.016 : clamp((now - this.lastTimestamp) / 1000, 0, 0.05); this.lastTimestamp = now;
    this.elapsed += dt;
    this._updatePlayer(dt); this._updateVisitors(dt); this._updateLanterns(dt); this._camera(dt);
    if (this.marker.visible) { var pulse = 1 + Math.sin(this.elapsed * 3) * 0.08; this.marker.scale.set(pulse, pulse, pulse); }
    if (this.waterGeometry && this.waterGeometry.vertices) {
      for (var i = 0; i < this.waterGeometry.vertices.length; i++) {
        var vertex = this.waterGeometry.vertices[i]; vertex.y = Math.sin(vertex.x * 1.5 + this.elapsed * 0.7) * Math.cos(vertex.z * 0.9 + this.elapsed * 0.4) * 0.018;
      }
      this.waterGeometry.verticesNeedUpdate = true;
    }
    this.renderer.render(this.scene, this.camera); this._notify(false);
  };
  LanternWorld.prototype.getState = function () {
    var p = this.player ? this.player.group.position : { x: 0, y: 0, z: 18 }, nearest = this.player ? this._nearestSeat() : null;
    var location = '纸灯水岸';
    if (p.z > 18) location = '小镇入口';
    else if (p.x < -8 && p.z < -5) location = '愿望灯铺';
    else if (Math.abs(p.x + 5) < 2 && Math.abs(p.z) < 6) location = '石拱桥';
    else if (p.x > 11 && p.z > 7) location = '临水茶肆';
    else if (p.x > 5 && p.x < 13 && p.z < 7 && p.z > 0) location = '放灯码头';
    var screen = { x: this.width / 2, y: this.height / 2, visible: false };
    if (this.player && this.camera) {
      var point = new this.T.Vector3(p.x, p.y + (this.player.labelHeight || 1.98) - (this.playerAction === 'sit' ? .27 : 0), p.z).project(this.camera);
      screen = { x: (point.x + 1) * 0.5 * this.width, y: (1 - point.y) * 0.5 * this.height, visible: point.z > -1 && point.z < 1 && Math.abs(point.x) < 1 && Math.abs(point.y) < 1 };
    }
    return { avatarStyle:this.avatarStyle,avatarPreview:this.avatarPreview, action: this.playerAction, location: location, position: { x: p.x, z: p.z }, rotation: this.player ? this.player.group.rotation.y : 0, visitorCount: Object.keys(this.realVisitors).length, demoVisitors: this.demoEnabled ? this.demoActors.length : 0, nearSeat: !!(nearest && nearest.distance < 1.6), ready: this.ready && !this.dead, time: this.time, playerScreen: screen };
  };
  LanternWorld.prototype._notify = function (force) {
    if (force || this.elapsed - this.lastStateTime > 0.2) { this.lastStateTime = this.elapsed; safe(this.options.onState, this.getState()); }
  };
  LanternWorld.prototype.dispose = function () {
    if (this.dead) return; this.dead = true; this.ready = false; this.pointer = null; this.route = [];
    this.geometries.forEach(function (g) { if (g && g.dispose) g.dispose(); });
    this.materials.forEach(function (m) { if (m && m.dispose) m.dispose(); });
    this.textures.forEach(function (texture) { if (texture && texture.dispose) texture.dispose(); });
    if (this.renderer) { this.renderer.dispose(); if (this.renderer.forceContextLoss) this.renderer.forceContextLoss(); }
    this.lanternMap = Object.create(null); this.realVisitors = Object.create(null);
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = { LanternWorld: LanternWorld };
  else if (root) root.LanternWorld = LanternWorld;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
