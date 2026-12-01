/* Qingcheng-inspired playable temple. Shares the existing avatar and movement engine. */
(function (root) {
  'use strict';

  var commonJS = typeof module === 'object' && module.exports;
  var FortuneWorld = commonJS ? require('./fortune-world.js').FortuneWorld : root.FortuneWorld;
  var Grounds = commonJS ? require('./qingcheng-grounds.js') : root.QingchengGrounds;
  var Sanqing = commonJS ? require('./qingcheng-sanqing.js') : root.QingchengSanqing;
  var Annexes = commonJS ? require('./qingcheng-annexes.js') : root.QingchengAnnexes;
  var Ginkgo = commonJS ? require('./qingcheng-ginkgo.js') : root.QingchengGinkgo;
  var LanternWorld = Object.getPrototypeOf(FortuneWorld.prototype);
  var PI = Math.PI;
  var DRAW_TABLE = { x: 0, z: -6.25 };
  var DRAW_SPOT = { x: 0, z: -4.94 };
  var STICK_LANDING = { x: .50, z: -6.04 };
  var SHAKE_COUNT = 3, SHAKE_TIME = .42, STICK_IMPACT = .74, DROP_TIME = .96, PICK_TIME = .97;
  var TOUCH_PICK_OFFSETS = [[-12,0],[12,0],[0,-12],[0,12],[-8,-8],[-8,8],[8,-8],[8,8]];
  var STATIONS = { reading: { x: -5.1, z: 1.05 }, wish: { x: 4.2, z: 4.0 }, photo: { x: 4.75, z: 5.35 } };
  var TREE = { x: 6.2, z: 1.6 };
  var PHOTO_VIEW = { eye:[1.82,10.35,21.6], target:[6.04,6.25,1.9], portraitSpan:17.3, landscapeSpan:15.4, minWidth:13.25 };
  var EXPLORE_NEAR = .10;
  var COURTYARD_SPAN = 8.85;
  var VIEW_PROBES = [[0,1.40],[-.36,1.01],[.36,1.01],[0,.24]];
  var TREE_FORMS = {
    pine:{height:5.7,lean:1.25,spread:1.82,tiers:.18,arms:7,crown:.55,flat:.37,sprig:'needles'},
    cedar:{height:7.6,lean:.46,spread:1.53,tiers:.39,arms:8,crown:.52,flat:.43,sprig:'needles'},
    broadleaf:{height:5.8,lean:.94,spread:1.97,tiers:.19,arms:8,crown:.56,flat:.64,sprig:'leaves'}
  };
  var HALL_FLOOR = .82;
  var MEAL_DURATION = 6;
  var MAIN_HALL = { x:0, z:-5.17, width:11.1, depth:6.3, front:-2.02, rear:-8.31 };
  var READING_ROOM = { x:-5.5, z:-.20, width:4.50, depth:3.30 };
  var STAIR_RISE = .095, STAIR_RUN = .29, STAIR_COUNT = 9, STAIR_FRONT = .73;
  var HALL_RISE = .44 + STAIR_COUNT * STAIR_RISE - HALL_FLOOR;
  var HALL_FEATURES = [[-1.6,2.70+HALL_RISE,-7.24],[0,2.85+HALL_RISE,-7.24],
    [1.6,2.70+HALL_RISE,-7.24],[0,2.10+HALL_RISE,DRAW_TABLE.z]];
  var ANNEXES = [
    { id:'kitchen', label:'斋房', x:-10.25, z:-4.65, width:4.2, depth:5.7, floor:.44, height:2.85 },
    { id:'spring', label:'听泉庭', x:10.14, z:-3.12, width:4.8, depth:5.9, floor:.44, openAir:true },
    { id:'huangdi', label:'古黄帝祠', x:5.15, z:-18.38, width:5.7, depth:4.4, floor:1.8, height:3.36, galleryWidth:3.75 },
    { id:'sanhuang', label:'三皇殿', x:-5.05, z:-18.88, width:6.65, depth:4.78, floor:1.8, height:3.51, galleryWidth:5.08 }
  ];

  function distance(position, target) { return Math.hypot(position.x - target.x, position.z - target.z); }
  function lerp(from, to, ratio) { return from + (to - from) * ratio; }
  function ramp(low,high,value) {
    var t=Math.max(0,Math.min(1,(value-low)/(high-low)));
    return t*t*(3-2*t);
  }

  function TempleWorld(THREE, canvas, options) {
    this.stationTarget = '';
    this.wishCamera = false;
    this.navigationBounds = Grounds.bounds;
    this.navigationFallback = .25;
    this.viewSections = [];
    this.cameraRooms = [];
    this.rainRoofs = [];
    this.rainRoofProfiles = [];
    this.plaqueSections = Object.create(null);
    this.viewTarget = new THREE.Vector3();
    this.wishTargets = [];
    this.fortuneShakes = 0;
    this.ritualHand = new THREE.Vector3();
    this.ritualOrigin = new THREE.Vector3();
    this.restingStick = new THREE.Vector3();
    this.returningCup = new THREE.Vector3();
    FortuneWorld.call(this, THREE, canvas, options);
    var hall=this.cameraRooms.find(function(room){return room.site===MAIN_HALL;});
    var cups=new THREE.Group(), cupMaterials=new Map();
    cups.add(this.cupGroup,this.fallenStick);
    cups.traverse(function(object){
      if(!object.isMesh) return;
      if(!cupMaterials.has(object.material)) cupMaterials.set(object.material,object.material.clone());
      object.material=cupMaterials.get(object.material);
    });
    this._attachViewObject(hall.contents,cups,Array.from(cupMaterials.values()));
    this.fortuneSpot = { x: DRAW_SPOT.x, z: DRAW_SPOT.z };
    const entry = options && options.gateEntry ? {x:-2.05,z:14.1} : Grounds.spawn;
    this.player.group.position.set(entry.x, Grounds.heightAt(entry.x, entry.z), entry.z);
    this.player.group.rotation.y = 2.55;
    this.resetCamera();
    this._camera(1);
    this._notify(true);
  }

  TempleWorld.prototype = Object.create(FortuneWorld.prototype);
  TempleWorld.prototype.constructor = TempleWorld;

  TempleWorld.prototype._palette = function () {
    FortuneWorld.prototype._palette.call(this);
    var colors = {
      ground:'#6d9a7a', stone:'#a2a49a', stoneLight:'#dcd0b7', stoneDark:'#666582',
      wall:'#e4cfba', wallWarm:'#d6bca0', wood:'#6e4841', woodDark:'#453243',
      woodLight:'#a7784c', red:'#af5948', roof:'#385c6d', roofAlt:'#466b79',
      roofEdge:'#698891', tree:'#675047', grass:'#8aab64', moss:'#659071',
      mossLight:'#9bb769', leaf:'#438774', leafDark:'#346661', leafLight:'#83ae79',
      earth:'#577975', fern:'#a8c47f', bambooLeaf:'#689f77'
    };
    Object.keys(colors).forEach(function (key) { this.mat[key].color.set(colors[key]).convertSRGBToLinear(); }, this);
    this.mat.path.forEach(function (material, i) {
      material.color.set(['#b0afb1','#c7bba9','#a2adab'][i]).convertSRGBToLinear();
      // Low frequency canopy color on stone only. Actual sun shadows remain part of mesh lighting.
      material.onBeforeCompile = function (shader) {
        shader.vertexShader = 'varying vec3 vFlagPosition;\n' + shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nvFlagPosition=(modelMatrix*vec4(transformed,1.)).xyz;');
        shader.fragmentShader = 'varying vec3 vFlagPosition;\n' + shader.fragmentShader.replace('#include <color_fragment>',
          '#include <color_fragment>\nvec2 p=vFlagPosition.xz;float s=sin(p.x*.78+p.y*.32)+sin(p.x*.6-p.y*.55)+.20*sin(p.y*2.2+p.x);float d=smoothstep(-.6,.75,s);diffuseColor.rgb*=mix(vec3(.63,.62,.81),vec3(1.20,1.09,.92),d);');
      };
    });
    this.mat.mountain.forEach(function (material, i) {
      material.color.set(['#648e8c','#7796a5','#a0aabe'][i]).convertSRGBToLinear();
    });
    this.mat.brass = this._material('#a6865d', { shininess: 36 });
    this.mat.hallFloor = this._material('#a88672', { shininess: 18 });
    this.mat.hallDark = this._material('#4a4553', { shininess: 0 });
    this.mat.panelTeal = this._material('#526d70', { shininess: 0 });
    this.mat.cloth = this._material('#768f91', { shininess: 0 });
    this.mat.warmPaper = this._material('#fff2cc', { emissive: '#ffcc7e', emissiveIntensity: .64, shininess: 0 });
    this.mat.smallFlowers = this._material('#f2ce9c', { shininess: 0 });
    this.mat.ridgeStone = this._material('#637780', { shininess: 3 });
    this.mat.ridgeMoss = this._material('#718d75', { shininess: 1 });
    this.mat.soil = this._material('#575c47',{ shininess: 0 });
    this.mat.pillarRed=this._material('#a34f3e',{shininess:0});
    this.mat.forestSprigs=['#54806b','#75a079','#9cba80','#4b7871','#749982'].map(function(color){
      return this._material(color,{side:this.T.DoubleSide,shininess:0});
    },this);
    this.mat.ginkgoBark=Ginkgo.barkMaterial(this);
    this.mat.pineBark=this._material('#c9b49e',{map:this.mat.ginkgoBark.map,shininess:1});
    this.mat.pineNeedles=this._material('#ffffff',{side:this.T.DoubleSide,vertexColors:this.T.VertexColors,shininess:2});
    this.mat.ginkgoSprigs=['#81924b','#beb64e','#dfc05b'].map(function(color){
      return this._material(color,{side:this.T.DoubleSide,vertexColors:this.T.VertexColors,shininess:1});
    },this);
    this._surfaceGrain(this.mat.ground,0);
    this._surfaceGrain(this.mat.ridgeStone,1);
    this._surfaceGrain(this.mat.ridgeMoss,1);
    this._surfaceGrain(this.mat.tree,2);
    this._surfaceGrain(this.mat.pillarRed,2);
    this._surfaceGrain(this.mat.wood,2);
    this._surfaceGrain(this.mat.hallFloor,5);
    this._surfaceGrain(this.mat.woodLight,5);
    this._surfaceGrain(this.mat.wallWarm,6);
    this.mat.tread=this._material('#988e7d',{shininess:9});
    this._surfaceGrain(this.mat.tread,4);
    const approach=this.mat.approachTread=this._material('#988e7d',{shininess:9,vertexColors:this.T.VertexColors});
    this.wetStone={value:0};
    const grain=this.mat.tread.onBeforeCompile;
    approach.onBeforeCompile=shader=>{
      grain(shader);
      shader.uniforms.wetStone=this.wetStone;
      shader.fragmentShader='uniform float wetStone;\n'+shader.fragmentShader
        .replace('#include <color_fragment>','') // Vertex colors carry the bevel mask.
        .replace('#include <envmap_fragment>',[
          '#include <envmap_fragment>',
          'if(wetStone>.0 && vColor.r>.001){',
          '  vec2 p=qingchengWorld.xz;',
          '  float filmPatch=smoothstep(.46,.82,terrainNoise(p*.94+vec2(3.7,-1.4)));',
          '  vec3 eye=normalize(vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]));',
          '  float sky=.52+.48*max(dot(reflect(-eye,vec3(0.,1.,0.)),normalize(vec3(-.6,.65,-.22))),0.);',
          '  float film=wetStone*filmPatch*vColor.r*vColor.g*sky;',
          '  outgoingLight+=vec3(.71,.88,.94)*film;',
          '}'
        ].join('\n'));
    };
    [this.mat.leaf,this.mat.leafLight,this.mat.leafDark].forEach(function(material){
      this._surfaceGrain(material,3);
    },this);
  };

  TempleWorld.prototype._flush = function () {
    LanternWorld._flush.call(this);
    this.viewSections.forEach(function(section){
      var start=this.scene.children.length;
      this.batches=section.batches;
      Object.values(this.batches).forEach(function(batch){
        var source=batch.material;
        batch.material=source.clone();
        batch.material.onBeforeCompile=source.onBeforeCompile;
        this.materials.push(batch.material);
        this._fadeSectionMaterial(batch.material,section.coverage);
      },this);
      LanternWorld._flush.call(this);
      section.meshes=this.scene.children.slice(start);
      if(section.tree) {
        section.bounds=new this.T.Box3();
        section.meshes.forEach(function(mesh){
          mesh.geometry.computeBoundingBox();
          section.bounds.union(mesh.geometry.boundingBox);
        });
      }
      section.batches=null;
    },this);
  };

  TempleWorld.prototype._viewSection = function (build,plaque,roomContents) {
    var outer=this.batches,offset=this.cameraObstacles.length;
    this.batches=Object.create(null);
    try {
      build();
      var room=this.buildViewRoom,boxes=roomContents?[]:this.cameraObstacles.slice(offset);
      var section={batches:this.batches,boxes:boxes,coverage:{value:1},meshes:[],room:room};
      if(room) {
        room.sections.push(section);
        boxes.forEach(function(box){room.volume.union(box);room.boxes.push(box);});
      }
      this.viewSections.push(section);
      if(plaque) this.plaqueSections[plaque]=section;
      return section;
    } finally { this.batches=outer; }
  };

  TempleWorld.prototype._withViewRoom = function (site,build) {
    var room={site:site,volume:new this.T.Box3(),boxes:[],sections:[],coverage:{value:1}};
    if(site.galleryWidth) {
      room.galleryRays=[[-.37,1.78],[0,1.78],[.37,1.78],[-.42,.88],[.42,.88]].map(([offset,height])=>
        new this.T.Ray(new this.T.Vector3(site.x+site.galleryWidth*offset,
          site.floor+height,site.z-site.depth/2+.53)));
    }
    var previous=this.buildViewRoom;
    this.buildViewRoom=room;
    try {
      room.contents=this._viewSection(build,null,true);
      this.cameraRooms.push(room);
    } finally { this.buildViewRoom=previous; }
  };

  TempleWorld.prototype._fadeSectionMaterial = function (material,coverage) {
    var prepare=material.onBeforeCompile;
    var shaderKey=typeof prepare==='function'?prepare.toString():'';
    function configure(shader,renderer) {
      if(typeof prepare==='function') prepare.call(this,shader,renderer);
      shader.uniforms.qingchengCoverage=coverage;
      shader.fragmentShader='uniform float qingchengCoverage;\n'+
        shader.fragmentShader.replace('#include <clipping_planes_fragment>', [
          '#include <clipping_planes_fragment>',
          'if(qingchengCoverage<.999) {',
          '  float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));',
          '  if(grain>=qingchengCoverage) discard;',
          '}'
        ].join('\n'));
    }
    // r108 keys custom programs by onBeforeCompile source. Retain the original shader's distinction.
    configure.toString=function(){return shaderKey+' QingchengSection';};
    material.onBeforeCompile=configure;
  };

  TempleWorld.prototype._surfaceGrain = function (material,kind) {
    material.onBeforeCompile = function (shader) {
      shader.uniforms.qingchengSurface = { value:kind };
      shader.vertexShader = 'varying vec3 qingchengWorld;\n' + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nqingchengWorld=(modelMatrix*vec4(transformed,1.0)).xyz;');
      var functions = [
        'varying vec3 qingchengWorld;',
        'uniform float qingchengSurface;',
        'float terrainHash(vec2 p) { vec3 h=fract(vec3(p.xyx)*.1031); h+=dot(h,h.yzx+33.33); return fract((h.x+h.y)*h.z); }',
        'float terrainNoise(vec2 p) { vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(terrainHash(i),terrainHash(i+vec2(1.,0.)),f.x),mix(terrainHash(i+vec2(0.,1.)),terrainHash(i+1.),f.x),f.y); }'
      ].join('\n');
      var detail = [
        '#include <color_fragment>',
        'vec3 p=qingchengWorld; vec2 q=p.xz;',
        'float clouds=terrainNoise(q*.65), specks=terrainNoise(q*11.);',
        'vec3 tint=mix(vec3(.56,.67,.62),vec3(1.14,1.10,.88),clouds)*mix(.82,1.15,specks);',
        'if(qingchengSurface>.5 && qingchengSurface<1.5) {',
        '  vec2 stone=vec2(p.x*.82+p.z*.51,p.y);',
        '  float split=terrainNoise(stone*vec2(1.9,7.));',
        '  float seam=smoothstep(.81,.94,fract(stone.y*3.9+terrainNoise(stone*1.3)*1.5));',
        '  tint=mix(vec3(.62,.66,.85),vec3(1.21,1.15,.91),split)-seam*.18;',
        '} else if(qingchengSurface>1.5 && qingchengSurface<2.5) {',
        '  float grain=terrainNoise(vec2(dot(q,vec2(.87,1.38))*17.+sin(p.y*2.7)*.7,p.y*1.75));',
        '  tint=mix(vec3(.55,.48,.47),vec3(1.18,1.12,.94),grain)*mix(.85,1.10,clouds);',
        '} else if(qingchengSurface>5.5) {',
        '  vec2 wall=vec2(dot(q,vec2(.91,.82)),p.y);',
        '  float lime=.68*terrainNoise(wall*2.6)+.32*terrainNoise(wall*16.);',
        '  tint=mix(vec3(.78,.77,.72),vec3(1.08,1.07,1.02),lime);',
        '} else if(qingchengSurface>4.5) {',
        '  float grain=terrainNoise(vec2(q.x*13.+sin(q.y*.72)*.7,q.y*.93));',
        '  tint=mix(vec3(.82,.79,.77),vec3(1.07,1.04,1.),grain);',
        '} else if(qingchengSurface>3.5) {',
        '  float worn=smoothstep(.24,.75,clouds); float fine=terrainNoise(q*43.);',
        '  tint=mix(vec3(.60,.69,.65),vec3(1.14,1.10,.97),worn)*mix(.83,1.12,fine);',
        '  float vein=abs(fract(p.x*.51+p.y*1.4+p.z*.37+terrainNoise(q*2.)*.22)-.5);',
        '  tint*=.83+.17*smoothstep(.0,.045,vein);',
        '} else if(qingchengSurface>2.5) {',
        '  vec2 crown=vec2(p.x+p.y*.63,p.z-p.y*.39);',
        '  float clustered=terrainNoise(crown*5.4);',
        '  tint=mix(vec3(.67,.76,.80),vec3(1.32,1.18,.80),clustered)*mix(.88,1.15,specks);',
        '}',
        'diffuseColor.rgb*=tint;'
      ].join('\n');
      shader.fragmentShader = functions+'\n'+shader.fragmentShader.replace('#include <color_fragment>',detail);
    };
  };

  TempleWorld.prototype._lighting = function () {
    LanternWorld._lighting.call(this);
    this.dynamicLights.forEach(function (light) { this.scene.remove(light); }, this);
    this.dynamicLights = [];
    this.sun.position.set(-11, 16, 9);
    this.sun.shadow.camera.left = this.sun.shadow.camera.bottom = -16;
    this.sun.shadow.camera.right = this.sun.shadow.camera.top = 16;
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.normalBias = .025;
    this.fill.position.set(8, 10, -12);
    var light = new this.T.PointLight('#ffe2b0', .75, 10, 1.6);
    light.position.set(-.7, 3.3 + HALL_RISE, -4.2);
    this.scene.add(light);
    this.dynamicLights.push(light);
  };

  TempleWorld.prototype.setTime = function () {
    this.time = 'dusk';
    this.scene.background.set('#d9eae4');
    this.scene.fog.color.set('#d3e5df');
    this.scene.fog.density = .020;
    this.hemi.color.set('#c8dee9').convertSRGBToLinear();
    this.hemi.groundColor.set('#9984ae').convertSRGBToLinear();
    this.hemi.intensity = 1.06;
    this.sun.color.set('#ffe0ac').convertSRGBToLinear();
    this.sun.intensity = 1.76;
    this.fill.color.set('#9bb5eb').convertSRGBToLinear();
    this.fill.intensity = .66;
    this.mat.windowSoft.emissiveIntensity = .22;
    this._notify(true);
  };

  TempleWorld.prototype.setWeather = function(kind) {
    this.weatherKind=kind;
    this.setTime();
    const wet=kind==='rain'||kind==='snow', gray=kind!=='sun';
    this.skyDome.visible=!gray;
    if(gray){
      this.scene.background.set(kind==='rain'?'#99afb3':'#c6cecb');
      this.scene.fog.color.copy(this.scene.background);
      this.scene.fog.density=kind==='fog'?.072:wet?.039:.027;
      this.sun.intensity=wet?.59:1.03;
      this.sun.color.set('#d3dfea').convertSRGBToLinear();
      this.hemi.intensity=1.15;
    }
    this.wetStone.value=kind==='rain'?1:0;
    this.mat.path.concat([this.mat.tread,this.mat.approachTread]).forEach(m=>{
      if(m.dryColor===undefined) m.dryColor=m.color.clone();
      m.color.copy(m.dryColor).multiplyScalar(kind==='rain'?.67:1);
      m.shininess=kind==='rain'?46:9;
    });
    if(wet&&!this.precipitation){
      const T=this.T, data=[];
      for(let i=0;i<320;i++){
        const x=((i*149)%323)/323*20-10,z=((i*101)%331)/331*20-10,y=((i*97)%337)/337*12;
        data.push(x,y,z,x+.032,y-.31,z);
      }
      const g=new T.BufferGeometry();
      g.addAttribute('position',new T.Float32BufferAttribute(data,3));
      const m=new T.ShaderMaterial({transparent:true,depthWrite:false,
        uniforms:{clock:{value:0},snow:{value:0},roofs:{value:this.rainRoofs},profiles:{value:this.rainRoofProfiles},
          shelter:{value:0},insideView:{value:new T.Vector4()}},
        vertexShader:'attribute float tail; uniform float clock; uniform float snow; varying vec3 worldPoint; void main(){vec3 p=position; p.y=mod(p.y+tail*.31-clock,12.)-tail*mix(.31,.06,snow); p.x+=snow*sin(p.y*.7+clock); worldPoint=(modelMatrix*vec4(p,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
        fragmentShader:`varying vec3 worldPoint; uniform vec4 roofs[${this.rainRoofs.length}]; uniform vec3 profiles[${this.rainRoofs.length}];
          uniform float shelter; uniform vec4 insideView;
          void main(){for(int i=0;i<${this.rainRoofs.length};i++){
            vec2 uv=abs((worldPoint.xz-roofs[i].xy)/roofs[i].zw);
            if(all(lessThan(uv,vec2(1.)))){
              vec3 p=profiles[i];float t=uv.y;
              float roofY=p.x+p.y*(1.-t)+.15*pow(t,5.)+p.z*pow(uv.x,5.)*t*t;
              if(worldPoint.y<roofY) discard;
            }
          }float behind=dot(worldPoint.xz-insideView.xy,insideView.zw);
          gl_FragColor=vec4(.82,.91,.96,.45*mix(1.,smoothstep(2.8,4.1,behind),shelter));}`});
      // Wrap each streak as a unit to keep its endpoints together.
      const tails=new T.Float32BufferAttribute(Array.from({length:data.length/3},(_,i)=>i%2),1);
      g.addAttribute('tail',tails);
      this.precipitation=new T.LineSegments(g,m);
      this.precipitation.frustumCulled=false;
      this.scene.add(this.precipitation);this.materials.push(m);this.geometries.push(g);
    }
    if(this.precipitation) this.precipitation.visible=wet;
    this.outsideFog=this.scene.fog.density;
  };

  TempleWorld.prototype._makeSky = function () {
    var T = this.T;
    var geo = new T.SphereBufferGeometry(145, 24, 12);
    var material = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vWorld;void main(){vWorld=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 vWorld;void main(){vec3 n=normalize(vWorld);float up=smoothstep(-.05,.67,n.y);vec3 c=mix(vec3(.84,.91,.89),vec3(.43,.71,.79),up);float h=pow(max(0.,dot(n,normalize(vec3(-.7,.55,.2)))),9.);gl_FragColor=vec4(mix(c,vec3(1.,.90,.70),h*.62),1.);}'
    });
    this.geometries.push(geo);
    this.materials.push(material);
    this.skyDome = new T.Mesh(geo, material);
    var dome = this.skyDome;
    dome.renderOrder = -10;
    this.scene.add(dome);
  };

  TempleWorld.prototype._buildVillage = function () {
    this._buildSurfaceMeshes();
    Grounds.build(this);
    this._buildRaisedMainHall();
    Annexes.build(this,ANNEXES);
    this._withViewRoom(READING_ROOM,()=>this._buildReadingRoom());
    this._buildWishTree();
    this._buildCourtyardGarden();
  };

  TempleWorld.prototype._buildRaisedMainHall = function () {
    var world = this;
    // The hall and its reusable altar are authored relative to the original floor datum.
    var hall = Object.create(world);
    hall._catchRain=(x,z,w,d,base,rise)=>world._catchRain(x,z,w,d,base+HALL_RISE,rise);
    hall._put = function (geometry, material, x, y, z, sx, sy, sz, rx, ry, rz) {
      world._put(geometry, material, x, y + HALL_RISE, z, sx, sy, sz, rx, ry, rz);
    };
    hall._beam = function (material, from, to, radius) {
      world._beam(material, [from[0], from[1] + HALL_RISE, from[2]], [to[0], to[1] + HALL_RISE, to[2]], radius);
    };
    hall._cameraBox = function (x, y, z, w, h, d) { world._cameraBox(x, y + HALL_RISE, z, w, h, d); };
    hall._viewSection = world._viewSection.bind(world);
    this._withViewRoom(MAIN_HALL,()=>{
      this._box(this.mat.stoneDark,0,.712,-5.17,11.45,.55,6.75);
      hall._buildMainHall();
      this._viewSection(() => Sanqing.build(hall));
    });
    this.tableTop = hall.tableTop + HALL_RISE;
    for (var i = 0; i < STAIR_COUNT; i++) {
      var top = .44 + (i + 1) * STAIR_RISE;
      const z=STAIR_FRONT-(i+.5)*STAIR_RUN;
      const joints=[-2.14,-.70+.21*Math.sin(i*2),.83+.19*Math.cos(i),2.14];
      for(let j=1;j<joints.length;j++){
        const x=(joints[j-1]+joints[j])/2,w=joints[j]-joints[j-1]-.012;
        this._box(this.mat.tread,x,top-.122,z,w,.237,STAIR_RUN+.008);
        this._put(this.geo.box,this.mat.tread,x,top-.026,z+STAIR_RUN*.48,w-.012,.042,.050,-.21,0,0);
      }
    }
    // The wings of the raised plinth keep walkers on the treads.
    [-1,1].forEach(function (side) {
      this._rectCollider(side*4.03,-1.73,3.65,.49,true);
      this._box(this.mat.stoneDark,side*2.22,.88,-.76,.18,.33,2.38);
      this._rectCollider(side*2.22,-.76,.17,2.38,false);
    },this);
  };

  TempleWorld.prototype._buildSurfaceMeshes = function () {
    var T=this.T;
    this.flagShapes=[];
    for (var index=0; index<3; index++) {
      var inset=.04+index*.019, shape=new T.Shape();
      var contour=[[-.5+inset,-.5], [.40,-.50], [.50,-.35], [.50,.39], [.41,.50], [-.37,.50], [-.50,.35], [-.50,-.31]];
      contour.forEach(function(p,i){shape[i?'lineTo':'moveTo'](p[0],p[1]);});
      shape.closePath();
      var flag=new T.ExtrudeGeometry(shape,{depth:.88,bevelEnabled:true,bevelSize:.016,bevelThickness:.045,bevelSegments:1,steps:1});
      flag.translate(0,0,-.44);
      flag.rotateX(-PI/2);
      this.geometries.push(flag);
      this.flagShapes.push(flag);
    }
    this.crown=new T.IcosahedronGeometry(1,1);
    this.crownLow=new T.IcosahedronGeometry(1,0);
    [this.crown,this.crownLow].forEach(function(crown){
      crown.vertices.forEach(function(v){
        var factor=1+.105*Math.sin(v.x*4.5+v.y*5+v.z*6)+.065*Math.sin(v.x*9-v.z*5);
        v.multiplyScalar(factor);
      });
      crown.computeFaceNormals();
      crown.computeVertexNormals();
      this.geometries.push(crown);
    },this);
    this.branchShape = new T.CylinderGeometry(.62,1,1,7,2);
    this.geometries.push(this.branchShape);
    this.leafSprigs={leaves:this._sprigShape(false),needles:this._sprigShape(true),ginkgo:this._ginkgoSprig()};
    this.pineSprays=[this._pineSpray(0),this._pineSpray(1),this._pineSpray(2)];
  };

  TempleWorld.prototype._ginkgoSprig = function () {
    var T=this.T,geometry=new T.Geometry();
    // Leaves open radially from short spur stems. Two lobes, a central cleft and
    // alternating folds remain legible on both sides of the opaque blade.
    for(var i=0;i<7;i++) {
      var t=i/6, angle=i*2.40,axis=new T.Vector3(Math.cos(angle),.45+.46*Math.sin(i*1.9),Math.sin(angle)).normalize();
      var across=new T.Vector3(-axis.z,.22*Math.cos(i*2.1),axis.x).normalize();
      var bud=new T.Vector3(t*.67-.31,t*.26-.11,.027*Math.sin(i*1.7));
      var base=bud.clone().addScaledVector(axis,.10), off=geometry.vertices.length;
      geometry.vertices.push(bud.clone().addScaledVector(across,-.012),bud.clone().addScaledVector(across,.012),base);
      geometry.faces.push(new T.Face3(off,off+1,off+2));
      var radius=.21+.037*Math.cos(i*2.7);
      for(var j=0;j<=8;j++) {
        var phi=(j/8-.5)*2.57, r=radius*(j===4?.77:j%2?.97:1);
        var edge=base.clone().addScaledVector(axis,Math.cos(phi)*r).addScaledVector(across,Math.sin(phi)*r);
        edge.y+=.058*Math.cos(phi*1.6)+(j%2?.011:-.008);
        geometry.vertices.push(edge);
        if(j){
          var face=new T.Face3(off+2,off+2+j,off+3+j);
          face.vertexColors=[new T.Color(.62,.69,.48),new T.Color(.94,.97,.78),new T.Color(1,.98,.82)];
          geometry.faces.push(face);
        }
      }
    }
    geometry.computeFaceNormals();
    geometry.computeVertexNormals();
    this.geometries.push(geometry);
    return geometry;
  };

  TempleWorld.prototype._pineSpray = function (variant) {
    var T=this.T,g=new T.Geometry();
    var colors=['#294e41','#376649','#518058','#799459','#9cab73'].map(c=>new T.Color(c).convertSRGBToLinear());
    // Each tuft has its own axis and an open, tapered tip. Slightly widened
    // groups of needles keep their silhouette below the individual-needle pixel scale.
    for(var i=0;i<12;i++){
      var u=i/11, turn=i*2.40+variant*.96;
      var stem=new T.Vector3(.12*Math.sin(u*3+variant),.17*u*u,u*1.18-.47);
      var len=(.40+.13*Math.sin(i*1.37+variant))*(1-.37*u);
      for(var j=0;j<7;j++){
        var a=turn+j*.90, tip=stem.clone().add(new T.Vector3(Math.cos(a)*len,.11+Math.sin(a)*len*.78,.28+.14*Math.sin(i+j)));
        var outer=i>=9,shoulder=stem.clone().lerp(tip,outer?.36:.20),width=.065+.022*(1-u);
        var ix=g.vertices.length;
        var cross=new T.Vector3(-Math.sin(a)*width,Math.cos(a)*width,-.027);
        var dark=colors[(i+variant)%2],mid=colors[1+(i+j+variant)%3],light=colors[2+(i+variant)%3];
        g.vertices.push(shoulder.clone().add(cross),tip,shoulder.clone().sub(cross));
        var blade=new T.Face3(ix,ix+1,ix+2);
        blade.vertexColors=[mid,light,dark];g.faces.push(blade);
        if(outer){
          g.vertices.push(stem);
          var heel=new T.Face3(ix+2,ix+3,ix);
          heel.vertexColors=[dark,dark,mid];g.faces.push(heel);
        }
      }
    }
    g.computeFaceNormals();g.computeVertexNormals();this.geometries.push(g);return g;
  };

  TempleWorld.prototype._sprigShape = function (needles) {
    var T=this.T,geometry=new T.Geometry(),count=needles?14:9;
    for(var i=0;i<count;i++) {
      var height=i/(count-1), side=i%2?1:-1;
      var length=(needles?.43:.34)*(1-height*.64), width=length*(needles?.16:.41);
      var off=geometry.vertices.length;
      var x=height*.75-.32, y=height*.47-.25, z=Math.sin(i*1.7)*.092;
      geometry.vertices.push(new T.Vector3(x,y,z),new T.Vector3(x+length*.32,y-width*.74,z+side*length*.32),
        new T.Vector3(x+length*.65,y-width*.48,z+side*length*.63),new T.Vector3(x+length,y+length*.16,z+side*length),
        new T.Vector3(x+length*.69,y+width*.94,z+side*length*.68),new T.Vector3(x+length*.34,y+width*.79,z+side*length*.33),
        new T.Vector3(x+length*.51,y+.022,z+side*length*.49));
      for(var edge=0;edge<6;edge++) geometry.faces.push(new T.Face3(off+edge,off+(edge+1)%6,off+6));
      if(i<count-1) {
        var branch=geometry.vertices.length, next=(i+1)/(count-1);
        geometry.vertices.push(new T.Vector3(x,y-.012,z),new T.Vector3(x,y+.012,z),
          new T.Vector3(next*.75-.32,next*.47-.25,Math.sin((i+1)*1.7)*.092));
        geometry.faces.push(new T.Face3(branch,branch+1,branch+2));
      }
    }
    geometry.computeFaceNormals();
    geometry.computeVertexNormals();
    this.geometries.push(geometry);
    return geometry;
  };

  TempleWorld.prototype._canopy = function (material,x,y,z,w,h,d,rotation,lowDetail) {
    this._put(lowDetail?this.crownLow:this.crown,material,x,y,z,w,h,d,0,rotation,0);
  };

  TempleWorld.prototype._taperedWood = function (from,to,radius) {
    var T=this.T;
    var a=new T.Vector3(from[0],from[1],from[2]);
    var b=new T.Vector3(to[0],to[1],to[2]), delta=b.clone().sub(a);
    var length=delta.length(), center=a.add(b).multiplyScalar(.5);
    var turn=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
    var rotation=new T.Euler().setFromQuaternion(turn);
    this._put(this.branchShape,this.mat.tree,center.x,center.y,center.z,radius,length,radius,rotation.x,rotation.y,rotation.z);
  };

  TempleWorld.prototype._plantViewTree = function (x,y,z,size,detail,species,footing) {
    var section=this._viewSection(()=>{
      this._rootedTreeAt(x,y,z,size,detail,species,footing);
      this._cameraBox(x,y+2.6*size,z,.55*size,5.2*size,.54*size);
    });
    section.tree=true;
    return section;
  };

  TempleWorld.prototype._pineRootBed = function (x,z,size,footing) {
    const T=this.T, bed=new T.Geometry(), sides=15;
    const tones=[], shade=[.43,.60,.88,1];
    const rings=[.12,.38,.72,1.13], lift=[.12,.11,.045,-.11];
    for(let r=0;r<rings.length;r++) for(let j=0;j<sides;j++) {
      const a=j*2*PI/sides, radius=rings[r]*size*(1+.17*Math.cos(3*a+x)+.11*Math.sin(5*a+z));
      const px=x+radius*Math.cos(a),pz=z+radius*Math.sin(a)*.91;
      bed.vertices.push(new T.Vector3(px,this._heightAt(px,pz)+lift[r]*size,pz));
      tones.push(Grounds.terrainPigment(T,px,pz).multiplyScalar(shade[r]));
    }
    footing.buryRim(bed.vertices.slice(-sides),.11*size);
    for(let r=1;r<rings.length;r++) for(let j=0;j<sides;j++){
      const inner=(r-1)*sides+j,next=(r-1)*sides+(j+1)%sides,outer=inner+sides;
      bed.faces.push(new T.Face3(inner,next,outer,undefined,[tones[inner],tones[next],tones[outer]]),
        new T.Face3(outer,next,next+sides,undefined,[tones[outer],tones[next],tones[next+sides]]));
    }
    bed.computeFaceNormals();bed.computeVertexNormals();this._put(bed,this.mat.ground,0,0,0);bed.dispose();
  };

  TempleWorld.prototype._rootedTreeAt = function (x,y,z,size,detail,species,footing) {
    var nearPine=species==='pathPine', form=nearPine?TREE_FORMS.pine:TREE_FORMS[species]||TREE_FORMS.broadleaf;
    const ravineCrown=!detail&&x>5&&z<-20;
    const ravineSprig=species==='broadleaf'?this.leafSprigs.leaves:this.leafSprigs.needles;
    var random=this.random,m=this.mat,h=form.height*size,lean=(random()-.5)*form.lean*size;
    var lower=[x,y-.13,z], fork=[x+lean*.48,y+h*.42,z+.14*size], upper=[x+lean,y+h*.91,z-.19*size];
    if(detail) this._cameraBox(x,y+h*.44,z,.75*size,h*.88,.73*size);
    var trunk;
    if(nearPine) {
      var T=this.T, bend=(x<0?-1:1)*size;
      this._pineRootBed(x,z,size,footing);
      trunk=Ginkgo.sweep(this,[new T.Vector3(x,y-.53*size,z),new T.Vector3(x-.21*bend,y+.16*h,z+.12*size),
        new T.Vector3(x+.18*bend,y+.36*h,z-.14*size),new T.Vector3(x+.55*bend,y+.53*h,z+.02*size),
        new T.Vector3(x+.43*bend,y+.73*h,z+.21*size),new T.Vector3(x+1.01*bend,y+.94*h,z-.05*size)],
        .29*size,.03*size,9,21,m.pineBark);
    } else {
      this._taperedWood(lower,fork,.25*size);
      this._taperedWood(fork,upper,.163*size);
    }
    if(detail) for(var root=0;root<5;root++) {
      var a=root*2.39,rx=x+Math.sin(a)*size*.77,rz=z+Math.cos(a)*size*.77;
      if(nearPine) {
        rx=x+(rx-x)*1.22;rz=z+(rz-z)*1.22;
        var midX=x+(rx-x)*.54+.10*Math.cos(a),midZ=z+(rz-z)*.56;
        var rootEnd=Math.min(this._heightAt(rx,rz)-.16,footing.heightAt(rx,rz)-.04);
        Ginkgo.sweep(this,[new T.Vector3(x,y+.32*size,z),new T.Vector3(midX,this._heightAt(midX,midZ)+.09,midZ),
          new T.Vector3(rx,rootEnd,rz)],.17*size,.012,7,7,m.pineBark);
      }
      else this._taperedWood([x,y+.38*size,z],[rx,this._heightAt(rx,rz)-.11,rz],.13*size);
    }
    var arms=detail?form.arms:5;
    var palette=[m.leafDark,m.leaf,m.leafLight];
    for(var i=0;i<arms;i++) {
      var angle=i*2.40+random()*.25,layer=i/(arms-1);
      var spread=form.spread*(1-layer*(species==='cedar'?.74:.38))*size;
      var rootY=y+h*(.40+form.tiers*layer), bx=x+lean*.63+Math.sin(angle)*spread,bz=z+Math.cos(angle)*spread;
      var tipY=y+h*(.55+form.tiers*layer)+(random()-.5)*.58*size;
      var joint=[x+lean*.42+Math.sin(angle)*spread*.57,rootY+.46*size,z+Math.cos(angle)*spread*.54];
      if(nearPine) {
        var origin=trunk.getPointAt(.38+layer*.57),reach=spread*(1.45-layer*.69)*(.92+.14*Math.sin(i*3.7+x));
        bx=origin.x+Math.sin(angle)*reach;bz=origin.z+Math.cos(angle)*reach;
        tipY=origin.y+size*(.22+.49*Math.cos(angle*1.5));
        var elbow=new T.Vector3(origin.x+(bx-origin.x)*.53,tipY-.31*size,origin.z+(bz-origin.z)*.53);
        Ginkgo.sweep(this,[origin,elbow,new T.Vector3(bx,tipY,bz)],(.122-layer*.068)*size,.032*size,6,7,m.pineBark);
      }else{
        this._taperedWood([x+lean*.47,rootY,z],joint,.095*(1-layer*.43)*size);
        this._taperedWood(joint,[bx,tipY,bz],.062*size);
      }
      var clumps=detail?3:2;
      for(var j=0;j<clumps;j++) {
        var turn=angle+j*2.42, radius=(j===0?0:.57+random()*.25)*size;
        var cx=bx+Math.sin(turn)*radius, cz=bz+Math.cos(turn)*radius;
        var cy=tipY+(.11+(j%3)*.23)*size;
        var clump=(j===0?form.crown:form.crown*.62+random()*.16)*size;
        if(nearPine && j) {
          Ginkgo.sweep(this,[elbow,new T.Vector3(bx+(cx-bx)*.63,tipY-.05*size,bz+(cz-bz)*.66),
            new T.Vector3(cx,cy,cz)],.048*size,.009,5,5,m.tree);
        }else if(ravineCrown){
          // Trees directly across the lookout are seen edge-on. Give each
          // branch two forked sprays and a smaller core instead of a solid pad.
          this._canopy(palette[(i+j)%3],cx,cy,cz,clump*.55,clump*.26,clump*.44,turn,true);
          for(let spur=0;spur<3;spur++){
            const a=turn+spur*2.25,h=cy+(.12+.17*spur)*size;
            const tx=cx+Math.sin(a)*clump*.85,tz=cz+Math.cos(a)*clump*.85;
            this._taperedWood([cx,cy,cz],[tx,h,tz],.034*size);
            const foliage=m.forestSprigs[(species==='broadleaf'?0:3)+(i+spur)%2];
            this._put(ravineSprig,foliage,tx,h,tz,size*.96,size*.91,size*1.16,-.52,a,.27);
          }
        }else if(!nearPine && (!detail || species==='broadleaf' || j===0)){
          const scale=detail?(species==='broadleaf'?.71:.68):1;
          this._canopy(palette[(i+j)%3],cx,cy,cz,clump*scale,form.flat*clump*scale,clump*.85*scale,turn,!detail);
        }
        if(j===0) this._cameraBox(cx,cy,cz,clump*2.8,clump*1.7,clump*2.8);
        if(detail) for(var edge=0;edge<4;edge++) {
          var spray=turn+edge*1.54+random()*.38;
          var leafSize=(.48+random()*.32)*size;
          var offset=clump*(.54+random()*.27);
          var shades=species==='broadleaf'?0:3;
          var material=m.forestSprigs[shades+(i+j+edge)%(shades?2:3)];
          var lift=(random()-.25)*clump*.7, pitch=.32+random()*.5, roll=-.32+random()*.72;
          var needles=nearPine||species==='pine'||species==='cedar';
          var geometry=needles?this.pineSprays[(i+j+edge)%3]:this.leafSprigs[form.sprig];
          this._put(geometry,needles?m.pineNeedles:material,cx+Math.sin(spray)*offset,cy+lift,
            cz+Math.cos(spray)*offset,leafSize,leafSize,leafSize,needles?-pitch:pitch,spray,roll);
        }
      }
    }
    if(nearPine) {
      var leader=trunk.getPointAt(1);
      for(var tip=0;tip<4;tip++) this._put(this.pineSprays[tip%3],m.pineNeedles,leader.x,leader.y,leader.z,
        size*.64,size*.67,size*.68,-.86,tip*2.29,tip*.15);
    } else if(ravineCrown){
      for(let i=0;i<4;i++)this._put(ravineSprig,m.forestSprigs[species==='broadleaf'?1:3],
        upper[0],upper[1],upper[2],size,size,size,-.6,i*2.39,.31);
    } else this._canopy(m.leafLight,upper[0],upper[1],upper[2],form.crown*size,.36*size,.51*size,lean,!detail);
  };

  TempleWorld.prototype._buildCourtyardGarden = function () {
    // A shallow stone runnel carries water away from the reading-room eave.
    for(let i=0;i<8;i++){
      const x=-7.30+i*.48;
      this._box(this.mat.stoneDark,x,.450,1.80,.465,.024,.20);
      for(const side of [-1,1])this._box(this.mat.ridgeStone,x,.476,1.80+side*.11,.462,.046,.052);
    }
    this._foundationPlants(-5.78,-7.87,-5.78,-2.63,.44,-1);
    this._foundationPlants(5.78,-7.87,5.78,-2.63,.44,1);
    ANNEXES.forEach(function(site) {
      if(site.openAir) return;
      var end=site.z+site.depth/2;
      var side=site.x<0?1:-1;
      var x=site.x+side*(site.width/2+.19);
      this._foundationPlants(x,site.z-site.depth/2+.28,x,end-.25,site.floor,side);
      this._foundationPlants(site.x-site.width*.47,end+.27,site.x-site.width*.28,end+.27,site.floor,-1);
      this._foundationPlants(site.x+site.width*.28,end+.27,site.x+site.width*.47,end+.27,site.floor,1);
    },this);
  };

  TempleWorld.prototype._foundationPlants = function (x,z,endX,endZ,floor,side) {
    var m=this.mat, random=this.random, length=Math.hypot(endX-x,endZ-z);
    var count=Math.max(2,Math.round(length/.44));
    for(var i=0;i<count;i++) {
      var t=(i+.23)/count, px=lerp(x,endX,t), pz=lerp(z,endZ,t);
      var spread=.15+random()*.22;
      this._put(this.geo.rock,m.soil,px,floor-.017,pz,.32,.068,.42,0,random()*PI,0);
      this._put(this.geo.rock,i%3?m.moss:m.ridgeMoss,px+side*.16,floor+.016,pz,.23,.038,.36,0,random()*PI,0);
      if(i%4===0) this._put(this.geo.rock,m.ridgeStone,px+side*.22,floor+.035,pz,.21,.17,.17,0,random()*PI,0);
      for(var leaf=0;leaf<5;leaf++) {
        var a=leaf*2.40+random()*.29;
        var tx=px+Math.sin(a)*spread, tz=pz+Math.cos(a)*spread;
        var eye=floor+.19+random()*.19;
        this._beam(m.mossLight,[px,floor-.018,pz],[tx,eye,tz],.011);
        this._put(this.geo.leaf,leaf%2?m.fern:m.bambooLeaf,lerp(px,tx,.80),eye-.028,lerp(pz,tz,.80),
          .20+spread*.34,.21+spread*.42,1,-PI*.26,0,a);
      }
    }
  };

  TempleWorld.prototype._buildMainHall = function () {
    var m=this.mat, width=MAIN_HALL.width, depth=MAIN_HALL.depth, center=MAIN_HALL.z;
    var front=MAIN_HALL.front,rear=MAIN_HALL.rear;
    this._box(m.stoneDark,0,.60,center,width+.42,.30,depth+.38);
    this._box(m.stoneLight,0,.756,center,width+.58,.12,depth+.53);
    for(var p=-8;p<=8;p++) this._box(m.hallFloor,p*.65,.799,center,.642,.046,depth-.18);
    this._rectCollider(-3.22,-1.66,2.15,.5,true);
    this._rectCollider(3.22,-1.66,2.15,.5,true);
    [-1,1].forEach(function (side) {
      var x=side*width/2;
      this._viewSection(() => {
      this._box(m.wallWarm,x,2.67,center,.25,3.7,depth);
      this._rectCollider(x,center,.25,depth,true);
      this._cameraBox(x,2.67,center,.29,3.75,depth);
      this._box(m.hallDark,x-side*.14,1.24,center,.055,.8,depth-.18);
      // A recessed paper-light bay faces the table on each side of the shrine.
      for(let bay=-1;bay<=1;bay++){
        const z=center+bay*1.72,inner=x-side*.17;
        this._box(m.woodDark,inner,2.50,z,.12,1.62,1.44);
        this._box(m.windowSoft,inner-side*.075,2.50,z,.042,1.44,1.28);
        for(let mullion=-2;mullion<=2;mullion++)
          this._box(m.wood,inner-side*.11,2.50,z+mullion*.225,.045,1.42,.032);
        for(const h of [1.96,2.12,2.87,3.04])
          this._box(m.wood,inner-side*.12,h,z,.052,.033,1.30);
        this._box(m.woodDark,inner-side*.08,1.65,z,.27,.09,1.57);
      }
      });
      this._viewSection(() => {
      this._screen(side*3.87,front,1.98,2.70,2.20,true);
      this._rectCollider(side*3.28,front,1.55,.23,true);
      this._cameraBox(side*3.26,2.51,front,1.82,2.73,.27);
      this._roofBrackets(side*2.2,3.65,front);
      [3.50,5.05].forEach(function (span) {
        var pillarX=side*span;
        this._post(m.stoneDark,pillarX,.94,front+.19,.305,.24);
        this._post(m.stoneLight,pillarX,2.35,front+.19,.165,2.8);
        this._circleCollider(pillarX,front+.19,.22);
      },this);
      });
    }, this);
    this._viewSection(() => {
    this._box(m.wallWarm,0,2.66,rear,width,3.70,.26);
    this._rectCollider(0,rear,width,.27,true);
    this._cameraBox(0,2.6,rear,width,3.9,.30);
    this._box(m.hallDark,0,1.3,rear+.17,width,.88,.09);
    for(var frame=-1;frame<=1;frame++) this._screen(frame*2.35,rear+.19,1.96,2.28,2.25,false);
    });
    // The roof brings its cross-beams with it. Pillar banks can clear independently.
    [-1,1].forEach(function(side){
      this._viewSection(()=>{
        for(var index=0;index<3;index++) {
          var px=side*2.16,pz=front-index*2.43;
          this._post(m.stoneDark,px,.945,pz,.32,.25);
          this._post(m.stoneLight,px,1.08,pz,.29,.095);
          this._post(index===0?m.stoneLight:m.pillarRed,px,2.47,pz,.145,2.85);
          this._circleCollider(px,pz,.18);
          this._cameraBox(px,2.44,pz,.34,3.20,.34);
          this._box(m.woodDark,px,3.75,pz,.46,.21,.46);
        }
      });
    },this);
    this._viewSection(() => {
    for(var i=0;i<3;i++) {
      var beamZ=front-i*2.43;
      this._box(m.woodDark,0,3.98,beamZ,width+.3,.32,.27);
      this._box(m.wood,i===0?0:.13,3.76,beamZ+.04,4.56,.17,.24);
    }
    for(var rafter=-4;rafter<=4;rafter++) this._box(m.wood,rafter*.91,4.18,center,.15,.16,depth+.85);
    this._box(m.woodDark,0,4.35,center,width-.35,.14,depth-.07);
    this._foldRoof(0,4.39,center,width+1.4,depth+1.55,1.33);
    this._foldRoof(0,5.30,center,width*.76,3.75,1.18);
    this._ridgeCourse(0,6.48,center,width*.76);
    for(let i=-5;i<=5;i++) this._roofBrackets(i*.98,3.92,front+.12);
    this._box(m.woodDark,0,5.40,center,width*.68,.57,2.85);
    this._cameraBox(0,4.22,center,width+1.6,1.1,depth+1.7);
    this._cameraBox(0,5.85,center,width+.6,1.7,depth-.45);
    for (var end=-1; end<=1; end+=2) {
      var roofX=end*(width+1.4)/2;
      this._beam(m.roof,[roofX-end*.63,4.55,front+.76],[roofX,4.67,front+.76],.10);
      this._beam(m.roofEdge,[roofX,4.67,front+.76],[roofX+end*.27,4.91,front+.66],.063);
    }
    this._box(m.woodDark,0,3.68,front+.21,2.2,.61,.16);
    this._box(m.brass,0,3.68,front+.30,2.06,.52,.04);
    this._box(m.hallDark,0,3.68,front+.325,1.96,.44,.04);
    },'sanqing').hideInside=true;
    this._table(DRAW_TABLE.x,DRAW_TABLE.z,HALL_FLOOR,2.6);
    this.tableTop=HALL_FLOOR+.83;
    this._box(m.cloth,0,this.tableTop+.008,DRAW_TABLE.z,1.46,.012,.83);
    this._box(m.cloth,0,this.tableTop-.18,DRAW_TABLE.z+.46,1.46,.35,.019);
    // Woven selvage and a turned-in hem frame the casting surface.
    this._box(m.woodLight,0,this.tableTop-.326,DRAW_TABLE.z+.472,1.43,.023,.011);
    for(const x of [-.64,.64]){
      this._box(m.woodLight,x,this.tableTop+.018,DRAW_TABLE.z,.026,.007,.82);
      this._box(m.woodLight,x,this.tableTop-.154,DRAW_TABLE.z+.472,.026,.31,.011);
    }
    for(const side of [-1,1]){
      const x=side*1.10,z=DRAW_TABLE.z-.19;
      this._post(m.brass,x,this.tableTop+.034,z,.113,.068);
      this._post(m.brass,x,this.tableTop+.135,z,.035,.15);
      this._post(m.brass,x,this.tableTop+.22,z,.085,.028);
      this._post(m.red,x,this.tableTop+.34,z,.043,.22);
      this._ball(m.warmPaper,x,this.tableTop+.48,z,.023,.055,.023);
      for(let j=0;j<4;j++)this._box(m.brass,side*(.69-j*.082),this.tableTop-.39,DRAW_TABLE.z+.46,.013,.071,.014);
    }
    for(var lamp=-1;lamp<=1;lamp+=2) this._hangingLamp(lamp*1.75,3.10,-6.75);
  };

  TempleWorld.prototype._ridgeCourse = function(x,y,z,width) {
    const m=this.mat;
    this._box(m.roof,x,y+.19,z,width+.12,.20,.26);
    this._box(m.roofEdge,x,y+.245,z,width+.13,.043,.32);
    for(let i=0,n=Math.ceil(width/.45);i<n;i++){
      this._box(m.ridgeStone,x-width/2+(i+.5)*width/n,y+.32,z,width/n-.014,.10,.31);
    }
    for(const side of [-1,1]){
      const end=x+side*width/2;
      this._beam(m.roof,[end-side*.46,y+.32,z],[end,y+.48,z],.12);
      this._beam(m.ridgeStone,[end,y+.48,z],[end+side*.16,y+.78,z],.072);
    }
  };

  // Build the rain catchments from the same eave footprints used by the meshes.
  TempleWorld.prototype._catchRain = function(x,z,w,d,base,rise,cornerLift=0) {
    this.rainRoofs.push(new this.T.Vector4(x,z,w/2,d/2));
    this.rainRoofProfiles.push(new this.T.Vector3(base,rise,cornerLift));
  };

  TempleWorld.prototype._foldRoof = function(x,y,z,w,d,rise) {
    const T=this.T,m=this.mat,half=d/2,count=Math.max(4,Math.round(w/.32));
    const caps=new T.Geometry(),pan=new T.Geometry(),pitch=w/count;
    const level=t=>rise*(1-t)+.15*Math.pow(t,5);
    const band=(geo,a,b,reverse)=>{
      for(let k=0;k<a.length-1;k++){
        const [u,v]=reverse?[b,a]:[a,b];
        geo.faces.push(new T.Face3(u[k],v[k],u[k+1]),new T.Face3(u[k+1],v[k],v[k+1]));
      }
    };
    this._catchRain(x,z,w,d,y,rise);
    for(const side of [-1,1]){
      for(let i=0;i<count;i++){
        const left=-w/2+i*pitch,cap=left+.056;
        let lastPan,lastCap;
        for(const t of [0,.34,.68,.86,1]){
          const row=(g,points)=>points.map(([dx,lift])=>g.vertices.push(new T.Vector3(left+dx,level(t)+lift,side*t*half))-1);
          const p=row(pan,[[0,.014],[pitch*.55,-.038],[pitch,.014]]);
          const c=row(caps,[[0,.026],[.021,.073],[.055,.084],[.089,.073],[.11,.026]]);
          if(lastPan){band(pan,lastPan,p,side<0);band(caps,lastCap,c,side<0);}
          lastPan=p;lastCap=c;
        }
        // A short projecting lip casts its own shadow against the recessed fascia.
        const f=caps.vertices.push(new T.Vector3(cap,level(1)+.023,side*half))-1;
        for(let k=0;k<4;k++)caps.faces.push(side>0?new T.Face3(lastCap[k+1],lastCap[k],f):new T.Face3(lastCap[k],lastCap[k+1],f));
        if(i%2===0)this._box(m.wood,x+cap,y+.053,z+side*(half-.26),.106,.11,.44);
      }
      this._box(m.woodDark,x,y+.016,z+side*(half-.19),w+.018,.18,.145);
      this._box(m.wood,x,y-.066,z+side*(half-.24),w+.04,.046,.17);
    }
    for(const [g,mat] of [[pan,m.roof],[caps,m.roofEdge]]){
      g.computeFaceNormals();this._put(g,mat,x,y,z);g.dispose();
    }
    this._box(m.roofEdge,x,y+rise+.078,z,w+.16,.16,.21);
  };

  TempleWorld.prototype._roofBrackets = function (x,y,z) {
    var m=this.mat;
    this._box(m.woodDark,x,y,z,.53,.17,.57);
    this._beam(m.wood,[x,y-.20,z],[x,y+.42,z+.53],.075);
    this._box(m.wood,x,y+.43,z+.43,.64,.14,.42);
  };

  TempleWorld.prototype._screen = function (x,z,y,w,h,paper) {
    var m=this.mat;
    this._box(m.woodDark,x,y,z,w,h,.18);
    this._box(paper?m.windowSoft:m.panelTeal,x,y+.16,z+.105,w-.21,h-.50,.025);
    this._box(m.wood,x,y-h*.33,z+.12,w-.18,h*.22,.045);
    for(var slat=-3;slat<=3;slat++) this._box(m.wood,x+slat*w*.118,y+.16,z+.128,.038,h-.48,.038);
    for(var row=-2;row<=2;row++) this._box(m.wood,x,y+.16+row*.24,z+.138,w-.18,.042,.035);
  };

  TempleWorld.prototype._hangingLamp = function (x,y,z) {
    var m=this.mat;
    this._beam(m.woodDark,[x,4.30,z],[x,y+.29,z],.023);
    this._post(m.warmPaper,x,y,z,.18,.40);
    this._post(m.brass,x,y+.215,z,.21,.05);
    this._post(m.brass,x,y-.215,z,.20,.055);
    this._beam(m.brass,[x,y-.24,z],[x,y-.39,z],.019);
  };

  TempleWorld.prototype._table = function (x,z,y,w) {
    var m=this.mat;
    this._box(m.woodLight,x,y+.76,z,w,.14,.90);
    this._box(m.woodDark,x,y+.63,z,w-.10,.13,.77);
    for(var leg=-1;leg<=1;leg+=2) for(var side=-1;side<=1;side+=2) {
      this._box(m.wood,x+leg*(w/2-.16),y+.33,z+side*.32,.124,.66,.127);
    }
    this._rectCollider(x,z,w,.89,false);
  };

  TempleWorld.prototype._buildReadingRoom = function () {
    var m=this.mat, x=READING_ROOM.x, z=READING_ROOM.z;
    this._box(m.stoneDark,x,.44,z,4.75,.24,3.55);
    this._box(m.wood,x,.57,z,4.60,.07,3.38);
    this._viewSection(() => {
    this._box(m.wallWarm,x,1.96,-1.70,4.45,2.75,.18);
    this._rectCollider(x,-1.7,4.45,.19,true);
    this._cameraBox(x,1.98,-1.7,4.45,2.75,.2);
    });
    for(var side=-1;side<=1;side+=2) {
      var px=x+side*2.12;
      for(var end=-1;end<=1;end+=2) {
        this._post(m.wood,px,1.84,z+end*1.45,.11,2.58);
        this._post(m.stoneDark,px,.56,z+end*1.45,.17,.24);
        this._circleCollider(px,z+end*1.45,.13);
      }
    }
    this._viewSection(() => {
    this._foldRoof(x,3.22,z,4.95,3.89,.91);
    this._cameraBox(x,3.62,z,5.05,.95,4.0);
    this._box(m.woodDark,x,3.10,1.39,4.5,.17,.26);
    this._box(m.woodDark,x,2.77,1.53,1.68,.46,.12);
    },'reading').hideInside=true;
    this._table(-5.1,-.10,.61,2.24);
    this._box(m.cloth,-5.1,1.45,-.09,.93,.028,.71);
    for(var book=0;book<4;book++) this._box(book%2?m.panelTeal:m.stoneLight,-5.67,1.455+book*.056,-.11,.34,.049,.46,book*.05);
    this._box(m.warmPaper,-4.96,1.47,.03,.41,.018,.32,.17);
    // A shallow inkstone, brush rest and two tied scrolls beside the reader's sheets.
    this._box(m.hallDark,-4.44,1.467,-.22,.24,.042,.17,-.12);
    this._ball(m.woodDark,-4.44,1.49,-.22,.078,.008,.048);
    for(const z of [-.31,-.20]){
      this._beam(m.wallWarm,[-5.18,1.51,z],[-4.88,1.51,z],.044);
      this._beam(m.cloth,[-5.05,1.51,z],[-5.02,1.51,z],.047);
    }
    this._box(m.woodDark,-4.76,1.50,.03,.024,.027,.32,.17);
    this._box(m.wood,x,1.53,-1.54,3.56,1.71,.21);
    for(var shelf=0;shelf<3;shelf++) {
      this._box(m.hallDark,x,.85+shelf*.53,-1.40,3.35,.43,.09);
      for(var slot=0;slot<13;slot++) {
        var sx=x-1.57+slot*.25;
        this._box(slot%3?m.wallWarm:m.cloth,sx,.79+shelf*.53+(slot%3)*.048,-1.29,.15,.25+(slot%3)*.08,.19);
      }
    }
  };

  TempleWorld.prototype._buildWishTree = function () {
    var m=this.mat, random=this.random, x=TREE.x,z=TREE.z;
    this._circleCollider(x,z,.59);
    this.wishTreeSection=this._viewSection(() => {
      var limbs=Ginkgo.build(this,x,z);
      this.wishTargets=[.64,.54,.44,.34].map(function(t){return limbs[0].getPointAt(t);});
      this._buildWishCanopy(limbs);
    });
    this.wishTreeSection.tree=true;
    for(var fern=0;fern<12;fern++) {
      var u=fern*2.39, rad=.70+random()*.87;
      this._fern(x+Math.cos(u)*rad,z+Math.sin(u)*rad,.48+random()*.26);
    }
    // Dry low edging separates the root bed without closing the passage.
    for(var rock=0;rock<4;rock++) this._mossRock(x+1.14+rock*.19,z-.62+rock*.72,.29+random()*.19);
    this._bench(8.20,5.19,-.6);
    this._buildWishGround();
  };

  TempleWorld.prototype._buildWishCanopy = function (limbs) {
    var T=this.T;
    var paper=['#bc5145','#df866a','#efcf9d','#aa433b'].map(function(color){
      return this._material(color,{side:T.DoubleSide,shininess:3});
    },this);
    var silk=this._material('#a84b39',{side:T.DoubleSide,shininess:6});
    var ink=this._material('#6e4435',{side:T.DoubleSide,shininess:0});
    var card=new T.Geometry();
    card.vertices=[new T.Vector3(-.5,0,0),new T.Vector3(.5,0,0),new T.Vector3(.50,-.63,.06),new T.Vector3(-.49,-.63,.09),
      new T.Vector3(-.42,-1,.16),new T.Vector3(.52,-1,.10)];
    [[0,3,2],[0,2,1],[3,4,5],[3,5,2]].forEach(function(face){card.faces.push(new T.Face3(face[0],face[1],face[2]));});
    card.computeFaceNormals(); card.computeVertexNormals();
    this.geometries.push(card);
    limbs.forEach(function(limb,index){
      for(var i=0;i<12;i++) {
        var step=(i+.52)/12;
        if(index===0&&step>.18&&step<.92) continue;
        var origin=limb.getPointAt(step),px=origin.x,py=origin.y,pz=origin.z;
        var dx=(i%3-1)*.073, dz=(i%2?-.10:.12), drop=.14+.063*((i*7+index)%6),width=.18+.028*((i+index)%4);
        var angle=(i%5-2)*.29+index*.21, length=.30+.065*((i+index*3)%4);
        this._beam(silk,[px,py,pz],[px+dx,py-drop,pz+dz],.012);
        this._put(card,paper[(i+index)%paper.length],px+dx,py-drop,pz+dz,width,length,1,.08,angle,.07*((i%3)-1));
        if((i+index)%4===0) this._put(card,silk,px,py-.04,pz,.060,.56+drop,.44,-.30,angle,.22);
        for(var stroke=0;stroke<3;stroke++) {
          var sy=py-drop-length*(.23+stroke*.13), sz=pz+dz+.047+stroke*.012;
          this._box(ink,px+dx+stroke*.013,sy,sz,width*(stroke===1?.40:.26),.009,.009,angle);
        }
      }
    },this);
  };

  TempleWorld.prototype._buildWishGround = function () {
    var m=this.mat,grassY=.44,x=TREE.x,z=TREE.z;
    // Warm light and a shallow stone apron set a clear foreground without narrowing the aisle.
    var lantern=[[3.05,2.20],[8.74,4.14],[6.88,-.42]];
    lantern.forEach(function(point){
      var px=point[0],pz=point[1],y=this._heightAt(px,pz);
      this._post(m.stoneDark,px,y+.11,pz,.20,.24);
      this._post(m.woodDark,px,y+.40,pz,.09,.55);
      this._box(m.warmPaper,px,y+.68,pz,.29,.25,.29);
      this._put(this.geo.cone,m.roofEdge,px,y+.88,pz,.27,.17,.27,0,PI/4,0);
      this._circleCollider(px,pz,.20);
    },this);
    for(var i=0;i<4;i++) this._put(this.flagShapes[i%3],m.path[i%3],4.74+(i%2-.5)*.92,grassY+.008,5.35+(Math.floor(i/2)-.5)*.64,.84,.031,.55,0,.14,0);
    for(var leaf=0;leaf<32;leaf++) {
      var a=leaf*2.40,r=.48+.095*leaf,px=x+Math.sin(a)*r,pz=z+Math.cos(a)*r;
      this._put(this.geo.leaf,m.ginkgoSprigs[leaf%3],px,this._heightAt(px,pz)+.016,pz,.13,.18,1,-PI/2,a,leaf*.34);
    }
  };

  TempleWorld.prototype._makeTemplePlaques = function () {
    if (typeof document==='undefined'&&!this.options.plaquePath) return;
    var T=this.T;
    var plaques = [['gate',0,3.20,12.503,1.76,.34],['sanqing',0,3.68+HALL_RISE,-1.662,1.91,.42],['reading',-5.5,2.77,1.60,1.51,.40]];
    ANNEXES.forEach(function(site) {
      if(!site.openAir) plaques.push([site.id,site.x,site.floor+site.height-.28,site.z+site.depth/2+.38,Math.min(2.18,site.width*.50),.38]);
    });
    var loader=new T.TextureLoader();
    plaques.forEach(function (row) {
      var texture=loader.load((this.options.plaquePath||'/preview/temple/assets/plaques/')+row[0]+'.png');
      texture.encoding=T.sRGBEncoding;
      var material=new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false});
      var section=this.plaqueSections[row[0]];
      if(section) this._fadeSectionMaterial(material,section.coverage);
      var geometry=new T.PlaneGeometry(row[4],row[5]);
      this.textures.push(texture); this.materials.push(material); this.geometries.push(geometry);
      var plaque=this._mesh(geometry,material,this.scene,row[1],row[2],row[3],1,1,1);
      plaque.castShadow=false; plaque.receiveShadow=false;
      if(section) section.meshes.push(plaque);
    },this);
  };

  TempleWorld.prototype._heightAt = function (x,z) {
    if(z>=-8.42&&z<=STAIR_FRONT-STAIR_COUNT*STAIR_RUN&&Math.abs(x)<5.54) return HALL_FLOOR+HALL_RISE;
    if(Math.abs(x)<2.14&&z<=STAIR_FRONT&&z>STAIR_FRONT-STAIR_COUNT*STAIR_RUN) {
      return .44+Math.min(STAIR_COUNT,1+Math.floor((STAIR_FRONT-z)/STAIR_RUN))*STAIR_RISE;
    }
    if(x>=-7.79&&x<=-3.21&&z>=-1.89&&z<=1.49) return .605;
    return Grounds.heightAt(x,z);
  };

  TempleWorld.prototype._walkable = function (x,z,radius) {
    return Grounds.contains(x,z,radius) && LanternWorld._walkable.call(this,x,z,radius);
  };

  TempleWorld.prototype._bench = function (x,z,yaw,width,depth,height) {
    var m=this.mat,cos=Math.cos(yaw),sin=Math.sin(yaw),base=this._heightAt(x,z);
    width=width||1.75; depth=depth||.57; height=height||.50;
    this._box(m.woodLight,x,base+height-.06,z,width,.12,depth,yaw);
    [-1,1].forEach(function(side){
      var offset=side*width*.33;
      this._box(m.stoneLight,x+offset*cos,base+(height-.11)/2,z-offset*sin,.13,height-.11,depth*.76,yaw);
    },this);
    var w=Math.abs(cos)*width+Math.abs(sin)*depth;
    var d=Math.abs(sin)*width+Math.abs(cos)*depth;
    this._rectCollider(x,z,width,depth,false,yaw);
    var bounds=new this.T.Box3(new this.T.Vector3(x-w/2,base+.13,z-d/2),new this.T.Vector3(x+w/2,base+height+.10,z+d/2));
    var seat={x:x,z:z,y:base+height,yaw:yaw,type:'bench',width:w,depth:d,bounds:bounds};
    this.seats.push(seat);
    return seat;
  };

  TempleWorld.prototype.sitAt = function (seat) {
    if(!this.ready||this.dead||this.avatarPreview||this.photoCamera||this.stationTarget||this.wishCamera||this.fortunePhase!=='idle')return false;
    var nearest=this._nearestSeat(),p=this.player.group.position;
    if(!seat) {
      if(this.selectedSeat) {
        this._leaveSeat(); this._notify(true); return true;
      }
      if(!nearest||nearest.distance>=1.7) return false;
      seat=nearest.seat;
    }
    if(this.seats.indexOf(seat)===-1) return false;
    if(seat===this.selectedSeat) { this._leaveSeat(); this._notify(true); return true; }
    this._leaveSeat();
    var offsets=[[seat.width/2+.36,0],[-seat.width/2-.36,0],[0,seat.depth/2+.36],[0,-seat.depth/2-.36]];
    var approaches=offsets.map(function(offset){return {x:seat.x+offset[0],z:seat.z+offset[1]};});
    approaches.sort(function(a,b){return distance(a,p)-distance(b,p);});
    for(var i=0;i<approaches.length;i++) {
      var point=approaches[i];
      if(!this._walkable(point.x,point.z)) continue;
      if(distance(p,point)<.10) {this._sitDown(seat,point);return true;}
      if(this._goTo(point.x,point.z)) {this.seatApproach={seat:seat,point:point};return true;}
    }
    return false;
  };

  TempleWorld.prototype._sitDown = function (seat,standPoint) {
    // Reuse the shared pose and hip alignment, with the explicitly selected chair.
    this.stopNavigation();
    this.selectedSeat=seat;
    this.seatExit=standPoint;
    this.playerAction='sit'; this.actionTime=0;
    this.player.group.rotation.y=seat.yaw;
    this._notify(true);
  };

  TempleWorld.prototype._leaveSeat = function () {
    this.seatApproach=null;
    this.meal=null;
    if(this.mealProps) this.mealProps.group.visible=false;
    if(!this.seatExit) return;
    var exit=this.seatExit,p=this.player.group.position;
    p.x=exit.x; p.z=exit.z;
    this.seatExit=null;
    this.selectedSeat=null;
    this.playerAction='stand';
  };

  TempleWorld.prototype.stopNavigation = function () {
    this.seatApproach=null;
    LanternWorld.stopNavigation.call(this);
  };

  TempleWorld.prototype._mealSeat = function () {
    if(this.selectedSeat&&this.selectedSeat.meal) return this.selectedSeat;
    var p=this.player.group.position;
    if(!Annexes.containsInterior(ANNEXES[0],p.x,p.z)) return null;
    var seats=this.seats.filter(function(seat){return seat.meal;});
    return seats.reduce(function(nearest,seat){return !nearest||distance(p,seat)<distance(p,nearest)?seat:nearest;},null);
  };

  TempleWorld.prototype.startMeal = function () {
    if(!this.ready||this.dead||this.avatarPreview||this.wishCamera||this.photoCamera||this.stationTarget||
      this.fortunePhase!=='idle'||this.meal) return false;
    var seat=this._mealSeat();
    if(!seat||(seat!==this.selectedSeat&&!this.sitAt(seat))) return false;
    this.meal={seat:seat,phase:this.selectedSeat===seat?'eating':'walking',time:0};
    this._notify(true);
    return true;
  };

  TempleWorld.prototype.cancelMeal = function () {
    if(!this.meal) return false;
    if(this.meal.phase==='walking') this.stopNavigation();
    this._leaveSeat();
    this._notify(true);
    return true;
  };

  TempleWorld.prototype._updateMeal = function (dt) {
    var meal=this.meal,props=this.mealProps;
    if(!meal||meal.phase==='done') return;
    if(meal.phase==='walking') {
      if(this.selectedSeat===meal.seat) meal.phase='eating';
      else {
        if(!this.seatApproach) this.meal=null;
        return;
      }
    }
    meal.time+=dt;
    if(meal.time>=MEAL_DURATION) {
      meal.phase='done';
      props.group.visible=false;
      this._notify(true);
      return;
    }
    var actor=this.player,raise=ramp(.22,.91,meal.time)*(1-ramp(5.2,MEAL_DURATION,meal.time));
    var step=((meal.time+.1)%1.65)/1.65;
    var bite=ramp(.23,.49,step)*(1-ramp(.59,.88,step))*raise;
    actor.arms[0].rotation.x=lerp(-.55,-1.40,raise);
    actor.arms[0].rotation.z=lerp(.12,.48,raise);
    actor.arms[1].rotation.x=lerp(-.61,-2.50,bite);
    actor.arms[1].rotation.z=lerp(-.14,-.55,bite);
    actor.head.rotation.x=.13*bite+.03*raise;
    actor.group.updateMatrixWorld(true);
    actor.hands[0].getWorldPosition(props.bowl.position);
    props.bowl.position.y+=.045;
    actor.hands[1].getWorldPosition(props.chopsticks.position);
    props.chopsticks.rotation.set(.24+bite*.14,actor.group.rotation.y-.36-bite*.36,-.14);
    props.group.visible=raise>.12&&!this.avatarPreview;
  };

  TempleWorld.prototype._goTo = function (x,z) {
    this._leaveSeat();
    return FortuneWorld.prototype._goTo.call(this,x,z);
  };

  TempleWorld.prototype.setMove = function (x,y) {
    if(!this.avatarPreview&&this.fortunePhase==='idle'&&Math.abs(x)+Math.abs(y)>.05) this._leaveSeat();
    FortuneWorld.prototype.setMove.call(this,x,y);
  };

  TempleWorld.prototype.action = function (name) {
    if(name==='sit'||(name==='stand'&&this.seatExit)) return this.sitAt();
    return FortuneWorld.prototype.action.call(this,name);
  };

  TempleWorld.prototype.pointerUp = function (x,y) {
    var start=this.pointer;
    this.pointer=null;
    if(!start||start.moved||this.dead||this.fortunePhase!=='idle'||this.stationTarget||this.wishCamera||this.photoCamera)return;
    this.ndc.set(x/this.width*2-1,1-y/this.height*2);
    this.raycaster.setFromCamera(this.ndc,this.camera);
    var ray=this.raycaster.ray,point=Grounds.pickGround(this,ray);
    var nearest=point?point.distanceTo(ray.origin)+.06:Infinity,seat;
    this.seats.forEach(function(chair){
      var hit=ray.intersectBox(chair.bounds,this.intersection);
      if(hit&&hit.distanceTo(ray.origin)<nearest) {nearest=hit.distanceTo(ray.origin);seat=chair;}
    },this);
    if(seat&&!this.viewSections.some(function(section){
      return section.coverage.value>.57&&section.boxes.some(function(box){
        var hit=ray.intersectBox(box,this.intersection);
        return hit&&hit.distanceTo(ray.origin)<nearest-.12;
      },this);
    },this)&&this.sitAt(seat)) return;
    if(point)this._goTo(point.x,point.z);
  };

  TempleWorld.prototype.pointerDown = function (x,y) {
    if(this.fortunePhase!=='idle'&&this.fortunePhase!=='walking') return;
    LanternWorld.pointerDown.call(this,x,y);
  };

  TempleWorld.prototype.pointerMove = function (x,y,mouse) {
    var pointer=this.pointer;
    if(!pointer||this.dead) return;
    if(!pointer.moved&&Math.abs(x-pointer.startX)+Math.abs(y-pointer.startY)<=6) return;
    pointer.moved=true;
    var turnPerPixel=mouse?2*PI/Math.max(440,Math.min(920,this.width*.78)):.006;
    this.targetYaw-=(x-pointer.x)*turnPerPixel;
    this.targetPitch=Math.max(.22,Math.min(1,this.targetPitch+(y-pointer.y)*.004));
    this.yaw=this.targetYaw;
    this.pitch=this.targetPitch;
    pointer.x=x; pointer.y=y;
  };

  TempleWorld.prototype.teleport = function (name) {
    var spot=Grounds.waypoints[name];
    var annex=ANNEXES.find(function(site){return site.id===name;});
    if(annex) spot=Annexes.interiorPoint(annex);
    return spot ? this._goTo(spot.x,spot.z) : FortuneWorld.prototype.teleport.call(this,name);
  };

  TempleWorld.prototype.goToStation = function (name) {
    var target=Object.prototype.hasOwnProperty.call(STATIONS,name)?STATIONS[name]:null;
    if(!this.ready||this.dead||!target||this.avatarPreview||this.fortunePhase!=='idle') return false;
    this.cancelStation();
    if(distance(this.player.group.position,target)<.4) return true;
    if(!this._goTo(target.x,target.z)) return false;
    this.stationTarget=name;
    this._notify(true);
    return true;
  };

  TempleWorld.prototype.cancelStation = function () {
    this.stationTarget='';
    this.stopNavigation();
  };

  TempleWorld.prototype.requestFortune = function () {
    if(!this.ready||this.dead||this.fortunePhase!=='idle'||this.avatarPreview||this.wishCamera||this.photoCamera) return false;
    this._leaveSeat();
    if(this.stationTarget) this.cancelStation();
    if(distance(this.player.group.position,DRAW_SPOT)<.30) {
      this._waitForShake();
      return true;
    }
    return FortuneWorld.prototype.requestFortune.call(this);
  };

  TempleWorld.prototype._waitForShake = function () {
    this.stopNavigation();
    this.player.group.position.set(DRAW_SPOT.x,this._heightAt(DRAW_SPOT.x,DRAW_SPOT.z),DRAW_SPOT.z);
    this.player.group.rotation.y=PI;
    this.playerAction='stand';
    this.fortuneClock=0;
    this.fortunePhase='atTable';
    this._notify(true);
  };

  TempleWorld.prototype.shakeFortune = function () {
    if(this.dead||this.fortunePhase!=='atTable') return false;
    this.fortuneShakes++;
    this.fortunePhase='shaking';
    this.fortuneClock=0;
    this._notify(true);
    return true;
  };

  TempleWorld.prototype._setFallenStick = function () {
    this.restingStick.set(STICK_LANDING.x,this.tableTop+.034,STICK_LANDING.z);
    this.fallenStick.visible=true;
    this.fallenStick.position.copy(this.restingStick);
    this.fallenStick.rotation.set(-PI/2,.20,.26);
    this.cupSticks[0].visible=false;
    this.fortuneProgress=1;
    this.fortunePhase='fallen';
  };

  TempleWorld.prototype.restoreFallenFortune = function () {
    if(!this.ready||this.dead||this.fortunePhase!=='idle') return false;
    this._waitForShake();
    this.fortuneShakes=SHAKE_COUNT;
    this._setFallenStick();
    this._camera(1);
    this._notify(true);
    return true;
  };

  TempleWorld.prototype.pickFortune = function () {
    if(this.dead||this.fortunePhase!=='fallen') return false;
    this.fortunePhase='picking';
    this.fortuneClock=0;
    this._notify(true);
    return true;
  };

  TempleWorld.prototype.hitsFortuneProp = function (x,y,touch) {
    var phase=this.fortunePhase;
    if(phase!=='atTable'&&phase!=='fallen') return false;
    var prop=phase==='atTable'?this.cupGroup:this.fallenStick;
    if(!prop.visible) return false;
    prop.updateMatrixWorld(true);
    var meshes=prop.children.filter(function(mesh){return mesh.visible;});
    var hit=(px,py)=>{
      this.ndc.set(px/this.width*2-1,1-py/this.height*2);
      this.raycaster.setFromCamera(this.ndc,this.camera);
      return this.raycaster.intersectObjects(meshes,false).length>0;
    };
    return hit(x,y)||Boolean(touch&&TOUCH_PICK_OFFSETS.some(([dx,dy])=>hit(x+dx,y+dy)));
  };

  TempleWorld.prototype._restCup = function () {
    FortuneWorld.prototype._restCup.call(this);
    if(this.cupGroup) this.cupGroup.position.set(DRAW_TABLE.x,this.tableTop+.235,DRAW_TABLE.z);
  };

  TempleWorld.prototype._updateFortune = function (dt) {
    var phase=this.fortunePhase,actor=this.player,p=actor.group.position;
    // Small pre-count response; the confirmed shake owns the larger ritual animation.
    var rock=phase==='atTable'?(this.motionRock||0):0;
    this.motionRock=rock*Math.exp(-dt*14);
    if(phase==='atTable'&&!this.fortuneShakes)this.cupGroup.rotation.z=rock*.075;
    if(phase==='walking') {
      this.fortuneClock+=dt;
      if(distance(p,DRAW_SPOT)<.30) this._waitForShake();
      else if(!this.route.length||this.fortuneClock>30) {
        this.finishFortune();
        if(this.options.onError) this.options.onError('暂时走不到签桌，请换个位置再试。');
      }
    }
    if((phase==='atTable'&&this.fortuneShakes)||phase==='shaking') {
      if(phase==='shaking') this.fortuneClock=Math.min(SHAKE_TIME,this.fortuneClock+dt);
      var fraction=this.fortuneClock/SHAKE_TIME;
      var pulse=phase==='shaking'?Math.sin(fraction*PI*2)*Math.sin(fraction*PI):0;
      actor.arms.forEach(function(arm){arm.rotation.x+=pulse*.26;});
      actor.group.updateMatrixWorld(true);
      var grip=actor.hands[0].getWorldPosition(this.ritualHand);
      var right=actor.hands[1].getWorldPosition(this.ritualOrigin);
      grip.add(right).multiplyScalar(.5);
      grip.y+=.14+pulse*.14;
      grip.z-=.05;
      var take=this.fortuneShakes===1?ramp(0,.40,fraction):1;
      this.cupGroup.position.set(lerp(DRAW_TABLE.x,grip.x,take),lerp(this.tableTop+.235,grip.y,take),lerp(DRAW_TABLE.z,grip.z,take));
      this.cupGroup.rotation.set(pulse*.41,0,pulse*.26+rock*.075);
      if(phase==='shaking') this.fortuneProgress=(this.fortuneShakes-1+fraction)/SHAKE_COUNT;
      if(phase==='shaking'&&fraction===1) {
        this.fortunePhase=this.fortuneShakes===SHAKE_COUNT?'dropping':'atTable';
        if(this.fortunePhase==='dropping') {
          var stick=this.cupSticks[0];
          this.cupGroup.updateMatrixWorld(true);
          this.ritualOrigin.set(stick.position.x,stick.position.y,stick.position.z);
          this.cupGroup.localToWorld(this.ritualOrigin);
          this.returningCup.copy(this.cupGroup.position);
          this.cupSticks[0].visible=false;
          this.fallenStick.visible=true;
          this.fallenStick.position.copy(this.ritualOrigin);
          this.fallenStick.rotation.set(0,0,0);
          this.restingStick.set(STICK_LANDING.x,this.tableTop+.034,STICK_LANDING.z);
          this.fortuneClock=0;
        }
        this._notify(true);
      }
    } else if(phase==='dropping') {
      var previous=this.fortuneClock;
      this.fortuneClock+=dt;
      var travel=Math.min(1,this.fortuneClock/STICK_IMPACT);
      var rebound=ramp(STICK_IMPACT,DROP_TIME,this.fortuneClock);
      this.fallenStick.position.copy(this.ritualOrigin).lerp(this.restingStick,travel);
      this.fallenStick.position.y+=Math.sin(travel*PI)*.36+Math.sin(rebound*PI)*.038;
      this.fallenStick.rotation.set(-PI/2*travel+Math.sin(rebound*PI)*.14,.20*travel,.26*travel);
      this.cupGroup.rotation.x=-Math.sin(Math.min(1,this.fortuneClock/DROP_TIME)*PI)*.35;
      var putBack=ramp(.18,DROP_TIME,this.fortuneClock);
      this.cupGroup.position.set(lerp(this.returningCup.x,DRAW_TABLE.x,putBack),
        lerp(this.returningCup.y,this.tableTop+.235,putBack)+Math.sin(putBack*PI)*.075,
        lerp(this.returningCup.z,DRAW_TABLE.z,putBack));
      if(previous<STICK_IMPACT&&this.fortuneClock>=STICK_IMPACT&&this.options.onFortuneImpact) this.options.onFortuneImpact();
      if(this.fortuneClock>=DROP_TIME) {
        this._restCup();
        this.launchPoseUntil=0;
        this._setFallenStick();
        if(this.options.onFortuneReady) this.options.onFortuneReady();
        this._notify(true);
      }
    } else if(phase==='picking') {
      this.fortuneClock+=dt;
      var step=ramp(0,.39,this.fortuneClock);
      p.x=lerp(DRAW_SPOT.x,.23,step);
      p.z=lerp(DRAW_SPOT.z,-5.42,step);
      var arm=actor.arms[0], reach=ramp(.12,.43,this.fortuneClock), lift=ramp(.43,.86,this.fortuneClock);
      arm.rotation.x=lerp(arm.rotation.x,-1.38,reach);
      arm.rotation.z=lerp(arm.rotation.z,.20,reach);
      actor.head.rotation.x=.17*reach*(1-lift);
      actor.group.updateMatrixWorld(true);
      var hand=actor.hands[0].getWorldPosition(this.ritualHand);
      hand.y+=.11+.08*lift;
      this.fallenStick.position.copy(this.restingStick).lerp(hand,lift);
      this.fallenStick.rotation.set(lerp(-PI/2,-.26,lift),.20*(1-lift),lerp(.26,-.18,lift));
      if(this.fortuneClock>=PICK_TIME) {
        this.finishFortune();
        if(this.options.onFortunePicked) this.options.onFortunePicked();
      }
    }
  };

  TempleWorld.prototype._updatePlayer = function (dt) {
    if(this.fortunePhase==='dropping'||this.fortunePhase==='atTable'&&this.fortuneShakes) this.launchPoseUntil=this.elapsed+1;
    FortuneWorld.prototype._updatePlayer.call(this,dt);
    if(this.seatApproach&&!this.route.length) {
      var approach=this.seatApproach;
      this.seatApproach=null;
      if(distance(this.player.group.position,approach.point)<.20) this._sitDown(approach.seat,approach.point);
    }
    this._updateMeal(dt);
    if(this.stationTarget&&(!this.route.length||distance(this.player.group.position,STATIONS[this.stationTarget])<.33)) {
      var target=STATIONS[this.stationTarget];
      if(distance(this.player.group.position,target)<.40) {
        this.stopNavigation();
        this.player.group.rotation.y=this.stationTarget==='wish'?Math.atan2(TREE.x-target.x,TREE.z-target.z):PI;
      }
      this.stationTarget='';
      this._notify(true);
    }
  };

  TempleWorld.prototype.resetCamera = function () {
    var onTrail=this.player&&this.player.group.position.z>14;
    var atClearing=this.player&&this.player.group.position.z>23.7;
    var atGate=this.options.gateEntry&&onTrail&&this.player.group.position.z<16;
    var yaw=atGate?-.25:atClearing?-.36:onTrail?-.55:.105;
    var delta=yaw-this.yaw;
    this.targetYaw=this.yaw+Math.atan2(Math.sin(delta),Math.cos(delta));
    this.targetPitch=atGate?.36:atClearing?.48:onTrail?.44:.42;
    this.targetDistance=atClearing?8.1:onTrail?8.45:COURTYARD_SPAN;
  };

  TempleWorld.prototype.zoom = function (delta) {
    if(isFinite(delta)) this.targetDistance=Math.max(5.8,Math.min(21,this.targetDistance+delta*.008));
  };

  TempleWorld.prototype.finishFortune = function () {
    var yaw=this.targetYaw,pitch=this.targetPitch,span=this.targetDistance;
    this.fortuneShakes=0;
    var result=FortuneWorld.prototype.finishFortune.call(this);
    this.targetYaw=yaw; this.targetPitch=pitch; this.targetDistance=span;
    return result;
  };

  TempleWorld.prototype.setWishCamera = function (enabled) {
    if(this.dead) return;
    this.wishCamera=!!enabled;
    if(this.wishCamera) this.cancelStation();
  };

  TempleWorld.prototype.setPhotoCamera = function (enabled) {
    if(this.dead||!this.ready||this.fortunePhase!=='idle') return;
    this.photoCamera=Boolean(enabled);
    if(this.photoCamera) {
      this.cancelStation();
      var actor=this.player.group;
      actor.rotation.y=Math.atan2(PHOTO_VIEW.eye[0]-actor.position.x,PHOTO_VIEW.eye[2]-actor.position.z);
    }
  };

  TempleWorld.prototype.attachWishDisplay = function (group,materials) {
    var section=this.wishTreeSection;
    this._attachViewObject(section,group,materials);
    return ()=>{
      this.scene.remove(group);
      section.meshes=section.meshes.filter(function(mesh){return mesh!==group;});
      materials.forEach(function(material){
        var index=this.materials.indexOf(material);
        if(index<0) return;
        this.materials.splice(index,1);
        if(!this.dead) material.dispose();
      },this);
    };
  };

  TempleWorld.prototype._attachViewObject = function (section,group,materials) {
    this.scene.add(group);
    section.meshes.push(group);
    group.visible=section.coverage.value>.035;
    materials.forEach(function(material){
      this.materials.push(material);
      this._fadeSectionMaterial(material,section.coverage);
    },this);
  };

  TempleWorld.prototype._frame = function (dt,position,target) {
    var amount=Math.min(1,dt*5);
    this.camera.position.lerp(new this.T.Vector3(position[0],position[1],position[2]),amount);
    this.cameraLook.lerp(new this.T.Vector3(target[0],target[1],target[2]),amount);
    this._clipCamera();
    this.camera.lookAt(this.cameraLook);
    this.camera.updateMatrixWorld();
  };

  TempleWorld.prototype._clipCamera = function () {
    var position=this.camera.position, target=this.cameraLook;
    var direction=position.clone().sub(target), limit=direction.length();
    if(limit<.01)return;
    var ray=new this.T.Ray(target,direction.normalize()), hit=new this.T.Vector3();
    for(var i=0;i<this.cameraObstacles.length;i++) {
      var box=this.cameraObstacles[i];
      if(box.containsPoint(target)||!ray.intersectBox(box,hit))continue;
      var distance=hit.distanceTo(target);
      if(distance<limit+.001)limit=Math.max(.02,distance-.12);
    }
    position.copy(target).addScaledVector(direction,limit);
  };

  TempleWorld.prototype._movementYaw = function () {
    var camera=this.camera.position, look=this.cameraLook;
    return Math.atan2(camera.x-look.x,camera.z-look.z);
  };

  TempleWorld.prototype._viewRoomAt = function (p) {
    return this.cameraRooms.find(function(room){
      var site=room.site;
      return this._viewRoomDepth(site,p)>0;
    },this);
  };

  TempleWorld.prototype._viewRoomDepth = function (site,p) {
    return Math.min(site.width/2-.12-Math.abs(p.x-site.x),site.depth/2-.07-Math.abs(p.z-site.z));
  };

  TempleWorld.prototype._followTraveler = function (dt,p) {
    var turn=dt>=.25?1:1-Math.exp(-dt*11);
    // Keep accumulated yaw so a fast full-width drag cannot take the shorter path backward.
    this.yaw=lerp(this.yaw,this.targetYaw,turn);
    this.pitch=lerp(this.pitch,this.targetPitch,turn);
    this.distance=lerp(this.distance,this.targetDistance,turn);
    var portrait=this.width/this.height<.8;
    if(this.photoCamera) {
      this.cameraLook.fromArray(PHOTO_VIEW.target);
      this.camera.position.fromArray(PHOTO_VIEW.eye);
      // The tall portrait frame includes the slope below the camera origin.
      this._setViewSpan(Math.max(portrait?PHOTO_VIEW.portraitSpan:PHOTO_VIEW.landscapeSpan,
        PHOTO_VIEW.minWidth*this.height/this.width),portrait?-22:EXPLORE_NEAR);
    } else {
      var sin=Math.sin(this.yaw),cos=Math.cos(this.yaw);
      const approach=this.options.gateEntry?ramp(8.1,14.1,p.z)*(1-ramp(16,22,p.z)):0;
      var reach=16*Math.cos(this.pitch),ahead=1.38+approach*1.55;
      this.viewTarget.set(p.x-sin*ahead+approach*.85,p.y+1.09+approach*.55,p.z-cos*ahead);
      var aspect=this.width/this.height,span=this.distance*(portrait?1.27:1);
      span*=1+approach*(portrait?.76:.20);
      var gallery=this.cameraRooms.find(room=>room.galleryRays&&this._viewRoomDepth(room.site,p)>0);
      if(gallery) {
        var site=gallery.site,weight=ramp(0,.85,this._viewRoomDepth(site,p));
        this.viewTarget.x=lerp(this.viewTarget.x,site.x,weight*.74);
        this.viewTarget.y=lerp(this.viewTarget.y,site.floor+1.45,weight*.68);
        this.viewTarget.z=lerp(this.viewTarget.z,site.z-.45,weight*.58);
        var gallerySpan=Math.max(span*.68,site.galleryWidth/aspect*this.distance/COURTYARD_SPAN);
        span=lerp(span,gallerySpan,weight);
        var focus=gallery.galleryRays[1].origin,look=this.viewTarget;
        var artSide=(focus.x-look.x)*cos-(focus.z-look.z)*sin;
        var playerSide=(p.x-look.x)*cos-(p.z-look.z)*sin;
        var margin=span*aspect*.39;
        var shift=Math.max(playerSide-margin,Math.min(playerSide+margin,artSide*weight*.85));
        look.x+=shift*cos;
        look.z-=shift*sin;
      }
      this.cameraLook.lerp(this.viewTarget,dt>=.25?1:1-Math.exp(-dt*8.5));
      this.camera.position.set(this.cameraLook.x+sin*reach,this.cameraLook.y+16*Math.sin(this.pitch),this.cameraLook.z+cos*reach);
      var hallFraming=ramp(0,1.38,this._viewRoomDepth(MAIN_HALL,p));
      this._setViewSpan(span*lerp(1,.72,hallFraming),EXPLORE_NEAR);
    }
    this.camera.lookAt(this.cameraLook);
    this.camera.updateMatrixWorld();
  };

  TempleWorld.prototype._setViewSpan = function (span,near) {
    var camera=this.camera,half=span/2;
    var width=half*this.width/this.height;
    if(camera.near===near&&Math.abs(half-camera.top)<.0001&&Math.abs(width-camera.right)<.0001) return;
    camera.near=near;
    camera.top=half; camera.bottom=-half; camera.right=width; camera.left=-width;
    camera.updateProjectionMatrix();
  };

  TempleWorld.prototype._updateViewSections = function (dt,p,exploring) {
    if(!this.sectionRays) {
      this.sectionRays=VIEW_PROBES.map(()=>new this.T.Ray());
      this.sectionMealRays=[new this.T.Ray(),new this.T.Ray()];
      this.sectionHallRays=HALL_FEATURES.map(point=>new this.T.Ray(new this.T.Vector3().fromArray(point)));
      this.sectionHit=new this.T.Vector3();
      this.sectionSide=new this.T.Vector3();
    }
    var camera=this.camera,hit=this.sectionHit,side=this.sectionSide;
    var rays=this.sectionRays,dir=rays[0].direction.copy(camera.position).sub(this.cameraLook).normalize();
    side.set(dir.z,0,-dir.x).normalize();
    var near=camera.position.dot(dir)-camera.near;
    rays.forEach(function(ray,i) {
      ray.direction.copy(dir);
      ray.origin.copy(p).addScaledVector(side,VIEW_PROBES[i][0]);
      ray.origin.y+=VIEW_PROBES[i][1];
    });
    var props=this.mealProps,mealRays=this.sectionMealRays,showMeal=props&&props.group.visible;
    if(showMeal) {
      mealRays[0].origin.copy(props.bowl.position);
      mealRays[1].origin.copy(props.chopsticks.position);
      mealRays.forEach(function(ray){ray.direction.copy(dir);});
    }
    function meets(box,ray) {
      if(ray.origin.dot(dir)>=near) return false;
      if(box.containsPoint(ray.origin)) return true;
      return ray.intersectBox(box,hit)&&hit.dot(dir)<near+.15;
    }
    function blocks(box) {
      return rays.some(function(ray){return meets(box,ray);})||
        (showMeal&&mealRays.some(function(ray){return meets(box,ray);}));
    }
    function fade(owner,blocked,forced) {
      owner.hold=blocked?.14:Math.max(0,(owner.hold||0)-dt);
      var target=exploring&&(blocked||owner.hold>0)?0:1;
      owner.coverage.value=forced||!exploring||dt>=.25?target:
        lerp(owner.coverage.value,target,1-Math.exp(-dt*(target?9:24)));
    }
    function nearEdge(bounds) {
      // Project the baked bounds onto the camera axis. Fade before the near plane cuts the model.
      var low=0,high=0;
      for(var axis of ['x','y','z']) {
        var a=bounds.min[axis]*dir[axis],b=bounds.max[axis]*dir[axis];
        low+=Math.min(a,b); high+=Math.max(a,b);
      }
      return high>=near-1.05&&low<=near+.12 ? (high>=near&&low<=near?2:1):0;
    }
    var occupied=exploring&&!this.photoCamera?this._viewRoomAt(p):null;
    var seeAltar=occupied&&occupied.site===MAIN_HALL,hallRays=this.sectionHallRays;
    if(seeAltar) hallRays.forEach(function(ray){ray.direction.copy(dir);});
    var galleryRays=occupied&&occupied.galleryRays;
    if(galleryRays) galleryRays.forEach(function(ray){ray.direction.copy(dir);});
    function blocksGallery(box) {
      return galleryRays&&galleryRays.some(ray=>meets(box,ray));
    }
    this.cameraRooms.forEach(function(room){
      if(room===occupied) {
        room.coverage.value=1;
        room.hold=0;
        return;
      }
      var blocked=exploring&&((blocks(room.volume)&&room.boxes.some(blocks))||
        (blocksGallery(room.volume)&&room.boxes.some(blocksGallery)));
      fade(room,blocked,false);
    },this);
    this.viewSections.forEach(function(section){
      var exterior=section.room&&section.room!==occupied;
      var photoHidden=exploring&&this.photoCamera&&section.photoForeground;
      var photoTree=this.photoCamera&&section===this.wishTreeSection;
      if(exterior) {
        section.hold=0;
        // Join the shared exterior fade from this section's last interior value.
        // A quick reversal starts from the currently visible opacity on either side.
        const target=section.room.coverage.value,current=section.coverage.value;
        section.coverage.value=dt>=.25||!exploring?target:
          Math.max(current-18*dt,Math.min(current+5*dt,target));
      } else {
        var edge=exploring&&section.tree&&!photoTree?nearEdge(section.bounds):0;
        var altarBlocked=section.tree&&((seeAltar&&hallRays.some(ray=>meets(section.bounds,ray)))||blocksGallery(section.bounds));
        var galleryBlocked=occupied&&section.room===occupied&&section.boxes.some(blocksGallery);
        var blocked=exploring&&!photoTree&&(photoHidden||edge||altarBlocked||galleryBlocked||
          (occupied&&section.hideInside)||section.boxes.some(blocks));
        fade(section,blocked,edge===2||photoHidden||photoTree);
      }
      var visible=section.coverage.value>.035;
      section.meshes.forEach(function(mesh){mesh.visible=visible;});
    },this);
    this.occupiedViewRoom=occupied;
  };

  TempleWorld.prototype._camera = function (dt) {
    var p=this.player.group.position;
    const room=this._viewRoomAt(p);
    const shelter=room?ramp(0,.85,this._viewRoomDepth(room.site,p)):0;
    if(this.outsideFog!==undefined)this.scene.fog.density=lerp(this.outsideFog,.010,shelter);
    if(this.precipitation){
      const snow=this.weatherKind==='snow';
      this.precipitation.visible=snow||this.weatherKind==='rain';
      this.precipitation.material.uniforms.snow.value=snow?1:0;
      this.precipitation.material.uniforms.clock.value=(Date.now()%120000)*.001*(snow?1.5:9);
      const yaw=this._movementYaw();
      this.precipitation.material.uniforms.shelter.value=shelter;
      this.precipitation.material.uniforms.insideView.value.set(p.x,p.z,-Math.sin(yaw),-Math.cos(yaw));
      this.precipitation.position.set(p.x,p.y,p.z);
    }
    var drawClose=this.fortunePhase!=='idle'&&this.fortunePhase!=='walking';
    var close=this.avatarPreview||this.wishCamera||drawClose;
    if(!this.ritualCamera) {
      this.ritualCamera=this.camera;
      this.exploreCamera=new this.T.OrthographicCamera(-6,6,6,-6,EXPLORE_NEAR,150);
    }
    var camera=close?this.ritualCamera:this.exploreCamera;
    if(camera!==this.camera) {
      if(camera.isPerspectiveCamera && this.camera.isOrthographicCamera && dt<.25){
        const distance=this.camera.position.distanceTo(this.cameraLook);
        camera.fov=2*Math.atan(this.camera.top/Math.max(.01,distance))*180/PI;
        camera.updateProjectionMatrix();
      }
      camera.position.copy(this.camera.position);
      camera.quaternion.copy(this.camera.quaternion);
      this.camera=camera;
    }
    if(!close) {
      this._followTraveler(dt,p);
      this._updateViewSections(dt,p,true);
      return;
    }
    this._updateViewSections(dt,p,false);
    var lens=this.width/this.height<.8?66:48;
    var fov=lerp(this.camera.fov,lens,Math.min(1,dt*6));
    if(Math.abs(fov-this.camera.fov)>.025) {
      this.camera.fov=fov;
      this.camera.updateProjectionMatrix();
    }
    if(this.wishCamera) return this._frame(dt,[2.00,2.75,7.40],[4.82,2.24,3.12]);
    if(drawClose) {
      if(this.width/this.height<.8) return this._frame(dt,[3.55,3.44+HALL_RISE,-4.73],[.06,2.45+HALL_RISE,-5.48]);
      return this._frame(dt,[2.88,3.40+HALL_RISE,-4.72],[.16,2.34+HALL_RISE,-5.52]);
    }
    if(this.avatarPreview) return LanternWorld._camera.call(this,dt);
  };

  TempleWorld.prototype.resize = function (width,height,dpr) {
    LanternWorld.resize.call(this,width,height,dpr);
    if(!(width>0&&height>0)||this.dead) return;
    if(this.ritualCamera) {
      this.ritualCamera.aspect=width/height;
      this.ritualCamera.fov=width/height<.8?66:48;
      this.ritualCamera.updateProjectionMatrix();
    }
    this._camera(1);
  };

  TempleWorld.prototype.getState = function () {
    var state=FortuneWorld.prototype.getState.call(this),position=state.position;
    state.station='';
    state.stationTarget=this.stationTarget||'';
    state.mealPhase=this.meal?this.meal.phase:'';
    state.nearMeal=Boolean(this._mealSeat());
    if(distance(position,STATIONS.reading)<.40) state.station='reading';
    else if(distance(position,STATIONS.wish)<.40) state.station='wish';
    else if(distance(position,STATIONS.photo)<.40) state.station='photo';
    else if(distance(position,DRAW_SPOT)<.47) state.station='draw';
    if(Math.abs(position.x)<5.54&&position.z<-1.89&&position.z>-8.40) state.location='三清殿';
    else if(position.x<-3.1&&position.z<2.1&&position.z>-1.5) state.location='解签处';
    else if(position.x>3.2&&position.z<6.4&&position.z>.5) state.location='许愿树';
    else {
      var annex=ANNEXES.find(function(site){return Annexes.containsInterior(site,position.x,position.z);});
      state.location=annex?annex.label:Grounds.locationAt(position.x,position.z);
    }
    return state;
  };

  if (commonJS) module.exports = { TempleWorld: TempleWorld };
  else root.TempleWorld = TempleWorld;
})(typeof window === 'undefined' ? globalThis : window);
