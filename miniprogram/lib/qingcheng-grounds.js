/* Height, navigation, and reusable terrain features for the Qingcheng temple. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.QingchengGrounds = factory();
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';

  const court = { left: -14.6, right: 13, front: 11.8, rear: -9.4, elevation: .44 };
  const terrace = { left: -9.8, right: 9.8, front: -12.15, rear: -22.4, elevation: 1.8 };
  const bounds = Object.freeze({ minX: -27.8, maxX: 27.8, minZ: -24.5, maxZ: 35.5 });
  const lowerHeight = -2.18;
  const lowerGlades = [
    { x: -9.1, z: 26.8, rx: 5.32, rz: 5.20 },
    { x: -17.10, z: 29.7, rx: 3.80, rz: 4.55 }
  ];
  const creek = { start: 19.9, end: 43.5, level: -2.69 };
  const bridge = { x: -13.5, z: 29, halfWidth: 1.98, halfDepth: .985 };
  const rest = { x: -5.96, z: 28.62, width: 3.45, depth: 3.14 };
  const trail = [
    [-9.65, 24.70, lowerHeight], [-8, 23, -1.82], [-4.7, 21.7, -1.35],
    [-1.85, 19.9, -.95], [-1.90, 17.2, -.47], [-3.30, 15.1, -.04],
    [-1.45, 13.10, .33], [0, 11.70, .44], [0, 10.40, .44]
  ];
  const east = [[11.45, -8.15, .44], [11.45, -11.3, .77], [10.36, -13.4, 1.72], [8.2, -15.4, 1.8]];
  const west = east.map(point => [-point[0], point[1], point[2]]);
  const paths = [
    { line: trail, width: 1.78 },
    { line: east, width: 1.45, joinsTerrace: true },
    { line: west, width: 1.45, joinsTerrace: true }
  ];
  const spawn = Object.freeze({ x: -9.55, z: 25.6 });
  const waypoints = Object.freeze({
    trail: spawn, shelter: { x: -5.96, z: 28.12 }, bridge: { x: bridge.x, z: bridge.z },
    clearing: { x: -16.9, z: 29.3 }, gate: { x: 0, z: 11.5 }, courtyard: { x: 0, z: 7 },
    west: { x: -12, z: -9 }, east: { x: 12, z: -9 }, rear: { x: 0, z: -14.3 }, overlook: { x: 9, z: -21 }
  });

  function clamp(value, low, high) { return Math.min(high, Math.max(low, value)); }
  function mix(start, end, t) { return start + (end - start) * t; }
  function inRect(rect, x, z, margin) {
    return x >= rect.left + margin && x <= rect.right - margin && z >= rect.rear + margin && z <= rect.front - margin;
  }
  function rectDistance(rect, x, z) {
    return Math.hypot(Math.max(rect.left - x, 0, x - rect.right), Math.max(rect.rear - z, 0, z - rect.front));
  }
  function pathElevation(path, elevation, x, z) {
    if (!path.joinsTerrace) return elevation;
    const blend = clamp(1 - rectDistance(terrace, x, z) / 1.12, 0, 1);
    return mix(elevation, terrace.elevation, blend * blend * (3 - 2 * blend));
  }
  function creekX(z) { return -13.5 + .23 * (z - 29) + .39 * Math.sin((z - 29) * .55); }
  function creekWidth(z) { return .73 + .19 * Math.sin(z * .48 + .8); }
  function nearCreek(x, z, margin) {
    return z > creek.start && z < creek.end && Math.abs(x - creekX(z)) < creekWidth(z) + margin;
  }
  function inBridge(x, z, margin) {
    return Math.abs(x - bridge.x) <= bridge.halfWidth - margin && Math.abs(z - bridge.z) <= bridge.halfDepth - margin;
  }
  function gladeDistance(glade, x, z) {
    return (Math.hypot((x - glade.x) / glade.rx, (z - glade.z) / glade.rz) - 1) * Math.min(glade.rx, glade.rz);
  }
  function inGlade(x, z, margin) {
    return lowerGlades.some(glade => gladeDistance(glade, x, z) <= -margin);
  }
  function gladeElevation(x,z) {
    const path = project(trail,x,z,true);
    return path.distance <= paths[0].width
      ? mix(lowerHeight,Math.max(lowerHeight,path.elevation),clamp((25.1-z)/2.1,0,1)) : lowerHeight;
  }
  function project(line, x, z, blendHeight) {
    let distance = Infinity, elevation = 0;
    const samples = blendHeight ? [] : null;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], dx = b[0] - a[0], dz = b[1] - a[1];
      const u = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
      const gap = Math.hypot(x - a[0] - dx * u, z - a[1] - dz * u);
      const height = mix(a[2], b[2], u);
      if (samples) samples.push(gap, height);
      if (gap < distance) { distance = gap; elevation = height; }
    }
    if (samples) {
      // At the inside of a turn two treads can be nearly equidistant. Blend only
      // nearby segment projections so switching the closest segment never snaps Y.
      let total = 0, weights = 0;
      for (let i = 0; i < samples.length; i += 2) {
        const weight = Math.max(0, 1 - (samples[i] - distance) / .64) ** 2;
        total += weight * samples[i + 1]; weights += weight;
      }
      elevation = total / weights;
    }
    return { distance, elevation };
  }
  function contains(x, z, radius) {
    const r = Math.max(0, radius == null ? .28 : radius);
    if (inBridge(x, z, r)) return true;
    if (nearCreek(x, z, r)) return false;
    if (inGlade(x, z, r)) return true;
    return inRect(court, x, z, r) || inRect(terrace, x, z, r) ||
      paths.some(path => project(path.line, x, z).distance <= path.width - r);
  }
  function heightAt(x, z) {
    if (inRect(court, x, z, 0)) return court.elevation;
    if (inRect(terrace, x, z, 0)) return terrace.elevation;
    if (inBridge(x, z, 0)) return lowerHeight;
    if (inGlade(x, z, 0) && !nearCreek(x, z, .03)) return gladeElevation(x,z);
    for (const path of paths) {
      const sample = project(path.line, x, z, true);
      if (sample.distance <= path.width) return pathElevation(path, sample.elevation, x, z);
    }
    return hillsideHeight(x, z);
  }
  function pickGround(world, ray) {
    if (ray.direction.y >= -.015) return null;
    const point = ray.origin.clone();
    let previous = 0;
    function heightGap(distance) {
      ray.at(distance, point);
      return point.y - world._heightAt(point.x, point.z);
    }
    let previousGap = heightGap(previous);
    for (let distance = .28; distance < 82; distance += .28) {
      const gap = heightGap(distance);
      if (gap <= 0 && previousGap > 0) {
        let low = previous, high = distance;
        for (let i = 0; i < 6; i++) {
          const middle = (low + high) / 2;
          if (heightGap(middle) > 0) low = middle;
          else high = middle;
        }
        ray.at(high, point);
        if (contains(point.x, point.z, .02)) return point;
      }
      previous = distance;
      previousGap = gap;
    }
    return null;
  }
  function locationAt(x, z) {
    if (inBridge(x, z, 0)) return '溪桥';
    if (z > 25 && Math.hypot(x - rest.x, z - rest.z) < 2.3) return '歇脚亭';
    if (z > 24.65 && inGlade(x, z, 0)) return x < creekX(z) ? '蕨径' : '溪畔';
    if (z >= 13.9) return '林荫石径';
    if (z > 10.28) return '山门';
    if (inRect(terrace, x, z, 0)) return x > 6.9 && z < -18.2 ? '后山观景台' : '后院';
    if (z < -8.9) return '绕山石廊';
    return '古观前院';
  }

  function hillsideHeight(x, z) {
    const distances = [{ distance: rectDistance(court, x, z), elevation: court.elevation }, { distance: rectDistance(terrace, x, z), elevation: terrace.elevation }];
    paths.forEach(path => {
      const closest = project(path.line, x, z, true);
      distances.push({ distance: Math.max(0, closest.distance - path.width), elevation: pathElevation(path, closest.elevation, x, z) });
    });
    for (const glade of lowerGlades) distances.push({ distance: Math.max(0, gladeDistance(glade, x, z)), elevation: lowerHeight });
    const nearest = distances.sort((a, b) => a.distance - b.distance)[0];
    const bank = clamp((nearest.distance - .70) / 9, 0, 1);
    const wave = Math.sin(x * .22 + z * .12) * .8 + Math.sin(z * .34 - x * .15) * .45;
    const slope = z > 11.8 && x < -5 ? 1.8 : 4.1;
    const detail = .041 * Math.sin(x * 3.70 + Math.cos(z * 1.9)) * Math.cos(z * 2.88);
    const nearGlade = Math.min(gladeDistance(lowerGlades[0], x, z), gladeDistance(lowerGlades[1], x, z));
    const gladeBlend = clamp(1 - nearGlade / .42, 0, 1);
    // The rear belvedere looks into a ravine. Keep the terrace and both stair
    // landings on their authored datum, then let the outside ground fall away.
    const across=Math.hypot(Math.max(0,x-10),Math.min(0,z+22));
    const crest=22+2.2*Math.sin(z*.39);
    const farBank=clamp(1-Math.abs(across-crest)/7,0,1);
    const ravine=clamp((x-5.5)/5,0,1)*clamp((-z-16)/6,0,1)*(1-farBank*.43);
    // Low saddle outside the west walk. The foreground continues from the
    // camera-facing slope into the stone stair without crossing the image plane.
    const saddleEnd=1+6*clamp((-x-15)/4,0,1);
    const westBank=clamp((-x-7.5)/4,0,1)*clamp((z+40)/9,0,1)*clamp((saddleEnd-z)/8,0,1);
    const y = mix(nearest.elevation - .13 + bank * (slope + wave-14*ravine-8*westBank) + detail,
      gladeBlend > 0 ? gladeElevation(x,z)-.018+detail*.3 : 0, gladeBlend);
    if (z < creek.start || z > creek.end) return y;
    const cut = clamp((creekWidth(z) + .54 - Math.abs(x - creekX(z))) / .54, 0, 1);
    return mix(y, creek.level - .38, cut * cut * (3 - 2 * cut));
  }

  function terrainAxis(regions) {
    const values = [regions[0][0]];
    for (const [from, to, step] of regions) {
      const samples = Math.ceil((to - from) / step);
      for (let i = 1; i <= samples; i++) values.push(mix(from, to, i / samples));
    }
    return values;
  }

  function terrainPigment(T,x,z) {
    const patch=.5+.20*Math.sin(x*.63+z*.30)+.15*Math.sin(z*.81-x*.77)+.10*Math.cos(x*2.45+z*2.1);
    const wet=nearCreek(x,z,.62)?.64:1;
    return new T.Color((.45+patch*.41)*wet,(.59+patch*.37)*wet,(.40+patch*.32)*wet);
  }

  function makeTerrain(world) {
    const T = world.T, material = world.mat;
    const mesh = new T.Geometry();
    const pigment = [];
    const xs = terrainAxis([[-45,-22,1.6],[-22,2,.56],[2,45,1.55]]);
    const zs = terrainAxis([[-42,19,1.4],[19,36,.54],[36,46,1.1]]);
    const columns = xs.length - 1, rows = zs.length - 1;
    for (let v = 0; v <= rows; v++) for (let u = 0; u <= columns; u++) {
      const x = xs[u], z = zs[v];
      mesh.vertices.push(new T.Vector3(x, hillsideHeight(x, z), z));
      pigment.push(terrainPigment(T,x,z));
    }
    for (let v = 0; v < rows; v++) for (let u = 0; u < columns; u++) {
      const a = v * (columns + 1) + u, b = a + 1, c = a + columns + 1, d = c + 1;
      mesh.faces.push(new T.Face3(a, c, b, undefined, [pigment[a], pigment[c], pigment[b]]),
        new T.Face3(b, c, d, undefined, [pigment[b], pigment[c], pigment[d]]));
    }
    mesh.computeFaceNormals();
    mesh.computeVertexNormals();
    material.ground.vertexColors = T.VertexColors;
    world._put(mesh, material.ground, 0, 0, 0);
    return mesh;
  }

  // Only the two near pines need contact with the triangulated surface. Work
  // on their local faces while the source terrain is still available.
  function pineFooting(T,mesh,x,z,radius) {
    const faces=[];
    for(const face of mesh.faces){
      const points=[mesh.vertices[face.a],mesh.vertices[face.b],mesh.vertices[face.c]];
      if(points.every(p=>p.x<x-radius)||points.every(p=>p.x>x+radius)||
         points.every(p=>p.z<z-radius)||points.every(p=>p.z>z+radius))continue;
      faces.push(points);
    }
    const ceiling=Math.max(...faces.map(points=>Math.max(...points.map(p=>p.y))))+1;
    const ray=new T.Ray(new T.Vector3(),new T.Vector3(0,-1,0)),hit=new T.Vector3();
    function heightAt(px,pz){
      ray.origin.set(px,ceiling,pz);
      for(const [a,b,c] of faces) if(ray.intersectTriangle(a,b,c,false,hit))return hit.y;
      throw new RangeError('Pine footing outside local terrain patch');
    }
    function buryRim(rim,depth){
      for(const p of rim)p.y=heightAt(p.x,p.z)-depth;
      const lower=rim.map(()=>0);
      for(let i=0;i<rim.length;i++){
        const j=(i+1)%rim.length,a=rim[i],b=rim[j],dx=b.x-a.x,dz=b.z-a.z;
        // Both profiles are linear within a ground triangle. Their largest
        // separation is at a rim vertex or a crossing with a triangle edge.
        for(const tri of faces)for(let k=0;k<3;k++){
          const p=tri[k],q=tri[(k+1)%3],ex=q.x-p.x,ez=q.z-p.z;
          const det=dx*ez-dz*ex;
          if(Math.abs(det)<1e-12)continue;
          const ox=p.x-a.x,oz=p.z-a.z,t=(ox*ez-oz*ex)/det,u=(ox*dz-oz*dx)/det;
          if(t<=0||t>=1||u<0||u>1)continue;
          const excess=a.y+t*(b.y-a.y)-(p.y+u*(q.y-p.y))+depth;
          lower[i]=Math.max(lower[i],excess);lower[j]=Math.max(lower[j],excess);
        }
      }
      rim.forEach((p,i)=>{p.y-=lower[i];});
    }
    return {heightAt,buryRim};
  }

  function makeRidges(world) {
    const T = world.T;
    const ridges = [
      { center: -4, foot: -30, width: 118, depth: 23, height: 21, shade: 0 },
      { center: 8, foot: -49, width: 147, depth: 27, height: 31, shade: 1 },
      { center: -12, foot: -70, width: 165, depth: 29, height: 38, shade: 2 },
      { center: -23, foot: 43, width: 112, depth: 23, height: 15, shade: 1 },
      { center: -19, foot: 36, width: 74, depth: 16, height: 10, shade: 1, east: true }
    ];
    for (const ridge of ridges) {
      const mesh = new T.Geometry(), colors = [], columns = ridge.east?32:72, rows = ridge.east?6:16;
      const direction = Math.sign(ridge.foot);
      for (let row = 0; row <= rows; row++) for (let col = 0; col <= columns; col++) {
        const u = col / columns, v = row / rows;
        const x = ridge.center + (u - .5) * ridge.width;
        const fold = .5 + .5 * Math.sin(x * .125 + ridge.shade * 1.63);
        const spur = Math.sin(x * .28 - .4) * .54 + Math.sin(x * .65 + v * 3) * .22;
        const crest = .61 + fold * .23 + spur * .19;
        const taper = Math.sin(Math.PI * u) ** .48;
        const section = Math.sin(Math.PI * v) ** 1.35;
        const y = (ridge.east?-11:-4) + ridge.height * taper * section * crest;
        const z = ridge.foot + direction * (v * ridge.depth + 3.4 * fold * section);
        const tint = .75 + .18 * v + .11 * fold + .045 * spur;
        mesh.vertices.push(ridge.east?new T.Vector3(z,y,-x-38):new T.Vector3(x,y,z));
        colors.push(new T.Color(tint * .94, tint, tint * (1 + .06 * v)));
      }
      function face(a,b,c) {
        if (direction < 0) [b,c] = [c,b];
        return new T.Face3(a,b,c,undefined,[colors[a],colors[b],colors[c]]);
      }
      for (let row = 0; row < rows; row++) for (let col = 0; col < columns; col++) {
        const a = row * (columns + 1) + col, b = a + 1, c = a + columns + 1, d = c + 1;
        mesh.faces.push(face(a,c,b),face(b,c,d));
      }
      mesh.computeFaceNormals();
      mesh.computeVertexNormals();
      const material = world.mat.mountain[ridge.shade];
      material.vertexColors = T.VertexColors;
      world._put(mesh,material,0,0,0);
      mesh.dispose();
    }
    // Small stands on the opposing shoulder establish scale beyond the near
    // branches. Variation follows the crest without consuming the forest RNG.
    for(let i=0;i<45;i++){
      const z=-46+i*.72+.57*Math.sin(i*1.9),x=32+2.2*Math.sin(z*.39)+1.45*Math.cos(i*2.4);
      const y=hillsideHeight(x,z),h=.78+.54*(1+Math.sin(i*1.41+z*.25));
      const m=world.mat;
      world._put(world.geo.cone,m.leafDark,x,y+h*.42,z,h*.26,h*.74,h*.28,0,i,0);
      world._put(world.geo.cone,m.leaf,x+.04,y+h*.76,z,h*.18,h*.61,h*.20,0,i+.7,0);
    }
  }

  function paveCourt(world, rect, stepX, stepZ) {
    const material = world.mat, random = world.random;
    const width = rect.right - rect.left, depth = rect.front - rect.rear;
    world._box(material.stoneDark, (rect.left + rect.right) / 2, rect.elevation - .14, (rect.rear + rect.front) / 2, width, .22, depth);
    for (let row = 0, z = rect.rear + stepZ * .54; z + stepZ * .44 < rect.front; row++, z += stepZ) {
      for (let x = rect.left + stepX * .54 + (row % 2) * stepX * .46; x + stepX * .44 < rect.right; x += stepX) {
        const edge = Math.min(x - rect.left, rect.right - x) < 2.2;
        if (edge && random() < .36) continue;
        const well = rect === court && Math.hypot(x - 6.16, z - 1.62) < 1.45;
        if (well) continue;
        const index = Math.floor(random() * world.flagShapes.length);
        world._put(world.flagShapes[index], material.path[index], x, rect.elevation - .034, z,
          stepX * (.91 + random() * .04), .069, stepZ * (.91 + random() * .05), 0, (random() - .5) * .045, 0);
      }
    }
  }

  // Shared cross sections keep successive stones joined through a bend in the mountain stair.
  function stairEdges(line){return line.map(([x,z],i)=>{
    const previous=line[Math.max(0,i-1)],next=line[Math.min(line.length-1,i+1)];
    const dx=next[0]-previous[0],dz=next[1]-previous[1],length=Math.hypot(dx,dz);
    return {x,z,nx:-dz/length,nz:dx/length};
  });}
  function trailStone(world,edges,leg,t0,t1,left,right,top){
    const T=world.T,stone=new T.Geometry(),a=edges[leg-1],b=edges[leg];
    const point=(t,side)=>new T.Vector3(mix(a.x+side*a.nx,b.x+side*b.nx,t),top,
      mix(a.z+side*a.nz,b.z+side*b.nz,t));
    const corners=[point(t0,left),point(t0,right),point(t1,right),point(t1,left)];
    const center=corners.reduce((sum,p)=>sum.add(p),new T.Vector3()).multiplyScalar(.25);
    for(const [drop,inset] of [[.37,0],[.036,0],[0,.035],[0,.32]]){
      corners.forEach(p=>{const v=p.clone().lerp(center,inset);v.y-=drop;stone.vertices.push(v);});
    }
    for(let i=0;i<12;i++){
      const next=Math.floor(i/4)*4+(i+1)%4;
      stone.faces.push(new T.Face3(i,next,next+4),new T.Face3(i,next+4,i+4));
    }
    stone.faces.push(new T.Face3(12,13,14),new T.Face3(12,14,15));
    const weight=[0,.24,1,0];
    stone.faces.forEach(face=>{
      face.vertexColors=[face.a,face.b,face.c].map(i=>{
        const corner=corners[i%4];
        const span=Math.hypot(corner.x-center.x,corner.z-center.z);
        const exposure=.48+.44*((center.x-corner.x)*.55+(corner.z-center.z)*.83)/span;
        return new T.Color(weight[Math.floor(i/4)],exposure,0);
      });
    });
    stone.computeFaceNormals();
    world._put(stone,world.mat.approachTread,0,0,0);
    stone.dispose();
  }

  function treads(world, path) {
    const line = path.line, edges=stairEdges(line);
    for (let leg = 1; leg < line.length; leg++) {
      const a = line[leg - 1], b = line[leg];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const count = Math.max(1, Math.ceil(length / .66));
      for (let s = 0; s < count; s++) {
        const t = (s + .5) / count;
        const px = mix(a[0], b[0], t), pz = mix(a[1], b[1], t);
        if (inRect(court, px, pz, 0) || inRect(terrace, px, pz, 0) || pz > 24.07 && inGlade(px, pz, 0)) continue;
        const py = pathElevation(path, mix(a[2], b[2], t), px, pz);
        world.random(); // Preserve the accepted downstream forest placements.
        const joint=.42*Math.sin(leg*1.7+s*2.2);
        for(const [left,right] of [[-path.width,joint],[joint+.02,path.width]]){
          trailStone(world,edges,leg,s/count,(s+1)/count,left,right,py+.018);
        }
      }
    }
  }

  function makeCreek(world) {
    const T = world.T;
    const water = world._material('#397666', { specular: '#7bbaad', shininess: 39 });
    const glint = world._material('#9bc5af', { specular: '#a9c9ba', shininess: 53 });
    const surface = new T.Geometry();
    water.vertexColors = T.VertexColors;
    const rows = 62;
    const colors = [];
    for (let row = 0; row <= rows; row++) {
      const z = mix(creek.start, creek.end, row / rows);
      for (let col = 0; col <= 2; col++) {
        const channel = 1 + .15 * Math.sin(row * .68);
        surface.vertices.push(new T.Vector3(creekX(z) + (col - 1) * (creekWidth(z) + .16), creek.level, z));
        colors.push(col === 1 ? new T.Color(.78 * channel,.99 * channel,.99 * channel) : new T.Color(.60,.94,.74));
      }
    }
    function face(a,b,c) { return new T.Face3(a,b,c,undefined,[colors[a],colors[b],colors[c]]); }
    for (let i = 0; i < rows; i++) for (let col = 0; col < 2; col++) {
      const a = i * 3 + col, b = a + 1, c = a + 3, d = b + 3;
      surface.faces.push(face(a,c,b),face(b,c,d));
    }
    surface.computeFaceNormals();
    surface.computeVertexNormals();
    world._put(surface, water, 0, 0, 0);
    surface.dispose();
    // Short, shallow ripple highlights follow the creek's bands of light.
    for (let i = 0; i < 40; i++) {
      const z = 20.4 + i * .55 + world.random() * .23;
      const x = creekX(z) + (world.random() - .5) * creekWidth(z) * 1.35;
      world._box(glint, x, creek.level + .012, z, .11 + world.random() * .25, .008, .024 + world.random() * .065, .10 + world.random() * .34);
    }
  }

  function makeBridge(world) {
    const { x, z, halfWidth, halfDepth } = bridge;
    const m = world.mat;
    const width = halfWidth * 2, depth = halfDepth * 2, deck = lowerHeight;
    for (let i = 0; i < 13; i++) {
      const plank = width / 13;
      world._box(i % 3 === 0 ? m.wood : m.woodLight, x - halfWidth + plank * (i + .5), deck - .046, z, plank - .014, .092, depth + .1, (i % 2 - .5) * .017);
    }
    for (const dz of [-halfDepth, halfDepth]) {
      world._box(m.woodDark, x, deck - .117, z + dz, width + .15, .14, .15);
      for (const dx of [-1.85, 0, 1.85]) world._post(m.woodDark, x + dx, deck + .33, z + dz, .075, .78);
      for(const dx of [-1.85,0,1.85]){
        for(const h of [.39,.44,.49])world._post(m.woodLight,x+dx,deck+h,z+dz,.085,.026);
      }
      world._beam(m.wood, [x-1.91,deck+.65,z+dz],[x,deck+.82,z+dz],.052);
      world._beam(m.wood, [x,deck+.82,z+dz],[x+1.91,deck+.65,z+dz],.052);
      world._box(m.wood, x, deck + .38, z + dz, width - .17, .072, .061);
    }
    for (const side of [-1,1]) world._box(m.stoneDark, x + side * 1.67, deck - .24, z, .56, .35, depth + .17);
  }

  function makeRestShelter(world) {
    const { x, z, width, depth } = rest;
    const m = world.mat, y = lowerHeight;
    world._box(m.stoneDark, x, y - .11, z, width + .18, .22, depth + .14);
    for (let plank = 0; plank < 9; plank++) {
      world._box(plank % 3 ? m.wood : m.woodLight, x - width/2 + (plank + .5) * width/9, y + .008, z, width/9 - .018, .04, depth);
    }
    for (const side of [-1,1]) {
      const postX = x + side * (width*.5 - .2);
      world._box(m.woodDark, postX, y + 2.24, z, .22, .19, depth + .10);
      for (const face of [-1,1]) {
        const postZ = z + face * (depth*.5 - .20);
        world._post(m.stoneDark, postX, y+.10, postZ, .17, .23);
        world._post(m.wood, postX, y+1.17, postZ, .104, 2.16);
        world._circleCollider(postX, postZ, .112);
        world._cameraBox(postX, y+1.14, postZ, .22, 2.24, .22);
        world._beam(m.woodDark, [postX,y+1.77,postZ],[postX,y+2.21,postZ-face*.45],.06);
      }
    }
    for (const face of [-1,1]) world._box(m.woodDark, x, y+2.23, z+face*(depth*.5-.19), width+.04, .20, .21);
    world._viewSection(() => {
      world._foldRoof(x, y + 2.39, z, width+.75, depth+.73, .85);
      world._cameraBox(x, y+2.73, z, width+.75, .96, depth+.76);
    });
    const benchZ = z + .93;
    world._bench(x+.03, benchZ, Math.PI);
    world._beam(m.wood, [x+.96,y+2.33,z-.98],[x+.96,y+1.97,z-.98],.017);
    world._post(m.warmPaper,x+.96,y+1.85,z-.98,.15,.25);
    world._post(m.brass,x+.96,y+2.00,z-.98,.17,.035);
    world._post(m.brass,x+.96,y+1.72,z-.98,.16,.04);
  }

  function makeLowerLandings(world) {
    const rootY = lowerHeight, m = world.mat;
    const stepping = [
      [-8.85,24.8,1.83,.57,-.52],[-9.22,25.52,1.61,.64,-.30],[-9.32,26.37,1.43,.70,.11],
      [-9.64,27.16,1.24,.64,.10],[-9.99,27.95,1.38,.74,-.15],[-10.86,28.74,1.75,.68,1.51],
      [-11.48,29.00,1.76,.62,1.57],[-15.43,29.02,1.56,.66,1.54],[-16.31,29.30,1.46,.66,1.16],
      [-7.80,26.72,.94,.66,-.87],[-7.24,27.20,1.23,.64,-.53],[-6.64,27.63,.98,.61,-.71]
    ];
    stepping.forEach(([x,z,w,d,angle],index) => {
      const y = heightAt(x,z);
      world._put(world.flagShapes[index % world.flagShapes.length],m.path[index % m.path.length],x,y-.022,z,w,.052,d,0,angle,0);
    });
    const clearing = waypoints.clearing;
    world._bench(clearing.x-.98,clearing.z+1.74,.56);
    makeCreek(world);
    makeBridge(world);
    makeRestShelter(world);
    const bankTrees = [[-14.9,31.9,1.32,'pine'],[-18.5,32.9,.88,'broadleaf'],[-20.1,27.2,1.1,'cedar'],
      [-14.65,25.1,.99,'broadleaf'],[-10.5,33.6,.94,'cedar'],[-5.4,33.6,1.18,'pine'],
      [-2.4,30.6,.84,'broadleaf'],[-17.65,24.25,1.12,'pine'],[-20.3,36.2,1.14,'cedar'],[-7.4,37.1,1.28,'broadleaf']];
    bankTrees.forEach(([x,z,size,species],index) => {
      const y = heightAt(x,z);
      world._plantViewTree(x,y,z,size,index<7,species);
      if(contains(x,z,.06)) world._circleCollider(x,z,.25*size);
    });
    for (const glade of lowerGlades) {
      for(let cluster=0;cluster<23;cluster++) {
        const angle = cluster*2.399;
        const ring = .85 + world.random()*.34;
        const x = glade.x + Math.cos(angle)*glade.rx*ring, z = glade.z + Math.sin(angle)*glade.rz*ring;
        if(inBridge(x,z,-.45) || nearCreek(x,z,.13) || project(trail,x,z).distance<2.03)continue;
        if(Math.abs(x-rest.x)<rest.width*.57 && Math.abs(z-rest.z)<rest.depth*.60)continue;
        const y = hillsideHeight(x,z), size = .33 + world.random()*.43;
        forestFern(world,x,y,z,size);
        if(cluster%2===0) {
          world._put(world.geo.rock,m.ridgeStone || m.stoneDark,x+.19,y+.07,z-.18,size*.65,size*.42,size*.47,0,angle,0);
          forestFern(world,x-.21,hillsideHeight(x-.21,z+.34),z+.34,size*.72);
        }
      }
    }
    for (let i = 0; i < 55; i++) {
      const z = 23.6 + world.random() * 13.9, side = i % 2 === 0 ? -1 : 1;
      const x = creekX(z) + side * (creekWidth(z) + .23 + world.random() * .75);
      if (Math.abs(z - bridge.z) < 1.45 || contains(x,z,.1)) continue;
      const y = hillsideHeight(x,z);
      const size = .11 + world.random() * .28;
      world._put(world.geo.rock, i % 4 ? m.ridgeStone || m.stoneDark : m.ridgeMoss || m.moss,
        x,y+.08,z,size*1.22,size*.78,size,0,world.random()*6,0);
      if(i % 2) forestFern(world,x,y,z,.22+world.random()*.42);
    }
    [[-14.89,28.15],[-11.7,27.47],[-7.19,25.6],[-16.82,31.31]].forEach(([x,z]) => lantern(world,x,z,Math.max(rootY,heightAt(x,z))));
  }

  function gateTiles(world, z, base) {
    const T=world.T, m=world.mat, roof=new T.Geometry();
    const width=8.75, lanes=24, pitch=width/lanes, depth=1.56;
    world._catchRain(0,z,width,depth*2,base,1.12,.26);
    // Cross section from the centre of one concave pan to the next, over a convex cover.
    const section=[[0,0],[.18,.017],[.29,.047],[.33,.102],[.40,.157],[.50,.18],
      [.60,.157],[.67,.102],[.71,.047],[.82,.017],[1,0]];
    const slope=t=>1.12*(1-t)+.15*t**5;
    const lift=(x,t)=>.26*(Math.abs(x)/(width/2))**5*t*t;
    const clay=world._material('#46616a',{shininess:15,vertexColors:T.VertexColors});
    function triangle(a,b,c,tone){
      const face=new T.Face3(a,b,c);
      face.vertexColors=[tone,tone,tone];
      roof.faces.push(face);
    }
    world._box(m.roof,0,base+1.20,z,width+.025,.20,.29);
    for(const side of [-1,1]){
      // Planked underside spans the rafters and closes the roof when viewed from below.
      for(let strip=0;strip<4;strip++){
        const a=strip/4,b=(strip+1)/4,dy=slope(b)-slope(a),dz=side*(b-a)*depth;
        world._put(world.geo.box,m.woodDark,0,base+(slope(a)+slope(b))/2-.038,
          z+side*(a+b)*depth/2,width-.025,.07,Math.hypot(dz,dy),Math.atan2(-dy,dz));
      }
      for(let lane=0;lane<lanes;lane++){
        const start=-width/2+lane*pitch;
        const patina=.90+.08*Math.cos(lane*1.7);
        let previous;
        function ring(t,lap,endFace=false){
          const first=roof.vertices.length;
          for(const [u,h] of section){
            const x=start+u*pitch;
            roof.vertices.push(new T.Vector3(x,base+slope(t)+lift(x,t)+h+lap,z+side*t*depth));
          }
          if(previous!==undefined){
            for(let k=0;k<section.length-1;k++){
              const a=previous+k,b=a+1,c=first+k,d=c+1;
              const shade=patina*(endFace?.66:k===2||k===7?.77:1);
              const tint=new T.Color(shade,shade,shade);
              if(side===1){triangle(a,c,b,tint);triangle(b,c,d,tint);}
              else{triangle(a,b,c,tint);triangle(b,d,c,tint);}
            }
          }
          previous=first;
        }
        ring(0,0);
        for(let course=1;course<=4;course++){
          const t=course/4;
          ring(t,.025);
          if(course<4)ring(t+.006,0,true);
        }
        ring(1.003,-.056,true);
        const x=start+pitch*.5, endY=base+slope(1)+lift(x,1)+.069;
        world._put(world.geo.cylinder,m.roofEdge,x,endY,z+side*(depth+.028),.090,.059,.090,Math.PI/2);
        world._put(world.geo.cylinder,m.roof,x,endY,z+side*(depth+.063),.058,.020,.058,Math.PI/2);
      }
      // Two timber fascia courses carry the tiles. Follow the lifted corners in short spans.
      for(let i=0;i<8;i++){
        const x0=(i/8-.5)*width,x1=((i+1)/8-.5)*width;
        const y0=base+.095+lift(x0,1),y1=base+.095+lift(x1,1);
        const roll=Math.atan2(y1-y0,x1-x0),len=Math.hypot(y1-y0,x1-x0);
        world._put(world.geo.box,m.woodDark,(x0+x1)/2,(y0+y1)/2-.06,z+side*(depth-.05),len,.15,.22,0,0,roll);
        world._put(world.geo.box,m.wood,(x0+x1)/2,(y0+y1)/2-.14,z+side*(depth-.115),len,.065,.17,0,0,roll);
      }
    }
    roof.computeFaceNormals();
    world._put(roof,clay,0,0,0);
    roof.dispose();
  }

  function gate(world) {
    const material = world.mat, z = 11.56, y = court.elevation;
    world._box(material.stoneLight, 0, y - .085, z, 8.75, .16, 2.61);
    for (const side of [-1, 1]) {
      world._viewSection(() => {
      const x = side * 3;
      world._box(material.pillarRed, x, y + 1.51, z, 1.62, 3.02, 1.13);
      world._box(material.stoneDark, x, y + .24, z, 1.71, .50, 1.19);
      world._rectCollider(x, z, 1.70, 1.14, true);
      world._cameraBox(x, y + 1.56, z, 1.64, 3.13, 1.17);
      const lx = side * 1.91;
      world._post(material.stoneDark, lx, y + .18, z, .28, .36);
      world._post(material.woodDark, lx, y + 1.66, z, .17, 3.0);
      world._circleCollider(lx, z, .24);
      world._cameraBox(lx, y + 1.6, z, .5, 3.2, .50);
      const wing = side === -1 ? -court.left : court.right;
      const wallCenter = side * (wing + 3.85) / 2, wallWidth = wing - 3.66;
      world._box(material.wallWarm, wallCenter, y + .81, z, wallWidth, 1.63, .34);
      world._box(material.stoneDark, wallCenter, y + .14, z, wallWidth + .04, .28, .43);
      world._box(material.roofEdge, wallCenter, y + 1.70, z, wallWidth, .17, .56);
      world._rectCollider(wallCenter, z, wallWidth, .42, true);
      world._cameraBox(wallCenter, y + .95, z, wallWidth, 1.9, .55);
      const finial = side * 4.33;
      world._beam(material.roofEdge, [finial - side * .45, y + 3.41, z + 1.56], [finial, y + 3.63, z + 1.54], .082);
      world._roofBrackets(side * 2.17, y + 2.84, z + .49);
      }).photoForeground=true;
    }
    world._viewSection(() => {
      world._box(material.woodDark, 0, y + 3.04, z, 8.54, .46, 1.40);
      gateTiles(world,z,y+3.37);
      world._ridgeCourse(0,y+4.49,z,8.75);
      for(let r=-10;r<=10;r++) {
        world._beam(material.wood,[r*.395,y+3.28,z+.56],[r*.395,y+3.38,z+1.54],.065);
      }
      world._cameraBox(0, y + 3.58, z, 9.13, 1.57, 3.20);
      world._box(material.woodDark, 0, y + 2.76, z + .78, 2.1, .55, .17);
      world._box(material.brass, 0, y + 2.76, z + .88, 1.91, .43, .048);
      world._box(material.hallDark, 0, y + 2.76, z + .912, 1.84, .37, .05);
      world._cameraBox(0,y+2.76,z+.80,2.13,.55,.22);
    },'gate').photoForeground=true;
  }

  function retainingWalls(world) {
    const material = world.mat;
    for (const side of [-1, 1]) {
      const edge = side === -1 ? court.left - .12 : court.right + .12;
      for (let z = -8; z < 10.5; z += 2.15) {
        const y = .89 + .20 * Math.sin(z * .55 + side);
        world._box(material.stoneDark, edge, court.elevation + y / 2, z, .44, y, 2.13);
        world._box(material.roofEdge, edge, court.elevation + y, z, .57, .14, 2.14);
      }
      world._rectCollider(edge, 1.2, .49, 20.3, true);
      const piers = [1, 3, 5, 7];
      piers.forEach(x => {
        world._box(material.stoneDark, side * x, .95, -10.33, 1.99, 1.08, .55);
        world._box(material.stoneLight, side * x, 1.51, -10.33, 1.998, .14, .65);
      });
      // Jointed coping on the rear belvedere, with a bevel catching the sky.
      for(let i=0;i<7;i++){
        const x=side*(.70+i*1.395);
        world._put(world.flagShapes[(i+1)%3],material.path[(i+1)%3],x,2.113,-22.42,1.38,.073,.70);
      }
    }
    world._rectCollider(0, -10.33, 16.1, .65, true);
    world._cameraBox(0, 1.03, -10.33, 16.1, 1.15, .7);
    world._box(material.stoneDark, 0, 1.13, terrace.front - .21, 19.15, 1.33, .45);
    world._box(material.stoneDark, 0, 1.43, -22.43, 19.56, 1.1, .51);
    world._box(material.stone, 0, 2.03, -22.42, 19.63, .14, .67);
    world._rectCollider(0, -22.43, 19.65, .59, true);
    world._cameraBox(0, 1.50, -22.43, 19.65, 1.21, .61);
    // Joined stone rails frame the drop at the two exposed edges of the lookout.
    const railX=terrace.right;
    const posts=[[6.40,-22.36],[8.10,-22.36],[railX,-22.36],[railX,-20.84],[railX,-19.32]];
    for(const [i,[x,z]] of posts.entries()){
      world._box(material.stoneDark,x,2.02,z,.25,.47,.25);
      world._post(material.ridgeStone,x,2.37,z,.103,.59);
      world._box(material.stoneLight,x,2.665,z,.28,.095,.28);
      world._ball(material.ridgeStone,x,2.78,z,.12,.14,.12);
      if(i){
        const [ax,az]=posts[i-1];
        world._beam(material.ridgeStone,[ax,2.49,az],[x,2.49,z],.065);
        world._beam(material.stoneDark,[ax,2.25,az],[x,2.25,z],.040);
      }
    }
    // The terrace boundary already enforces the player's radius along this rail.
    world._cameraBox(railX,2.30,-20.84,.24,.99,3.14);
    for(let i=0;i<13;i++){
      const x=11.8+i*.55,z=-23.8-Math.sin(i*.75)*1.7-i*.34,size=.26+(i%4)*.12;
      world._put(world.geo.rock,i%3?material.ridgeStone:material.ridgeMoss,
        x,hillsideHeight(x,z)+size*.14,z,size*1.6,size,size*1.3,0,i*.64,0);
    }
  }

  function lantern(world, x, z, y) {
    const material = world.mat;
    world._post(material.stoneDark, x, y + .12, z, .23, .27);
    world._post(material.stoneLight, x, y + .38, z, .11, .52);
    world._box(material.stone, x, y + .66, z, .46, .13, .45);
    world._box(material.warmPaper, x, y + .80, z, .30, .25, .30);
    world._put(world.geo.cone, material.roof, x, y + 1.0, z, .34, .22, .34, 0, Math.PI / 4, 0);
    world._circleCollider(x, z, .28);
  }

  function plant(world,terrain) {
    const material = world.mat, random = world.random;
    [[-12.1,22.3,1.22,'pathPine'],[-.45,24.3,1.12,'cedar'],[-7.3,18.2,.93,'broadleaf'],
      [2.8,16.25,1.28,'pathPine'],[-6.8,12.9,.86,'cedar']].forEach(([x,z,size,species]) => {
      const y = hillsideHeight(x, z);
      const footing=species==='pathPine'?pineFooting(world.T,terrain,x,z,2*size):null;
      world._plantViewTree(x,y,z,size,true,species,footing).photoForeground=true;
      if (contains(x, z, .16)) world._circleCollider(x, z, .30);
    });
    for (let side = -1; side <= 1; side += 2) {
      const edge = side === -1 ? -court.left : court.right;
      const species=['cedar','broadleaf','pine'];
      for (let i = 0; i < 9; i++) {
        const x = side * (edge + 2 + random() * 9), z = -25 + i * 6.25 + random() * 2;
        const y = hillsideHeight(x, z);
        world._plantViewTree(x, y, z, .84 + random() * .86, false, species[(i+(side<0?1:0))%3]);
        world._put(world.geo.rock, i % 3 ? material.ridgeMoss || material.earth : material.ridgeStone || material.stoneDark, x, y + .04, z, 1.35 + random() * 2.1, 1.3 + random(), 2.2, 0, random() * 6, 0);
      }
      for (let i = 0; i < 4; i++) {
        const x = side * (10 + i * 2.7), z = -25.3 - random() * 6;
        world._plantViewTree(x, hillsideHeight(x, z), z, 1.22 + random() * .54, false, species[i%3]);
      }
      for (let i = 0; i < 13; i++) {
        const x = side * (edge + .42 + random() * 1.35), z = -7 + random() * 14.8;
        const y = hillsideHeight(x, z);
        world._put(world.geo.rock, i % 2 ? material.moss : material.stoneDark, x, y, z, .32 + random() * .43, .47 + random() * .32, .44, 0, random() * 6, 0);
      }
    }
    for (let i = 0; i < 68; i++) {
      const x = -15 + random() * 22, z = 12.6 + random() * 16.15;
      if (project(trail, x, z).distance < 2.35 || inGlade(x,z,.28) || nearCreek(x,z,.12)) continue;
      const y = hillsideHeight(x, z);
      if (i % 2) {
        const size = .44 + random() * .79;
        world._put(world.geo.rock, i % 3 ? material.ridgeMoss || material.earth : material.ridgeStone || material.stoneDark, x, y + .20, z, size, .38 + random() * .57, size * 1.15, 0, random() * 6, 0);
        world._canopy(material.mossLight, x, y + .47, z - .25, .26, .20, .32, 0);
      }
      for (let f = 0; f < 3; f++) {
        const fx=x+.45*f, fz=z-.3*f;
        if (!nearCreek(fx,fz,.12)) forestFern(world,fx,heightAt(fx,fz),fz,.25+random()*.43);
      }
    }
  }

  function forestFern(world, x, y, z, size) {
    const material = world.mat, random = world.random;
    for (let leaf = 0; leaf < 5; leaf++) {
      const angle = leaf * 2.4 + random() * .42;
      const x2 = x + Math.sin(angle) * size, z2 = z + Math.cos(angle) * size;
      world._beam(material.mossLight, [x, y - .04, z], [x2, y + size * .6, z2], .013);
      world._put(world.geo.leaf, leaf % 2 ? material.fern : material.bambooLeaf, mix(x, x2, .70), y + size * .45,
        mix(z, z2, .70), size * 1.36, size * .85, 1, -Math.PI / 3, 0, angle);
    }
  }

  function build(world) {
    const terrain=makeTerrain(world);
    makeRidges(world);
    paveCourt(world, court, 1.88, 1.04);
    paveCourt(world, terrace, 1.76, 1.01);
    paths.forEach(path => treads(world, path));
    gate(world);
    retainingWalls(world);
    plant(world,terrain);
    terrain.dispose();
    makeLowerLandings(world);
    plantWallFoot(world);
    [[-5.4,23.42],[-3.7,18.95],[.45,15.3],[-2.4,12.9],[2.4,12.9],[-2.98,8.7],[2.98,8.7],[-12.65,-11.7],[12.65,-11.7],[-1.65,-16.06],[1.65,-16.06]].forEach(point => {
      lantern(world, point[0], point[1], contains(point[0], point[1], 0) ? heightAt(point[0], point[1]) : hillsideHeight(point[0], point[1]));
    });
  }

  function plantWallFoot(world) {
    const m = world.mat, rand = world.random;
    for (const side of [-1,1]) {
      const wallX = side < 0 ? court.left : court.right;
      for (let i = 0; i < 18; i++) {
        const z = -7.9 + i*1.04 + rand()*.42, x = wallX - side*(.36 + rand()*.18);
        wallPatch(world,x,z,.37 + rand()*.35);
      }
      for (let i = 0; i < 13; i++) {
        const x = side*(4.2 + i*.65 + rand()*.27), z = 10.94 - rand()*.13;
        wallPatch(world,x,z,.29 + rand()*.30);
      }
    }
    function wallPatch(world,x,z,size) {
      const y = heightAt(x,z) - .015;
      world._ball(m.moss,x,y,z,size*.64,.05,size*.9);
      forestFern(world,x,y,z,size);
      if (rand() < .3) world._put(world.geo.rock,m.ridgeStone || m.stoneDark,x,y+.11,z,size*.34,.18,size*.42,0,rand()*6,0);
    }
  }

  return Object.freeze({ build, heightAt, terrainPigment, contains, pickGround, bounds, spawn, waypoints, locationAt });
});
