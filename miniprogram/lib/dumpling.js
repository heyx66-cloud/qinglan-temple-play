/* Blender-authored round characters. Synchronous data works in browsers and WeChat. */
(function(root){
  'use strict';
  var DATA=typeof module==='object'&&module.exports?require('./dumpling-data.js'):root.DumplingData;
  var chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',lookup=[];
  for(var i=0;i<chars.length;i++)lookup[chars.charCodeAt(i)]=i;
  function bytes(text){
    var padding=text.endsWith('==')?2:text.endsWith('=')?1:0;
    var output=new Uint8Array(text.length/4*3-padding),at=0;
    for(var n=0;n<text.length;n+=4){
      var v=(lookup[text.charCodeAt(n)]<<18)|(lookup[text.charCodeAt(n+1)]<<12)|((lookup[text.charCodeAt(n+2)]||0)<<6)|(lookup[text.charCodeAt(n+3)]||0);
      if(at<output.length)output[at++]=v>>16&255;
      if(at<output.length)output[at++]=v>>8&255;
      if(at<output.length)output[at++]=v&255;
    }
    return output;
  }
  function assets(world,style){
    var T=world.T,cache=world.dumplingAssets||(world.dumplingAssets={geometry:{},styles:{}});
    if(cache.styles[style])return cache.styles[style];
    var spec=DATA.styles[style],materials={};
    Object.keys(spec.materials).forEach(function(key){
      var src=spec.materials[key],m=new T.MeshStandardMaterial({roughness:src.roughness,metalness:0,vertexColors:src.vertexColors?T.VertexColors:T.NoColors});
      // Blender node and vertex colors are already linear; do not convert them twice.
      m.color.setRGB(src.color[0],src.color[1],src.color[2]);
      materials[key]=m;world.materials.push(m);
    });
    spec.parts.forEach(function(part){
      if(cache.geometry[part.buffer])return;
      var src=DATA.buffers[part.buffer],packed=bytes(src.v),dv=new DataView(packed.buffer),positions=new Float32Array(src.count*3),normals=new Float32Array(src.count*3),colors=new Float32Array(src.count*3);
      for(var j=0;j<src.count;j++)for(var axis=0;axis<3;axis++){
        positions[j*3+axis]=dv.getInt16(j*15+axis*2,true)/DATA.scale;
        normals[j*3+axis]=dv.getInt16(j*15+6+axis*2,true)/32767;
        colors[j*3+axis]=dv.getUint8(j*15+12+axis)/255;
      }
      var raw=bytes(src.i),iv=new DataView(raw.buffer),indices=new Uint16Array(raw.length/2);
      for(var k=0;k<indices.length;k++)indices[k]=iv.getUint16(k*2,true);
      var geometry=new T.BufferGeometry();
      geometry.addAttribute('position',new T.BufferAttribute(positions,3));geometry.addAttribute('normal',new T.BufferAttribute(normals,3));
      geometry.addAttribute('color',new T.BufferAttribute(colors,3));geometry.setIndex(new T.BufferAttribute(indices,1));
      geometry.computeBoundingSphere();cache.geometry[part.buffer]=geometry;world.geometries.push(geometry);
    });
    cache.styles[style]={spec:spec,materials:materials};return cache.styles[style];
  }
  function createDumpling(world,style){
    style=style==='boy'?'boy':'girl';
    var T=world.T,a=assets(world,style),spec=a.spec,group=new T.Group(),body=new T.Group(),head=new T.Group(),joints={body:body,head:head};
    group.add(body);body.add(head);head.position.fromArray(spec.pivots.head);
    var arms=[],legs=[],feet=[],eyes=[],hands=[],closedEyes=[],solidBody=null;
    function pivot(name,parent,parentName){
      var node=new T.Group();node.position.fromArray(spec.pivots[name]);
      if(parentName)node.position.sub(new T.Vector3().fromArray(spec.pivots[parentName]));
      parent.add(node);joints[name]=node;return node;
    }
    ['L','R'].forEach(function(side){
      arms.push(pivot('arm'+side,body));legs.push(pivot('leg'+side,group));
      feet.push(pivot('foot'+side,joints['leg'+side],'leg'+side));
      eyes.push(pivot('eye'+side,head,'head'));hands.push(pivot('hand'+side,joints['arm'+side],'arm'+side));
    });
    spec.parts.forEach(function(part){
      var mesh=new T.Mesh(world.dumplingAssets.geometry[part.buffer],a.materials[part.material]);
      mesh.castShadow=part.joint.indexOf('eye')!==0;mesh.receiveShadow=false;
      joints[part.joint].add(mesh);
      if(part.joint==='body'&&part.material==='cotton coat')solidBody=mesh;
    });
    var lidGeometry=world.dumplingAssets.lid;
    if(!lidGeometry){
      var points=[];for(var i=0;i<=8;i++){var x=(i/8-.5)*.075;points.push(new T.Vector3(x,-.007*Math.cos(x/.0375*Math.PI/2),.021));}
      lidGeometry=new T.TubeBufferGeometry(new T.CatmullRomCurve3(points),8,.0026,4,false);
      world.dumplingAssets.lid=lidGeometry;world.geometries.push(lidGeometry);
    }
    eyes.forEach(function(eye,index){var lid=new T.Mesh(lidGeometry,a.materials['espresso eyes']);lid.position.copy(eye.position);lid.rotation.y=index===0?-.35:.35;head.add(lid);lid.visible=false;closedEyes.push(lid);});
    var actor={group:group,body:body,head:head,arms:arms,legs:legs,feet:feet,eyes:eyes,hands:hands,closedEyes:closedEyes,solidBody:solidBody,
      labelHeight:1.99,holdLift:.27,holdReach:.035,lanternScale:.88,style:style==='boy'?'boy':'traveler',name:'dumpling-'+style,
      phase:0,state:'stand',gait:0,target:null,scale:1,isPlayer:true,seatHipHeight:.20,sitBodyDrop:.12,groundSitDrop:.20,sitLegAngle:-1.5};
    var footTarget=new T.Quaternion();
    actor.animate=function(dt,action,elapsed,gait,holding){
      var t=Math.min(1,dt*10);
      eyes.forEach(function(eye,index){var shut=eye.scale.y<.22;eye.visible=!shut;closedEyes[index].visible=shut;});
      head.rotation.x+=( (holding?-.07:action==='greet'?-.025:0)-head.rotation.x)*t;
      feet.forEach(function(foot,index){
        if(action==='sit')footTarget.copy(legs[index].quaternion).inverse();else footTarget.set(0,0,0,1);
        foot.quaternion.slerp(footTarget,t);
      });
    };
    return actor;
  }
  var api={createDumpling:createDumpling};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Dumpling=api;
})(typeof window!=='undefined'?window:this);
