(function(root) {
  'use strict';
  // Units: device-frame m/s² and monotonic sample intervals in milliseconds.
  // With a fixed wrist pivot a sensor at body offset r measures
  // the tangential and centripetal accelerations. Fit one offset over the candidate
  // stroke. A moving hand generally leaves translation in the residual.
  function followsWrist(samples, mask) {
    if (samples.length < 4) return false;
    const normal = [[0,0,0,0],[0,0,0,0],[0,0,0,0]];
    let energy = 0, seconds = 0, angularTravel = 0, widestInterval = 0;
    for (let n = 1; n < samples.length-1; n++) {
      const prev = samples[n-1], cur = samples[n], next = samples[n+1];
      const left=(cur.time-prev.time)/1000, right=(next.time-cur.time)/1000;
      const dt=(left+right)*.5, w=cur.w;
      const [dx,dy,dz] = w.map((v,i)=>((v-prev.w[i])*right/left + (next.w[i]-v)*left/right)/(left+right));
      const skew = [[0,-dz,dy],[dz,0,-dx],[-dy,dx,0]];
      const w2 = w.reduce((sum,x)=>sum+x*x,0);
      angularTravel += Math.sqrt(w2)*dt;
      seconds += dt;
      widestInterval = Math.max(widestInterval, dt);
      for (let i=0; i<3; i++) {
        if (!mask[i]) continue;
        const a = cur.a[i];
        const row = w.map((v,j)=>skew[i][j]+w[i]*v-(i===j?w2:0));
        energy += dt*a*a;
        for (let j=0; j<3; j++) {
          for (let k=0; k<3; k++) normal[j][k] += dt*row[j]*row[k];
          normal[j][3] += dt*row[j]*a;
        }
      }
    }
    if (angularTravel < .12 || energy <= 0) return false;
    const rhs = normal.map(row=>row[3]);
    // Regularize the unobservable component along a fixed axis of rotation.
    for (let i=0;i<3;i++) normal[i][i]+=.0001;
    for (let i=0;i<3;i++) {
      let pivot=i;
      for(let j=i+1;j<3;j++) if(Math.abs(normal[j][i])>Math.abs(normal[pivot][i])) pivot=j;
      [normal[i],normal[pivot]]=[normal[pivot],normal[i]];
      const scale=normal[i][i];
      for(let k=i;k<4;k++) normal[i][k]/=scale;
      for(let j=0;j<3;j++) if(j!==i) {
        const factor=normal[j][i];
        for(let k=i;k<4;k++) normal[j][k]-=factor*normal[i][k];
      }
    }
    const offset=normal.map(row=>row[3]);
    const residual=Math.max(0,energy-rhs.reduce((sum,v,i)=>sum+v*offset[i],0));
    // A central difference smooths angular acceleration at coarse cadence.
    // At high cadence, even modest unexplained translation is meaningful.
    const relativeError = Math.min(.14, .018 + 1.4 * widestInterval);
    return Math.hypot(...offset)<=.22 && residual <= Math.max(.12*.12*seconds,relativeError*energy);
  }
  function detector(onMove) {
    let source, last, anchor, quietMean, quietSince, lowNorm, highNorm, radialFloor, reference, armed, stroke;
    let previousRate, previousAcceleration, prelude;
    function reset() {
      source = null;
      last = null;
      anchor = reference = stroke = null;
      armed = false;
      previousRate = previousAcceleration = null;
      prelude = [];
    }
    reset();

    // Express a previously observed vector in the current device frame.
    // DeviceMotion rotationRate is X/Y/Z in degrees per second.
    function turn(v,rate,dt) {
      const r = rate.map((x,i) => -(x+previousRate[i])*.5*Math.PI/180*dt);
      const angle = Math.hypot(...r);
      if (angle < 1e-6) return v;
      const [x,y,z] = r.map(n => n/angle);
      const dot = x*v[0]+y*v[1]+z*v[2], c=Math.cos(angle), s=Math.sin(angle);
      return [c*v[0]+s*(y*v[2]-z*v[1])+(1-c)*dot*x,
              c*v[1]+s*(z*v[0]-x*v[2])+(1-c)*dot*y,
              c*v[2]+s*(x*v[1]-y*v[0])+(1-c)*dot*z];
    }
    function sample(values, raw, time, spin) {
      if (!values || !Number.isFinite(time)) return null;
      const axes = [values.x, values.y, values.z];
      const mask = axes.map(Number.isFinite);
      // A partial raw vector has no observable total magnitude. It cannot
      // distinguish a tilt from a translation; the touch input stays usable.
      if (raw ? !mask.every(Boolean) : !mask.some(Boolean)) return null;
      const key = Number(raw) + ':' + mask.join(',');
      if (key !== source || time <= last || time - last > 240) reset();
      const dt = last === null ? 0 : (time - last) / 1000;
      source = key;
      last = time;
      const measured = axes.map((v,i) => mask[i] ? v : 0);
      const length = Math.hypot(...measured);
      if (raw && length < 1) { reset(); return null; }
      const rate = spin && [spin.alpha,spin.beta,spin.gamma];
      const rotating = rate && rate.every(Number.isFinite);
      if (rotating && previousRate && armed && dt>0) {
        if (raw) reference=turn(reference,rate,dt);
        if (stroke) stroke.direction=turn(stroke.direction,rate,dt);
      }
      previousRate=rotating?rate:null;
      const resting = raw ? Math.abs(length - 9.80665) < .45 : length < .48;
      if (!resting) anchor = null;
      else {
        if (!anchor || Math.hypot(...measured.map((v,i) => v - anchor[i])) > .35) {
          anchor = measured;
          quietMean = measured.slice();
          lowNorm = highNorm = length;
          quietSince = time;
        } else {
          // Average the stable samples instead of treating one noisy reading
          // as the gravity vector for an entire subsequent stroke.
          const weight = dt / Math.max(dt, (time - quietSince) / 1000);
          for (let i = 0; i < 3; i++) quietMean[i] += weight * (measured[i] - quietMean[i]);
          lowNorm = Math.min(lowNorm, length);
          highNorm = Math.max(highNorm, length);
        }
        // Two quiet boundaries lie between samples. Allow one sample interval
        // of uncertainty (at most 70 ms) in the 240 ms settling window.
        if (time - quietSince >= 240-Math.min(dt*1000,70)) {
          // Freeze this gravity direction throughout the gesture. Updating it
          // during the first lobe would turn braking into a fictitious return.
          reference = raw ? quietMean.slice() : [0,0,0];
          const restNorm = Math.hypot(...reference);
          radialFloor = Math.max(.16, highNorm - restNorm + .055, restNorm - lowNorm + .055);
          armed = true;
          stroke = null;
        }
      }
      if (!armed) return false;
      const a = measured.map((v,i) => v - reference[i]);
      const strength = Math.hypot(...a);
      if (strength>15) { reset(); return false; }
      const reading = rotating ? {a,w:rate.map(v=>v*Math.PI/180),time} : null;
      const previous = previousAcceleration;
      previousAcceleration = a;
      if (!stroke) {
        if (strength < .8) {
          if (!reading) prelude = [];
          else {
            prelude.push(reading);
            while (prelude[0].time < time-260) prelude.shift();
          }
          return false;
        }
        // A near-1g onset from rest is a jolt. Require another settled grip.
        if (strength>8) { reset(); return false; }
        stroke = {start:time, direction:a.map(v => v / strength), phase:0, impulse:0, radial:0, speed:0, peak:0, minSpeed:0, rotation:prelude};
        prelude = [];
      }
      if (time - stroke.start > 1100) { armed = false; stroke = null; return false; }
      // A pure rotation preserves |g|. Require a resolved excursion outside
      // the rest noise as independent evidence when linear acceleration is absent.
      stroke.radial = Math.max(stroke.radial, Math.abs(length - Math.hypot(...reference)));
      const along = a.reduce((sum,v,i) => sum + v * stroke.direction[i], 0);
      // Signed velocity distinguishes an actual return from simply braking
      // to a stop before a second push in the original direction.
      const before = previous ? previous.reduce((sum,v,i)=>sum+v*stroke.direction[i],0) : 0;
      stroke.speed += .5*(before+along)*dt;
      stroke.peak = Math.max(stroke.peak,stroke.speed);
      stroke.minSpeed = Math.min(stroke.minSpeed,stroke.speed);
      if (reading) stroke.rotation.push(reading);
      else stroke.rotation.length=0;
      const sign = stroke.phase === 1 ? -1 : 1;
      const impulse = along * sign;
      if (onMove && (!raw || stroke.radial >= radialFloor)) onMove(Math.max(-1,Math.min(1,along/4)));
      if (impulse >= .4) stroke.impulse += impulse * dt;
      else if (impulse <= -.65 && stroke.impulse >= .045 && stroke.phase < 2) {
        if (stroke.phase === 1 && (time-stroke.start < 130 || stroke.minSpeed > -Math.max(.032,.24*stroke.peak))) { armed = false; return false; }
        stroke.phase++;
        stroke.impulse = -impulse * dt;
      }
      if (stroke.phase === 2 && along >= .4 && stroke.impulse >= .045 &&
          time - stroke.start >= 120 && (!raw || stroke.radial >= radialFloor)) {
        const wristOnly = followsWrist(stroke.rotation, mask);
        armed = false;
        stroke = anchor = null;
        return !wristOnly;
      }
      return false;
    }
    return {reset,sample};
  }

  // start is invoked synchronously under the platform's user gesture. Its
  // disposer must also cover the period while the permission request is open.
  const labels={off:'启用体感',requesting:'请求授权中',waiting:'已启用 · 等数据',on:'体感已连接',
    denied:'未获授权 · 重试',empty:'无动作数据 · 重试',unavailable:'体感不可用 · 重试',timeout:'授权超时 · 重试'};
  function session({start,atTable,canEnable=atTable,shake,changed,notify,move,now=Date.now}) {
    const sensors=[detector(move),detector(move)];
    // Total magnitude is invariant under a wrist turn. Its signed departure
    // from 1g retains the vertical part of a return even without a gyroscope.
    const vertical=detector(move);
    let generation=0,dispose=null,timer=null,status='off',lastData=0;
    function set(value) { if(status!==value){status=value;changed(value);} }
    function reset(){sensors.forEach(sensor=>sensor.reset());vertical.reset();if(move)move(0);}
    function stop(next='off') {
      generation++; clearTimeout(timer); timer=null;
      if(dispose){const cleanup=dispose;dispose=null;cleanup();}
      reset();set(next);
    }
    function enable() {
      if(['on','requesting','waiting'].includes(status)||!canEnable())return;
      const token=++generation;
      const active=()=>token===generation;
      function fail(message,reason='unavailable') { if(active()){stop(reason);notify(message);} }
      function monitor(){
        if(!active())return;
        const remaining=(status==='waiting'?9000:5000)-(now()-lastData);
        if(remaining<=0)fail('未收到体感数据，可点签筒摇签','empty');
        else timer=setTimeout(monitor,remaining);
      }
      set('requesting');timer=setTimeout(()=>fail('体感授权超时，可点签筒摇签','timeout'),12000);
      try {
        const cleanup=start({
          active,
          ready(){if(active()){clearTimeout(timer);lastData=now();set('waiting');timer=setTimeout(monitor,9000);}},
          sample(values,raw,stamp,spin){
            if(!active()||(status!=='waiting'&&status!=='on'))return;
            const t=now(),at=atTable();
            const sensor=sensors[raw?1:0];
            const sampleTime=Number.isFinite(stamp)?stamp:t;
            // Keep observing real rest while the cup animation owns the desk.
            // Only the atTable phase may commit an observed return.
            let movement=sensor.sample(values,raw,sampleTime,spin);
            if(movement===null)return;
            // Full angular data uses the vector fit; a magnitude-only vote
            // would bypass the eccentric wrist check.
            if(raw && !(spin && [spin.alpha,spin.beta,spin.gamma].every(Number.isFinite))){
              const radial=Math.hypot(values.x,values.y,values.z)-9.80665;
              const returned=vertical.sample({x:radial},false,sampleTime);
              movement=movement||returned;
            }
            lastData=t;
            if(status==='waiting'){set('on');clearTimeout(timer);timer=setTimeout(monitor,5000);}
            if(at && movement)shake();
          },
          reset,fail
        });
        if(active())dispose=cleanup;else if(cleanup)cleanup();
      }catch(_){fail('体感不可用，可点签筒摇签');}
    }
    function toggle(){if(['on','requesting','waiting'].includes(status))stop();else enable();}
    return {enable,stop,toggle,reset,get status(){return status;}};
  }
  const api={detector,session,labels};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.RitualMotion=api;
})(typeof window!=='undefined'?window:this);
