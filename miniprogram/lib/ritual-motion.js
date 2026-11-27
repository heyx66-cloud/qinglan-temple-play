(function(root) {
  'use strict';
  // Units: device-frame m/s² and monotonic sample intervals in milliseconds.
  // A rest-to-rest return has three acceleration lobes along the travel line:
  // accelerate away, brake and reverse, then brake the returning hand.
  function detector() {
    let source, last, anchor, quietMean, quietSince, lowNorm, highNorm, radialFloor, reference, armed, stroke;
    function reset() {
      source = null;
      last = null;
      anchor = reference = stroke = null;
      armed = false;
    }
    reset();

    function sample(values, raw, time) {
      if (!values || !Number.isFinite(time)) return null;
      const axes = [values.x, values.y, values.z];
      const mask = axes.map(Number.isFinite);
      // A partial raw vector has no observable total magnitude. It cannot
      // distinguish a tilt from a translation; the touch input stays usable.
      if (raw ? !mask.every(Boolean) : !mask.some(Boolean)) { reset(); return null; }
      const key = Number(raw) + ':' + mask.join(',');
      if (key !== source || time <= last || time - last > 240) reset();
      const dt = last === null ? 0 : (time - last) / 1000;
      source = key;
      last = time;
      const measured = axes.map((v,i) => mask[i] ? v : 0);
      const length = Math.hypot(...measured);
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
        if (time - quietSince >= 240) {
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
      if (!stroke) {
        if (strength < .8) return false;
        stroke = {start:time, direction:a.map(v => v / strength), phase:0, impulse:0, outward:0, radial:0};
      }
      if (time - stroke.start > 1100) { armed = false; stroke = null; return false; }
      // A pure rotation preserves |g|. Require a resolved excursion outside
      // the rest noise as independent evidence when linear acceleration is absent.
      stroke.radial = Math.max(stroke.radial, Math.abs(length - Math.hypot(...reference)));
      const along = a.reduce((sum,v,i) => sum + v * stroke.direction[i], 0);
      const sign = stroke.phase === 1 ? -1 : 1;
      const impulse = along * sign;
      if (impulse >= .4) stroke.impulse += impulse * dt;
      else if (impulse <= -.65 && stroke.impulse >= .045 && stroke.phase < 2) {
        if (stroke.phase === 0) stroke.outward = stroke.impulse;
        // The middle lobe must at least brake the outward impulse, allowing
        // for sensor noise and coarse sampling near the zero crossings.
        else if (stroke.impulse < .85 * stroke.outward) { armed = false; return false; }
        stroke.phase++;
        stroke.impulse = -impulse * dt;
      }
      if (stroke.phase === 2 && stroke.impulse >= .045 &&
          time - stroke.start >= 120 && (!raw || stroke.radial >= radialFloor)) {
        armed = false;
        stroke = anchor = null;
        return true;
      }
      return false;
    }
    return {reset,sample};
  }

  // start is invoked synchronously under the platform's user gesture. Its
  // disposer must also cover the period while the permission request is open.
  function session({start,atTable,canEnable=atTable,shake,changed,notify,now=Date.now}) {
    const sensor=detector();
    let generation=0,dispose=null,timer=null,status='off',lastData=0;
    function set(value) { if(status!==value){status=value;changed(value);} }
    function stop() {
      generation++; clearTimeout(timer); timer=null;
      if(dispose){const cleanup=dispose;dispose=null;cleanup();}
      sensor.reset();set('off');
    }
    function enable() {
      if(status!=='off'||!canEnable())return;
      const token=++generation;
      const active=()=>token===generation;
      function fail(message) { if(active()){stop();notify(message);} }
      function monitor(){
        if(!active())return;
        const remaining=4000-(now()-lastData);
        if(remaining<=0)fail('未收到体感数据，可点签筒摇签');
        else timer=setTimeout(monitor,remaining);
      }
      set('requesting');timer=setTimeout(()=>fail('体感授权超时，可点签筒摇签'),12000);
      try {
        const cleanup=start({
          active,
          ready(){if(active()){clearTimeout(timer);lastData=now();set('waiting');timer=setTimeout(monitor,4000);}},
          sample(values,raw){
            if(!active()||(status!=='waiting'&&status!=='on'))return;
            const t=now(),movement=sensor.sample(values,raw,t);
            if(movement===null)return;
            lastData=t;set('on');
            if(!atTable())sensor.reset();else if(movement)shake();
          },
          reset:sensor.reset,fail
        });
        if(active())dispose=cleanup;else if(cleanup)cleanup();
      }catch(_){fail('体感不可用，可点签筒摇签');}
    }
    return {enable,stop,reset:sensor.reset,get status(){return status;}};
  }
  const api={detector,session};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.RitualMotion=api;
})(typeof window!=='undefined'?window:this);
