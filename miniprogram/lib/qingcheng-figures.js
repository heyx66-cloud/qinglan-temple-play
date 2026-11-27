/* Original seated sculptures for the upper courtyard shrines, facing local +Z. */
(function (root) {
  'use strict';

  function create(world) {
    const T = world.T;
    const material = (color, shininess = 7) => world._material(color, { shininess });
    const stone = {
      robes: ['#8f9d91','#ad9877','#baa783'].map(color=>material(color)),
      face: material('#cab593'), shade: material('#797164'), hair: material('#6e6457'),
      trim: material('#c4ae86',11), light: material('#e0cba4',13)
    };
    const gilt = {
      robe: material('#b38243',21),
      face: material('#e4bc80',14), shade: material('#805536'),
      hair: material('#493330'), trim: material('#dca956',25), light: material('#efd296',22)
    };
    function lathe(profile) {
      const mesh = new T.LatheGeometry(profile.map(point=>new T.Vector2(...point)),24);
      world.geometries.push(mesh);
      return mesh;
    }
    function relief(draw, depth) {
      const shape = new T.Shape();
      draw(shape);
      shape.closePath();
      const mesh = new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSegments:2,
        bevelSize:.009,bevelThickness:.008,steps:1,curveSegments:9});
      world.geometries.push(mesh);
      return mesh;
    }
    const robe = lathe([[0,0],[.40,0],[.56,.06],[.65,.17],[.66,.24],[.60,.31],[.51,.41],
      [.38,.56],[.34,.70],[.36,.91],[.38,1.04],[.32,1.15],[.18,1.23],[0,1.24]]);
    const head = lathe([[0,0],[.062,.003],[.111,.044],[.141,.12],[.163,.21],[.163,.282],
      [.148,.34],[.115,.392],[.052,.423],[0,.427]]);
    const beard = relief(s=>{
      s.moveTo(-.103,.11);s.quadraticCurveTo(-.054,.058,0,.091);s.quadraticCurveTo(.053,.066,.104,.11);
      s.bezierCurveTo(.16,.020,.069,-.151,.012,-.254);
      s.bezierCurveTo(-.037,-.183,-.167,-.025,-.103,.11);
    },.029);
    const leaf = relief(s=>{
      s.moveTo(0,0);s.quadraticCurveTo(-.09,.115,0,.252);s.quadraticCurveTo(.081,.128,0,0);
    },.012);
    const plaque = relief(s=>{
      s.moveTo(-.036,0);s.quadraticCurveTo(-.073,.21,-.057,.367);s.quadraticCurveTo(0,.42,.057,.367);
      s.quadraticCurveTo(.072,.23,.036,0);
    },.029);
    const ROLES = ['fuxi','shennong','huangdi'];

    return function sculpt(role,{x,y,z,scale:s,stone:carved}) {
      const p = carved ? stone : gilt, robeMat = carved ? stone.robes[ROLES.indexOf(role)] : gilt.robe;
      const depth = carved ? .62 : 1;
      const at = ([a,b,c])=>[x+a*s,y+b*s,z+c*s*depth];
      const mesh = (geometry,color,point,sx,sy,sz,tilt=0)=>{
        const pos=at(point);
        world._put(geometry,color,...pos,sx*s,sy*s,sz*s*depth,0,0,tilt);
      };
      const oval = (color,point,sx,sy,sz,tilt=0)=>
        mesh(sx<.06?world.geo.sphere:world.geo.avatarRound,color,point,sx,sy,sz,tilt);
      const block = (color,point,sx,sy,sz)=>{
        const pos=at(point);
        world._box(color,...pos,sx*s,sy*s,sz*s*depth);
      };
      const line = (color,radius,...points)=>{
        for(let i=1;i<points.length;i++) world._beam(color,at(points[i-1]),at(points[i]),radius*s);
      };

      mesh(robe,robeMat,[0,0,0],1,1,.74);
      const emperor=role==='huangdi', farmer=role==='shennong';
      for(const side of [-1,1]) {
        const armEnd=farmer&&side===1?.82:.65;
        oval(robeMat,[side*.301,.227,.283],.303,.167,.194,side*.11);
        oval(robeMat,[side*.351,.824,.106],.176,.281,.216,side*.31);
        oval(robeMat,[side*.292,armEnd,.32],.200,.139,.171,side*.26);
        line(p.shade,.013,[side*.49,.309,.410],[side*.367,.257,.476],[side*.22,.263,.464]);
        line(p.trim,.012,[side*.53,.173,.409],[side*.395,.131,.458],[side*.27,.122,.452]);
        line(p.shade,.012,[side*.36,.884,.309],[side*.425,.779,.321],[side*.395,.702,.343]);
        line(p.trim,.019,[side*.253,armEnd+.095,.410],[side*.219,armEnd,.466],[side*.205,armEnd-.083,.423]);
        oval(p.face,[side*.156,armEnd+.005,.452],.079,.056,.070,side*.28);
        for(let finger=0;finger<3;finger++) {
          const sy=armEnd-.024+finger*.020;
          line(p.light,.005,[side*.183,sy,.501],[side*.131,sy,.518]);
        }
      }
      line(p.shade,.038,[-.222,1.157,.202],[-.121,1.031,.267],[.051,.917,.295],[.204,.806,.326]);
      line(p.light,.013,[-.215,1.167,.232],[-.098,1.043,.287],[.070,.934,.320],[.205,.825,.349]);
      line(p.trim,.023,[.216,1.166,.229],[.12,1.054,.274],[-.038,.974,.309]);
      line(p.shade,.022,[-.244,.509,.396],[0,.492,.430],[.238,.512,.396]);
      oval(p.trim,[0,.502,.439],.072,.046,.029);
      oval(p.light,[0,.506,.468],.037,.023,.013);

      oval(p.face,[0,1.244,.04],.102,.124,.10);
      mesh(head,p.face,[0,1.26,.053],1,1,.95);
      for(const side of [-1,1]) {
        oval(p.face,[side*.153,1.45,.068],.039,.071,.047,side*.19);
        oval(p.shade,[side*.171,1.453,.105],.014,.031,.010);
        line(p.hair,.012,[side*.023,1.510,.205],[side*.058,1.526,.204],[side*.109,1.514,.178]);
        line(p.shade,.009,[side*.023,1.469,.209],[side*.058,1.477,.207],[side*.101,1.468,.187]);
        line(p.light,.005,[side*.038,1.460,.212],[side*.077,1.463,.202]);
        line(p.hair,.015,[side*.014,1.369,.232],[side*.065,1.377,.209],[side*.112,1.335,.206]);
      }
      oval(p.face,[0,1.451,.208],.026,.049,.033);
      oval(p.light,[0,1.410,.225],.042,.024,.031);
      mesh(beard,p.hair,[emperor?.004:-.014,1.268,.166],farmer?.83:1,emperor?1.18:.91,1);
      for(let i=-2;i<=2;i++) {
        line(p.shade,.008,[i*.031,1.317,.216],[i*.025,1.208,.214],[i*.009,emperor?1.054:1.097,.202]);
      }

      oval(p.hair,[0,1.628,.044],.179,.106,.149);
      if(emperor) {
        block(p.hair,[0,1.752,.044],.329,.083,.286);
        line(p.trim,.023,[-.223,1.791,-.139],[-.203,1.801,.190],[.203,1.801,.190],[.223,1.791,-.139]);
        block(p.hair,[0,1.805,.024],.454,.054,.361);
        for(let bead=-3;bead<=3;bead++) {
          const dx=bead*.052, drop=.082+(.024*(3-Math.abs(bead)));
          line(p.trim,.006,[dx,1.784,.207],[dx,1.784-drop,.212]);
          for(let row=0;row<4;row++) oval(row%2?p.trim:p.light,[dx,1.768-drop*row/4,.212],.012,.015,.013);
        }
        mesh(plaque,p.light,[0,.589,.473],1,1,1,-.12);
        line(p.trim,.007,[-.04,.673,.512],[.005,.845,.512],[.012,.933,.512]);
      } else if(farmer) {
        line(p.trim,.027,[-.155,1.629,.113],[0,1.667,.170],[.155,1.629,.113]);
        for(const side of [-1,1]) mesh(leaf,p.trim,[side*.089,1.643,.130],.78,.80,.68,side*-.46);
        line(p.shade,.021,[.165,.842,.488],[.224,1.034,.478],[.300,1.179,.472]);
        for(const side of [-1,1]) mesh(leaf,p.trim,[.222,.975,.495],.71,.71,.75,side*.65);
      } else {
        oval(p.hair,[0,1.754,.022],.093,.125,.092);
        line(p.trim,.021,[-.206,1.663,.065],[-.141,1.648,.155],[0,1.622,.191],[.145,1.649,.153],[.203,1.672,.059]);
        oval(p.light,[0,1.634,.194],.038,.040,.024);
        block(p.shade,[0,.662,.491],.34,.127,.065);
        line(p.trim,.006,[-.135,.664,.527],[.135,.664,.527]);
        for(const row of [-1,1]) for(const side of [-1,1]) {
          line(p.trim,.006,[side*.029,.664+row*.029,.527],[side*.135,.664+row*.029,.527]);
        }
      }
    };
  }

  const api = { create };
  if(typeof module==='object'&&module.exports) module.exports=api;
  else root.QingchengFigures=api;
})(typeof window==='undefined'?globalThis:window);
