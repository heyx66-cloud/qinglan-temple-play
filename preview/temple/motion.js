(function () {
  'use strict';
  window.startTempleMotion=function({active,ready,sample,reset,fail}) {
    const motion=window.DeviceMotionEvent;
    if(!window.isSecureContext || !motion){fail('此设备无法使用体感，可点签筒摇签');return;}
    const facing=window.screen && window.screen.orientation;
    function read(e){
      if(!active())return;
      const spin=e.rotationRate;
      if(spin&&[spin.alpha,spin.beta,spin.gamma].some(v=>Number.isFinite(v)&&Math.abs(v)>95)){reset();return;}
      const a=e.acceleration;
      if(a&&[a.x,a.y,a.z].some(Number.isFinite))sample(a,false);
      else sample(e.accelerationIncludingGravity,true);
    }
    function attach(result){
      if(!active())return;
      if(result!=='granted'){fail('体感未获授权，可点签筒摇签');return;}
      window.addEventListener('devicemotion',read);
      window.addEventListener('orientationchange',reset);
      if(facing?.addEventListener)facing.addEventListener('change',reset);
      ready();
    }
    if(typeof motion.requestPermission==='function'){
      // Safari requires this call before the first await in the input handler.
      Promise.resolve(motion.requestPermission()).then(attach,()=>fail('体感未获授权，可点签筒摇签'));
    }else attach('granted');
    return ()=>{
      window.removeEventListener('devicemotion',read);
      window.removeEventListener('orientationchange',reset);
      if(facing?.removeEventListener)facing.removeEventListener('change',reset);
    };
  };
})();
