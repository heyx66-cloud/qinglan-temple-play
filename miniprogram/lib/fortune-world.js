/* Quiet mountain courtyard, sharing the r108 avatars/input/navigation with 灯予. */
(function(root){
  'use strict';
  var Base=typeof module==='object'&&module.exports?require('./world3d.js').LanternWorld:root.LanternWorld;
  var PI=Math.PI;
  function clamp(x,a,b){return Math.max(a,Math.min(b,x));}
  function mix(a,b,t){return a+(b-a)*t;}
  function FortuneWorld(T,canvas,options){
    this.fortunePhase='idle';this.fortuneProgress=0;this.fortuneClock=0;
    this.fortuneSpot={x:-4.8,z:2.85};
    Base.call(this,T,canvas,options);
    this.camera.fov=this.width/this.height<.8?66:48;this.camera.updateProjectionMatrix();
    this.player.group.position.set(.8,.44,8.2);this.player.group.rotation.y=PI;
    this._makeFortuneProps();this._makeTemplePlaques();this.resetCamera();this.yaw=this.targetYaw;this.pitch=this.targetPitch;this.distance=this.targetDistance;
    this.setTime('dusk');this._camera(1);this._notify(true);
  }
  FortuneWorld.prototype=Object.create(Base.prototype);FortuneWorld.prototype.constructor=FortuneWorld;
  FortuneWorld.prototype._palette=function(){
    Base.prototype._palette.call(this);
    var colors={ground:'#526354',groundEdge:'#34493f',paperEdge:'#929c92',wall:'#d4d4c8',wallWarm:'#d9d5c7',stone:'#909990',stoneLight:'#b8bcb1',stoneDark:'#626f69',wood:'#594538',woodLight:'#8c7250',woodDark:'#352f27',roof:'#3c4548',roofAlt:'#465156',roofEdge:'#667274',red:'#7b4135',tree:'#655e49',grass:'#697a51'};
    for(var k in colors)this.mat[k].color.set(colors[k]).convertSRGBToLinear();
    this.mat.moss=this._material('#526f45',{shininess:0});this.mat.mossLight=this._material('#7b8d56',{shininess:0});
    this.mat.leaf=this._material('#41664d',{shininess:0});this.mat.leafDark=this._material('#2b4b3a',{shininess:0});this.mat.leafLight=this._material('#63835a',{shininess:0});
    this.mat.bamboo=this._material('#b99b5a',{shininess:8});this.mat.bambooDark=this._material('#56452d',{shininess:0});
    this.mat.earth=this._material('#536555',{shininess:0});this.mat.fern=this._material('#79956a',{shininess:0,side:this.T.DoubleSide});
    this.mat.bambooLeaf=this._material('#466952',{shininess:0,side:this.T.DoubleSide});
    this.mat.mountain.forEach(function(m,i){m.color.set(['#607f76','#7b9990','#a3b9ad'][i%3]).convertSRGBToLinear();});
    this.mat.path.forEach(function(m,i){m.color.set(['#969d95','#a5aaa1','#88958e'][i]).convertSRGBToLinear();m.shininess=22;m.specular.set('#7d8986').convertSRGBToLinear();});
  };
  FortuneWorld.prototype._lighting=function(){
    Base.prototype._lighting.call(this);this.dynamicLights.forEach(function(l){this.scene.remove(l);},this);this.dynamicLights=[];
    this.sun.position.set(-14,22,9);this.sun.shadow.camera.left=-19;this.sun.shadow.camera.right=19;this.sun.shadow.camera.top=19;this.sun.shadow.camera.bottom=-19;
    var light=new this.T.PointLight('#ffd39a',.3,7,2);light.position.set(-4.8,2.5,.7);this.scene.add(light);this.dynamicLights.push(light);
  };
  FortuneWorld.prototype.setTime=function(value){
    this.time=value==='night'?'night':'dusk';var n=this.time==='night';
    this.scene.background.set(n?'#344a48':'#c1d2c8');this.scene.fog.color.set(n?'#344a48':'#c1d2c8');this.scene.fog.density=n?.023:.014;
    this.hemi.color.set(n?'#a5c6bc':'#edf4f4').convertSRGBToLinear();this.hemi.groundColor.set('#8c9690').convertSRGBToLinear();this.hemi.intensity=n?.72:1.02;
    this.sun.color.set(n?'#a9c6cd':'#fff3dc').convertSRGBToLinear();this.sun.intensity=n?.42:1.18;
    this.fill.color.set('#e5edf1').convertSRGBToLinear();this.fill.intensity=.34;
    this.mat.window.emissiveIntensity=n?.7:.16;this.mat.windowSoft.emissiveIntensity=n?.55:.12;
    this.dynamicLights.forEach(function(l){l.intensity=n?.85:.3;});this._notify(true);
  };
  FortuneWorld.prototype._makeDemoVisitors=function(){this.demoEnabled=false;};
  FortuneWorld.prototype._makeSky=function(){};
  FortuneWorld.prototype._makeStaticGlows=function(){};
  FortuneWorld.prototype._buildVillage=function(){
    var m=this.mat,r=this.random;
    this._box(m.ground,0,-.45,0,100,.9,100);
    this._box(m.stoneDark,0,.11,2,19,.55,20);
    // Staggered worn flags and soft planted margins keep the approach readable.
    this._box(m.moss,0,.402,2,18.4,.03,19.4);
    for(var row=0,z=-7.35;z<11.7;z+=.91,row++)for(var x=-8.65;x<8.9;x+=1.58){
      var px=x+(row%2?.68:0),edge=Math.abs(px)>7.1;
      if(px>8.8||edge&&r()<.40)continue;
      this._box(m.path[Math.floor(r()*3)],px+(r()-.5)*.045,.408+(r()-.5)*.008,z,1.48+r()*.045,.06,.83+r()*.035,(r()-.5)*.024);
      if(r()<.23)this._ball(m.moss,px+.70,.443,z,.035,.006,.14+r()*.18);
    }
    // Low enclosing walls leave a broad entrance and keep the courtyard intimate.
    [-9.3,9.3].forEach(function(wallX){this._box(m.wall,wallX,1.34,2,.32,1.8,20);this._box(m.roofEdge,wallX,2.28,2,.48,.14,20.2);this._rectCollider(wallX,2,.34,20,true);this._cameraBox(wallX,1.4,2,.4,1.9,20);},this);
    this._hall(0,-6.4,11,4.5,3.7);
    this._hall(-5.1,-1.0,5.6,3.9,3.05,true);
    // Rear side storeroom balances the open court without filling the approach.
    this._hall(6.8,-4.1,3.6,3.5,2.9);
    this._templeDetails();
    this._box(m.woodLight,-4.8,1.22,1.8,2.65,.18,.88);
    for(var side=-1;side<=1;side+=2){this._box(m.wood,-4.8+side*1.06,.78,1.8,.15,.82,.57);this._box(m.wood,-4.8,1.03,1.8+side*.32,2.25,.15,.08);}
    this._rectCollider(-4.8,1.8,2.65,.88,false);
    this.tableTop=1.31;
    // Stone seat and small basin, with real player contact heights.
    this._box(m.stone,5.1,.86,5.5,2.4,.20,.8);this._box(m.stoneDark,4.3,.64,5.5,.36,.4,.57);this._box(m.stoneDark,5.9,.64,5.5,.36,.4,.57);
    this.seats.push({x:5.1,z:5.5,y:.98,yaw:-PI/2});
    this._post(m.stoneDark,6.8,.74,.6,.66,.6);this._post(m.stone,6.8,1.05,.6,.78,.16);this._post(m.leafDark,6.8,1.14,.6,.59,.025);this._circleCollider(6.8,.6,.78);
    // An open stone entrance keeps the close foreground clear of the player.
    [-2,2].forEach(function(px){this._box(m.stoneDark,px,.64,11,.62,.42,.62);this._box(m.stoneLight,px,.88,11,.74,.12,.74);this._circleCollider(px,11,.32);},this);
    for(var step=0;step<6;step++)this._box(m.stone,0,.36-step*.07,12.15+step*.65,3.4,.2,.72);
    // Mossy rocks and loose grass groups, keeping clear of the navigation aisle.
    for(var i=0;i<38;i++){var rx=(r()>.5?1:-1)*(8+r()*.65),rz=-6+r()*16;this._mossRock(rx,rz,.27+r()*.35);}
    this._forestTree(6.2,2.7,1.2);this._circleCollider(6.2,2.7,.38);
    // Small garden stays to the right of the route and the existing stone seat.
    for(var g=0;g<9;g++){var a=g*2.4,rad=.7+r()*.8;this._fern(6.2+Math.sin(a)*rad,2.7+Math.cos(a)*rad,.42+r()*.28);}
    this._mossRock(7.3,3.8,.64);this._mossRock(7.65,1.5,.46);
    this._forestTree(-8.2,7.5,.9);this._circleCollider(-8.2,7.5,.3);
    for(var tree=0;tree<52;tree++){var tx,tz;if(tree<30){tx=-24+r()*48;tz=-12-r()*20;}else{tx=(tree%2?1:-1)*(11+r()*14);tz=-9+r()*25;}this._forestTree(tx,tz,.95+r()*1.55);}
    for(var grove=0;grove<6;grove++)this._bambooGrove(grove%2?10.6:-10.7,-3+grove*2.7);
    // Backdrop hills are broad softly shaded silhouettes under atmospheric fog.
    for(var layer=0;layer<3;layer++)for(var hill=0;hill<7;hill++){
      this._ball(m.mountain[layer%m.mountain.length],-45+hill*15,2+layer*3,-32-layer*17,11+layer*3,14+Math.sin(hill*2.3)*5+layer*4,12);
    }
    // Raised banks enclose the temple; keep terrain beyond the walkable boundary.
    for(var bank=0;bank<13;bank++){var bx=bank<7?-19+bank*6:(bank%2?15:-15),bz=bank<7?-14:bank*2-9;
      this._ball(m.earth,bx,.15,bz,5.5,2.2+r()*2.1,4.8);this._ball(m.moss,bx-.3,1.3,bz,4.8,1.7,4.1);}
    // Fern-like leaves under the forest canopy, no regular rows.
    for(var f=0;f<70;f++){var fx=(f%2?1:-1)*(8.5+r()*8),fz=-10+r()*25;this._fern(fx,fz,.4+r()*.45);}
  };
  FortuneWorld.prototype._hall=function(x,z,w,d,h,porch){
    var m=this.mat,front=z+d/2;
    this._box(m.stoneDark,x,.49,z,w+.45,.15,d+.5);
    this._box(m.wallWarm,x,h/2+.45,z-.36,w,h,d-.7);
    this._rectCollider(x,z-.36,w,d-.7,true);this._cameraBox(x,h/2+.45,z-.36,w+.1,h+.1,d-.6);
    this._foldRoof(x,h+.52,z,w+.85,d+1.25,1.05);
    this._cameraBox(x,h+1.18,z,w+1.7,1.6,d+1.6);
    this._box(m.woodDark,x,h+.35,front+.25,w+.5,.23,.22);
    var columns=porch?3:5;
    for(var c=0;c<columns;c++){var xx=x-w/2+.25+c*(w-.5)/(columns-1);this._post(m.red,xx,h/2+.47,front+.28,.105,h);this._post(m.stoneDark,xx,.58,front+.28,.18,.26);this._circleCollider(xx,front+.28,.12);}
    for(var bay=0;bay<(porch?2:3);bay++){
      var bx=x+(bay-(porch?.5:1))*(porch?2.15:2.9),bz=front-.035;
      this._box(m.woodDark,bx,1.78,bz,porch?1.62:2.18,2.43,.12);
      this._box(m.windowSoft,bx,2.02,bz+.07,porch?1.34:1.91,1.65,.025);
      for(var line=-3;line<=3;line++)this._box(m.wood,bx+line*(porch?.19:.27),2.03,bz+.1,.035,1.72,.05);
      for(var row=-2;row<=2;row++)this._box(m.wood,bx,2.02+row*.31,bz+.105,porch?1.45:2.02,.035,.05);
      this._box(m.wood,bx,1.02,bz+.11,porch?1.5:2.05,.62,.07);
    }
    if(porch){
      // Extend the shade above the signing table without blocking the player's approach.
      this._foldRoof(x,h+.08,front+.65,w+.9,2.2,.40);
      this._cameraBox(x,h+.36,front+.65,w+1,.7,2.3);
    }
  };
  FortuneWorld.prototype._templeDetails=function(){
    var m=this.mat;
    // A modest upper roof, ridge ends and deep timber lintels mark the main hall.
    this._foldRoof(0,5.03,-6.4,6.8,3.4,.70);
    this._cameraBox(0,5.5,-6.4,7,.98,3.7);
    this._box(m.woodDark,0,4.93,-6.4,5.9,.45,2.75);
    this._box(m.woodDark,0,3.42,-3.74,2.95,.77,.17);
    this._box(m.woodLight,0,3.42,-3.63,2.78,.62,.045);
    this._box(m.woodDark,0,3.42,-3.595,2.66,.51,.025);
    this._box(m.woodDark,-5.1,2.91,2.85,1.73,.51,.13);
    [-.60,.60].forEach(function(dx){
      this._beam(m.woodDark,[-5.1+dx,3.30,2.55],[-5.1+dx,3.28,2.85],.025);
      this._beam(m.woodDark,[-5.1+dx,3.28,2.85],[-5.1+dx,3.14,2.85],.025);
    },this);
    [-1,1].forEach(function(side){
      this._box(m.red,side*1.35,1.85,-3.69,.13,2.7,.12);
      for(var k=0;k<4;k++)this._box(m.woodLight,side*1.35,1.5+k*.31,-3.61,.055,.075,.025);
    },this);
    // Bracket arms support the eaves; roof corners lift gently, without huge spikes.
    [[0,-6.4,11,4.5,3.7],[-5.1,-1,5.6,3.9,3.05],[6.8,-4.1,3.6,3.5,2.9]].forEach(function(h){
      var x=h[0],z=h[1],w=h[2],d=h[3],y=h[4],front=z+d/2;
      for(var i=0;i<4;i++){var bx=x-w*.42+i*w*.28;
        this._box(m.wood,bx,y+.15,front+.30,.44,.13,.65);
        this._beam(m.wood,[bx,y-.15,front+.20],[bx,y+.28,front+.65],.055);
      }
      for(var end=-1;end<=1;end+=2)for(var side=-1;side<=1;side+=2){
        var ex=x+end*(w+.85)/2,ez=z+side*(d+1.25)/2;
        this._beam(m.roof,[ex-end*.65,y+.66,ez],[ex,y+.77,ez],.095);
        this._beam(m.roof,[ex,y+.77,ez],[ex+end*.30,y+.97,ez-side*.08],.075);
      }
    },this);
    // A small covered bronze bell beside the main hall adds a distinct silhouette.
    this._box(m.woodDark,4.5,1.7,-2.7,.13,2.55,.14);
    this._box(m.woodDark,5.8,1.7,-2.7,.13,2.55,.14);
    this._box(m.wood,5.15,2.95,-2.7,1.58,.16,.24);
    this._beam(m.woodDark,[5.15,2.9,-2.7],[5.15,2.55,-2.7],.025);
    this._post(m.bambooDark,5.15,2.25,-2.7,.33,.54);
    this._post(m.woodLight,5.15,1.98,-2.7,.40,.07);
    this._rectCollider(5.15,-2.7,1.6,.7,true);
  };
  FortuneWorld.prototype._makeTemplePlaques=function(){
    // Text is drawn locally, never baked into an AI image; Node tests need no DOM.
    if(typeof document==='undefined'||!document.createElement)return;
    var T=this.T,self=this;
    [['青岚观',0,3.42,-3.575,2.48,.47],['听风廊',-5.1,2.91,2.922,1.52,.39]].forEach(function(p){
      var canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;var ctx=canvas.getContext('2d');if(!ctx)return;
      ctx.fillStyle='#ddc99a';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='149px KaiTi, STKaiti, serif';
      var chars=p[0].split('');chars.forEach(function(ch,i){ctx.fillText(ch,512+(i-(chars.length-1)/2)*223,136);});
      var texture=new T.CanvasTexture(canvas);texture.encoding=T.sRGBEncoding;self.textures.push(texture);
      var material=new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false});self.materials.push(material);
      var geometry=new T.PlaneGeometry(p[4],p[5]);self.geometries.push(geometry);
      var plaque=self._mesh(geometry,material,self.scene,p[1],p[2],p[3]);plaque.castShadow=false;plaque.name='temple-plaque-'+p[0];
    });
  };
  FortuneWorld.prototype._mossRock=function(x,z,s){
    var m=this.mat,r=this.random,y=.43;
    this._put(this.geo.rock,m.stoneDark,x,y+s*.22,z,s,s*.60,s*.78,0,r()*6,0);
    this._ball(m.moss,x-.08*s,y+s*.60,z-.10*s,s*.83,s*.12,s*.63);
    this._circleCollider(x,z,s);
  };
  FortuneWorld.prototype._fern=function(x,z,s){
    var m=this.mat,r=this.random;
    for(var leaf=0;leaf<5;leaf++){var a=leaf*2.4+r()*.4,ex=x+Math.sin(a)*s,ez=z+Math.cos(a)*s;
      this._beam(m.mossLight,[x,.46,z],[ex,.46+s*.48,ez],.018);
      for(var pair=1;pair<=3;pair++){var u=pair/4,cx=mix(x,ex,u),cz=mix(z,ez,u),cy=.46+s*.48*u,w=s*.30*(1-u*.5);
        for(var side=-1;side<=1;side+=2)this._put(this.geo.leaf,m.fern,cx+Math.cos(a)*w*side*.4,cy,cz-Math.sin(a)*w*side*.4,w*3,s*.44,1,-PI/2,0,a+side*1.1);
      }
    }
  };
  FortuneWorld.prototype._bambooGrove=function(x,z){
    var m=this.mat,r=this.random;
    for(var i=0;i<5;i++){var bx=x+(r()-.5)*1.6,bz=z+(r()-.5)*1.8,h=3+r()*2;
      this._beam(m.moss,[bx,.1,bz],[bx+.15,h,bz-.1],.048);
      for(var joint=.7;joint<h;joint+=.65)this._post(m.mossLight,bx+.15*joint/h,joint,bz-.1*joint/h,.057,.045);
      for(var branch=0;branch<3;branch++){var a=r()*PI*2,by=h*(.58+branch*.14),ex=bx+Math.sin(a)*.8,ez=bz+Math.cos(a)*.8;
        this._beam(m.moss,[bx,by,bz],[ex,by+.2,ez],.018);
        for(var leaf=0;leaf<4;leaf++)this._put(this.geo.leaf,m.bambooLeaf,ex+(r()-.5)*.6,by+.20+r()*.15,ez+(r()-.5)*.6,.7,.72,1,-PI/2,0,a+leaf*.7);
      }
    }
  };
  FortuneWorld.prototype._forestTree=function(x,z,s){
    var m=this.mat,r=this.random,h=4.8*s;
    this._beam(m.tree,[x,.1,z],[x-.23*s,h,z+.1],.17*s);
    for(var root=0;root<4;root++){var ra=root*1.57;this._beam(m.tree,[x,.55,z],[x+Math.sin(ra)*.52*s,.23,z+Math.cos(ra)*.52*s],.09*s);}
    for(var b=0;b<5;b++){var a=b*2.4+r()*.4,by=h*(.68+b*.045),bx=x+Math.sin(a)*(1.05+r()*.5)*s,bz=z+Math.cos(a)*1.2*s;
      this._beam(m.tree,[x-.1*s,h*.51,z],[bx,by,bz],.065*s);
      for(var cluster=0;cluster<3;cluster++){var cx=bx+(r()-.5)*1.1*s,cz=bz+(r()-.5)*s;
        this._ball(cluster===2?m.leafLight:b%2?m.leaf:m.leafDark,cx,by+(cluster*.22)*s,cz,(.65+r()*.25)*s,(.35+r()*.23)*s,(.62+r()*.3)*s);
      }
    }
    this._ball(m.leaf,x-.23*s,h*.98,z,.83*s,.7*s,.86*s);
  };
  FortuneWorld.prototype._inPond=function(){return false;};
  FortuneWorld.prototype._heightAt=function(x,z){
    if(z<=11.8)return .44;
    // Match the highest overlapping tread at each step, including the last tread.
    return .46-clamp(Math.ceil((z-12.51)/.65),0,5)*.07;
  };
  FortuneWorld.prototype._walkable=function(x,z,r){
    if(x< -8.85||x>8.85||z< -8.5||z>15.4)return false;
    if(z>11.7&&Math.abs(x)>1.4)return false;
    return Base.prototype._walkable.call(this,x,z,r);
  };
  FortuneWorld.prototype.resetCamera=function(){this.targetYaw=.22;this.targetPitch=.30;this.targetDistance=14.2;};
  FortuneWorld.prototype.resize=function(width,height,dpr){
    Base.prototype.resize.call(this,width,height,dpr);
    if(this.dead||!(width>0&&height>0))return;
    // More vertical field keeps the temple and side corridor in portrait framing.
    this.camera.fov=width/height<.8?66:48;this.camera.updateProjectionMatrix();
  };
  FortuneWorld.prototype._makeFortuneProps=function(){
    var T=this.T,self=this;
    function geo(g){self.geometries.push(g);return g;}
    this.cupGroup=new T.Group();this.cupGroup.name='fortune-bamboo-cup';this.scene.add(this.cupGroup);
    var cylinder=geo(new T.CylinderGeometry(.22,.205,.46,24,1,true));
    this._mesh(cylinder,this.mat.bamboo,this.cupGroup,0,0,0,1,1,1);
    var inner=geo(new T.CylinderGeometry(.195,.195,.39,24,1,true));inner.scale(-1,1,1);
    this._mesh(inner,this.mat.bambooDark,this.cupGroup,0,.02,0,1,1,1);
    var ring=geo(new T.TorusGeometry(.213,.021,6,24));
    [-.19,.23].forEach(function(y){var rim=self._mesh(ring,self.mat.bambooDark,self.cupGroup,0,y,0,1,1,1);rim.rotation.x=PI/2;});
    this._mesh(this.geo.cylinder,this.mat.bambooDark,this.cupGroup,0,-.22,0,.205,.025,.205);
    this.cupSticks=[];
    for(var i=0;i<11;i++){var a=i*2.4,rad=.05+.10*(i%3)/2;
      var stick=this._mesh(this.geo.box,i%3?this.mat.bamboo:this.mat.woodLight,this.cupGroup,Math.sin(a)*rad,.22+(i%4)*.028,Math.cos(a)*rad,.042,.58,.021);
      stick.rotation.z=Math.sin(a)*.13;stick.rotation.x=Math.cos(a)*.10;this.cupSticks.push(stick);
    }
    this.fallenStick=new T.Group();this.fallenStick.name='fortune-drawn-stick';this.scene.add(this.fallenStick);
    this._mesh(this.geo.box,this.mat.bamboo,this.fallenStick,0,0,0,.075,.70,.027);
    this._mesh(this.geo.box,this.mat.red,this.fallenStick,0,.25,.015,.076,.12,.006);
    this.fallenStick.visible=false;this._restCup();
  };
  FortuneWorld.prototype._restCup=function(){if(this.cupGroup){this.cupGroup.position.set(-4.8,this.tableTop+.235,1.8);this.cupGroup.rotation.set(0,0,0);this.cupGroup.visible=true;}if(this.cupSticks)this.cupSticks.forEach(function(s){s.visible=true;});};
  FortuneWorld.prototype.requestFortune=function(){
    if(this.dead||!this.ready||this.fortunePhase!=='idle'||this.avatarPreview)return false;
    this.stopNavigation();var p=this.fortuneSpot;
    if(!Base.prototype._goTo.call(this,p.x,p.z))return false;
    this.fortunePhase='walking';this.fortuneClock=0;this.fortuneProgress=0;this._notify(true);return true;
  };
  FortuneWorld.prototype.finishFortune=function(){
    if(this.dead)return false;Base.prototype.stopNavigation.call(this);this.fortunePhase='idle';this.fortuneProgress=0;this.fortuneClock=0;this.launchPoseUntil=0;
    if(this.fallenStick)this.fallenStick.visible=false;this._restCup();this.resetCamera();this._notify(true);return true;
  };
  FortuneWorld.prototype.setMove=function(x,y){if(this.fortunePhase!=='idle')return;Base.prototype.setMove.call(this,x,y);};
  FortuneWorld.prototype._goTo=function(x,z){if(this.fortunePhase!=='idle')return false;return Base.prototype._goTo.call(this,x,z);};
  FortuneWorld.prototype.setAvatarStyle=function(style){if(this.fortunePhase!=='idle')return false;return Base.prototype.setAvatarStyle.call(this,style);};
  FortuneWorld.prototype.setAvatarPreview=function(enabled){if(this.fortunePhase!=='idle')return false;return Base.prototype.setAvatarPreview.call(this,enabled);};
  FortuneWorld.prototype.action=function(name){if(this.fortunePhase!=='idle')return;Base.prototype.action.call(this,name);};
  FortuneWorld.prototype.pointerDown=function(x,y){if(this.fortunePhase!=='idle')return;Base.prototype.pointerDown.call(this,x,y);};
  FortuneWorld.prototype.teleport=function(name){var points={gate:[0,13.5],pavilion:[-4.8,2.85],tea:[4.7,6.3],pond:[2,1],release:[-4.8,2.85]};return points[name]?this._goTo(points[name][0],points[name][1]):false;};
  FortuneWorld.prototype._updatePlayer=function(dt){
    if(this.fortunePhase==='shaking')this.launchPoseUntil=this.elapsed+1;
    Base.prototype._updatePlayer.call(this,dt);
    this._updateFortune(dt);
  };
  FortuneWorld.prototype._updateFortune=function(dt){
    if(!this.cupGroup)return;
    var phase=this.fortunePhase,p=this.player.group.position;
    if(phase==='walking'){
      this.fortuneClock+=dt;
      if(Math.hypot(p.x-this.fortuneSpot.x,p.z-this.fortuneSpot.z)<.3){
        Base.prototype.stopNavigation.call(this);p.x=this.fortuneSpot.x;p.z=this.fortuneSpot.z;this.fortunePhase='shaking';this.fortuneClock=0;this.playerAction='stand';this.player.group.rotation.y=PI;this._notify(true);
      }else if(!this.route.length||this.fortuneClock>30){this.finishFortune();if(this.options.onError)this.options.onError('暂时走不到签桌，请换个位置再试。');}
    }else if(phase==='shaking'){
      this.fortuneClock+=dt;this.fortuneProgress=clamp(this.fortuneClock/3.8,0,1);
      this.player.group.updateMatrixWorld(true);
      var hands=this.player.hands,a=new this.T.Vector3(),b=new this.T.Vector3();hands[0].getWorldPosition(a);hands[1].getWorldPosition(b);
      var pulse=this.fortuneClock<2.75?Math.sin(this.fortuneClock*19)*.055:0;
      this.cupGroup.position.copy(a.add(b).multiplyScalar(.5));this.cupGroup.position.y+=.18+pulse;
      this.cupGroup.rotation.set(this.fortuneClock<2.75?Math.sin(this.fortuneClock*19)*.11:-.30,0,Math.sin(this.fortuneClock*9)*.04);
      this.player.arms.forEach(function(arm){arm.rotation.x+=pulse*.4;});
      if(this.fortuneClock>=2.75){
        this.cupSticks[0].visible=false;this.fallenStick.visible=true;var u=clamp((this.fortuneClock-2.75)/.78,0,1);
        this.fallenStick.position.set(mix(this.cupGroup.position.x,-4.3,u),mix(this.cupGroup.position.y+.45,this.tableTop+.045,u)+Math.sin(u*PI)*.28,mix(this.cupGroup.position.z,2.01,u));
        this.fallenStick.rotation.set(-PI/2*u,0,.3*u);
      }
      if(this.fortuneClock>=3.8){this.fortunePhase='fallen';this._restCup();this.cupSticks[0].visible=false;this.launchPoseUntil=0;this._notify(true);if(typeof this.options.onFortuneReady==='function')this.options.onFortuneReady();}
    }else if(phase==='fallen')this.launchPoseUntil=0;
  };
  FortuneWorld.prototype._camera=function(dt){
    if(this.fortunePhase==='shaking'||this.fortunePhase==='fallen'){
      var t=Math.min(1,dt*2.8),look=new this.T.Vector3(-4.65,1.65,2.35),pos=new this.T.Vector3(-.45,3.25,4.8);
      this.cameraLook.lerp(look,t);this.camera.position.lerp(pos,t);this.camera.lookAt(this.cameraLook);this.camera.updateMatrixWorld();return;
    }
    Base.prototype._camera.call(this,dt);
  };
  FortuneWorld.prototype.getState=function(){
    var s=Base.prototype.getState.call(this),p=s.position;
    s.location=p.z>10?'山门石阶':p.x< -2&&p.z<5?'听风廊':'青岚小院';
    s.fortunePhase=this.fortunePhase||'idle';s.fortuneProgress=this.fortuneProgress||0;return s;
  };
  if(typeof module==='object'&&module.exports)module.exports={FortuneWorld:FortuneWorld};else root.FortuneWorld=FortuneWorld;
})(typeof window!=='undefined'?window:globalThis);
