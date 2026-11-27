/* Landmark ginkgo. Original curves and leaf clusters, in local coordinates.
 * Crown structure and leaf form: Kew Ginkgo biloba / USDA NRCS plant guide.
 */
(function (root) {
  'use strict';

  const ROOTS = [
    [[-.13,.47,.15],[-.73,.18,.28],[-1.26,-.04,.64]],
    [[.14,.36,.29],[.61,.17,.83],[1.05,-.06,1.12]],
    [[.16,.36,-.18],[.82,.12,-.43],[1.46,-.06,-.79]],
    [[-.19,.29,-.14],[-.63,.12,-.51],[-.96,-.06,-1.04]],
    [[-.20,.30,.32],[-.31,.15,.80],[-.48,-.06,1.33]]
  ];
  const WISH_LIMBS = [
    [[-.15,2.42,.08],[-.95,2.51,.50],[-1.99,2.65,1.18],[-3.02,3.26,1.34]],
    [[.05,2.75,-.07],[.95,2.93,.34],[1.79,3.18,.95],[2.92,3.84,1.26]],
    [[.07,3.37,-.10],[.88,3.57,-.77],[1.64,4.05,-1.26],[2.79,4.61,-1.58]],
    [[-.16,3.36,-.13],[-.91,3.62,-.79],[-1.62,4.14,-1.48],[-2.44,4.46,-1.70]]
  ];
  const CROWN_LIMBS = [
    [[-.13,3.66,-.13],[-1.40,4.01,.02],[-2.58,4.46,.21],[-3.87,5.13,.41]],
    [[-.03,3.91,-.23],[1.20,4.24,.15],[2.52,4.63,.44],[3.75,5.29,.89]],
    [[-.08,4.18,-.24],[-.28,4.72,-1.47],[-1.13,5.27,-2.48],[-1.77,5.79,-2.65]],
    [[.06,4.54,-.21],[.25,4.87,.96],[.58,5.47,1.87],[.90,5.91,2.16]],
    [[.19,4.86,-.30],[1.16,5.34,-.91],[2.16,5.88,-1.21],[2.88,6.45,-1.29]],
    [[.16,5.07,-.24],[-.83,5.34,-.18],[-1.75,6.16,.50],[-2.39,6.65,.71]],
    [[.31,5.49,-.34],[.76,5.87,-1.22],[1.22,6.41,-2.06],[1.33,7.15,-2.29]],
    [[.42,5.93,-.29],[.57,6.39,.53],[.23,6.97,1.06],[.17,7.55,1.32]],
    [[.46,6.11,-.24],[.12,6.69,-.84],[-.36,7.09,-1.18],[-.64,7.69,-1.27]],
    [[-.10,4.30,-.24],[-1.09,4.78,-.89],[-2.35,5.41,-1.52],[-3.30,6.00,-1.67]],
    [[.12,4.53,-.25],[.95,5.02,.47],[1.96,5.60,1.40],[2.57,6.11,2.15]],
    [[.27,5.27,-.27],[-.41,5.62,.34],[-.98,6.22,1.44],[-1.89,6.73,1.94]],
    [[.37,5.72,-.30],[1.10,6.09,.15],[1.75,6.52,.31],[2.24,7.04,.57]],
    [[.45,6.10,-.24],[-.14,6.38,-.20],[-.92,6.92,-.52],[-1.72,7.27,-.58]],
    [[.55,6.49,-.25],[.59,6.82,-.17],[.86,7.37,.02],[1.13,7.78,.31]],
    [[-.02,4.85,-.27],[-.85,5.49,.42],[-1.84,6.29,1.12],[-2.95,6.84,1.43]],
    [[.25,5.28,-.28],[1.14,5.70,-.51],[2.08,6.29,-.76],[2.80,6.98,-.97]]
  ];

  // Tileable ridges and broken fissures, baked once in sRGB. The mips soften fine bark at distance.
  function barkMaterial(world) {
    const T=world.T, width=128,height=256,data=new Uint8Array(width*height*4), tau=2*Math.PI;
    const columns=7,rows=4;
    const cells=Array.from({length:columns*rows},(_,i)=>[
      .18+.64*((i*17+9)%29)/29,.16+.68*((i*41+23)%37)/37,Math.sin(i*2.47)
    ]);
    for(let row=0;row<height;row++) for(let col=0;col<width;col++) {
      const u=col/width,v=row/height;
      const wave=Math.sin(tau*(2*u+v))*.17+.07*Math.sin(tau*(7*u-3*v));
      const cx=u*columns+wave,cy=v*rows+.12*Math.sin(tau*(u+2*v));
      let near=5,second=5,pigment=0;
      for(let y=Math.floor(cy)-1;y<=Math.floor(cy)+1;y++) for(let x=Math.floor(cx)-1;x<=Math.floor(cx)+1;x++){
        const cell=cells[((y%rows+rows)%rows)*columns+(x%columns+columns)%columns];
        const dist=(cx-x-cell[0])**2+(cy-y-cell[1])**2;
        if(dist<near){second=near;near=dist;pigment=cell[2];}
        else if(dist<second)second=dist;
      }
      const gap=second-near;
      const fissure=Math.max(0,1-gap/.16),lip=Math.max(0,1-Math.abs(gap-.22)/.11);
      const fiber=Math.sin(tau*(19*u+wave))*.55+Math.sin(tau*(37*u+2*wave))*.25;
      const tone=7*pigment-34*fissure+10*lip+5*fiber+4*Math.sin(tau*(2*u+v));
      const i=(row*width+col)*4;
      data[i]=117+tone;data[i+1]=103+tone;data[i+2]=85+tone;data[i+3]=255;
    }
    const map=new T.DataTexture(data,width,height,T.RGBAFormat);
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.generateMipmaps=true;map.minFilter=T.LinearMipMapLinearFilter;map.magFilter=T.LinearFilter;
    map.encoding=T.sRGBEncoding;map.needsUpdate=true;world.textures.push(map);
    return world._material('#ffffff',{map,shininess:1});
  }

  function sweep(world,points,thick,tip,sides,steps,material=world.mat.ginkgoBark) {
    const T=world.T, tube=new T.Geometry(), curve=new T.CatmullRomCurve3(points);
    const frame=curve.computeFrenetFrames(steps,false);
    const repeats=Math.max(1,Math.round(2*Math.PI*thick/.78)), length=curve.getLength()/1.82;
    for(let i=0;i<=steps;i++) {
      const t=i/steps, center=curve.getPointAt(t);
      const radius=tip+(thick-tip)*Math.pow(1-t,1.16);
      for(let j=0;j<sides;j++) {
        const a=j/sides*Math.PI*2, irregular=1+.09*Math.sin(j*2.16+i*.23);
        tube.vertices.push(center.clone().addScaledVector(frame.normals[i],Math.cos(a)*radius*irregular)
          .addScaledVector(frame.binormals[i],Math.sin(a)*radius*irregular));
      }
      if(!i)continue;
      for(let j=0;j<sides;j++) {
        const a=(i-1)*sides+j,b=(i-1)*sides+(j+1)%sides,c=a+sides,d=b+sides;
        tube.faces.push(new T.Face3(a,b,c),new T.Face3(b,d,c));
        if(material.map) {
          const uv=(side,ring)=>new T.Vector2(side*repeats/sides,ring*length/steps);
          tube.faceVertexUvs[0].push([uv(j,i-1),uv(j+1,i-1),uv(j,i)],
            [uv(j+1,i-1),uv(j+1,i),uv(j,i)]);
        }
      }
    }
    tube.computeFaceNormals(); tube.computeVertexNormals();
    world._put(tube,material,0,0,0);
    tube.dispose();
    return curve;
  }

  function build(world,x,z) {
    const T=world.T, ground=world._heightAt(x,z), mat=world.mat, leaf=world.leafSprigs.ginkgo;
    function form(points,tall=false) {
      return points.map(([px,py,pz])=>{
        const rise=tall?Math.max(0,py-3.6):0;
        const spread=1+Math.min(.34,rise*.09);
        return new T.Vector3(x+px*spread*(tall?1.13:1),ground+py+rise*.62,z+pz*spread);
      });
    }
    const trunk=form([[0,-.12,0],[-.20,.82,.12],[-.31,2.06,.04],[-.14,3.33,-.15],
      [.13,4.65,-.28],[.45,5.90,-.31],[.50,6.90,-.23],[.67,7.72,-.23]],true);
    sweep(world,trunk,.64,.022,16,32);
    ROOTS.forEach(points=>sweep(world,form(points),.23,.013,7,7));
    // Branching coordinates are deterministic so framing and wish attachment can be reproduced.
    let seed=235112;
    const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    const wish=WISH_LIMBS.map((points,i)=>sweep(world,form(points),i===0?.21:.17,.021,8,12));
    const high=CROWN_LIMBS.map((points,i)=>sweep(world,form(points,true),Math.max(.08,.29-i*.017),.022,8,15));
    // Leave skylights between boughs; a few short shoots fill the inner crown.
    high.slice(5).forEach((bough,index)=>{
      for(let i=0;i<8;i++) {
        const p=bough.getPointAt(.45+(i+.5)/16);
        const angle=i*2.399+index*.53, spread=.22+random()*.62;
        const size=.68+random()*.44;
        world._put(leaf,mat.ginkgoSprigs[i%4===0?1:0],p.x+Math.cos(angle)*spread,
          p.y+.49+(random()-.5)*.59,p.z+Math.sin(angle)*spread,size,size,size,
          (random()-.5)*1.54,angle,(random()-.5)*1.38);
      }
    });
    // Pendant spurs near the wish ribbons are visible from below.
    wish.forEach((bough,index)=>{
      for(let j=0;j<5;j++){
        // The front limb carries the player's four tags between t=.34 and .64.
        // Keep its leaf fans above the ribbon line and clustered at the ends.
        const t=index===0?(j<2?.11+.06*j:.92+.035*(j-2)):.56+.08*j;
        const base=bough.getPointAt(t),tip=base.clone();
        tip.x+=(j%2?1:-1)*.18;tip.y+=index===0?.14:-.18;tip.z+=index===0?-.12:.26;
        world._beam(mat.tree,base.toArray(),tip.toArray(),.014);
        world._put(leaf,mat.ginkgoSprigs[1+(j+index)%2],tip.x,tip.y,tip.z,.74,.73,.77,.35,j*2.4,.25);
      }
    });
    const crown=high.concat(wish.slice(1));
    crown.forEach((bough,index)=>{
      const late=index>=high.length, shoots=late?3:7, clusters=late?4:6;
      for(let i=0;i<shoots;i++) {
        const t=(late?.46:.26)+(late?.50:.71)*(i+.24+random()*.38)/shoots;
        const start=bough.getPointAt(t), along=bough.getTangentAt(t);
        const side=new T.Vector3(along.z,0,-along.x).normalize().multiplyScalar(i%2?1:-1);
        const reach=(.54+random()*.79)*(late?.72:1);
        const tip=start.clone().addScaledVector(side,reach).addScaledVector(along,.38+random()*.41);
        tip.y+=.26+random()*.70;
        const middle=start.clone().lerp(tip,.55).addScaledVector(along,.10);
        middle.y-=.09;
        const shoot=sweep(world,[start,middle,tip],.047,.008,5,5,mat.tree);
        for(let j=0;j<clusters;j++) {
          const p=shoot.getPointAt(.15+j*.83/(clusters-1)), s=(.80+random()*.70)*(j===clusters-1?.82:1);
          p.addScaledVector(side,(j%2?1:-1)*(.10+random()*.29));
          p.y+=(random()-.40)*.46;
          const color=late?1+(i+j)%2:(i+index)%4===0?0:(j+index)%3;
          world._put(leaf,mat.ginkgoSprigs[color],p.x,p.y,p.z,s,s,s,
            (random()-.5)*1.55,random()*Math.PI*2,(random()-.5)*1.65);
        }
      }
    });
    // Secondary forks above the wish limb. Alternate sides and terminal heights
    // to keep the windows of sky between adjacent leaders.
    high.forEach((limb,i)=>{
      const base=limb.getPointAt(.52+(i%3)*.09), tangent=limb.getTangentAt(.63);
      const side=new T.Vector3(tangent.z,0,-tangent.x).normalize().multiplyScalar(i%2?1:-1);
      const elbow=base.clone().addScaledVector(side,.40).addScaledVector(tangent,.21);
      const end=elbow.clone().addScaledVector(side,.38+(i%3)*.18);
      elbow.y+=.22;end.y+=.75+(i%4)*.13;
      const fork=sweep(world,[base,elbow,end],.061,.011,5,5,mat.tree);
      for(let k=0;k<6;k++){
        const p=fork.getPointAt(.28+k*.135),angle=k*2.399+i,scale=.94+(k%3)*.17;
        world._put(leaf,mat.ginkgoSprigs[(k+i)%3],p.x+.18*Math.cos(angle),
          p.y+.08,p.z+.19*Math.sin(angle),scale,scale,scale,.28+.23*Math.sin(angle),angle,.58*Math.cos(angle));
      }
    });
    world._cameraBox(x-.12,ground+3.2,z-.10,1.06,6.40,1.08);
    world._cameraBox(x+.46,ground+8.5,z-.34,.72,4.5,.76);
    // Keep the canopy bounds separate from the open gaps below the limbs.
    high.forEach(curve=>{
      const p=curve.getPointAt(.81);
      world._cameraBox(p.x,p.y+.48,p.z,2.05,1.62,1.95);
    });
    return wish;
  }

  const api={build,barkMaterial,sweep};
  if(typeof module==='object'&&module.exports) module.exports=api;
  else root.QingchengGinkgo=api;
})(typeof window==='undefined'?globalThis:window);
