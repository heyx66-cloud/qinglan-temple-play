(function () {
  'use strict';
  window.startTempleMotion=function({active,ready,sample,reset,fail}) {
    const motion=window.DeviceMotionEvent;
    if(!window.isSecureContext || !motion){fail('此设备无法使用体感，可点签筒摇签');return;}
    const facing=window.screen && window.screen.orientation;
    function read(e){
      if(!active())return;
      // Safari can expose a null/partial linear triplet alongside a usable
      // accelerometer. Give each channel its own history and one game lock.
      if(e.acceleration)sample(e.acceleration,false,e.timeStamp,e.rotationRate);
      if(e.accelerationIncludingGravity)sample(e.accelerationIncludingGravity,true,e.timeStamp,e.rotationRate);
    }
    function attach(result){
      if(!active())return;
      if(result!=='granted'){fail('体感未获授权，可点签筒摇签','denied');return;}
      ready();
      window.addEventListener('devicemotion',read);
      window.addEventListener('orientationchange',reset);
      if(facing?.addEventListener)facing.addEventListener('change',reset);
    }
    if(typeof motion.requestPermission==='function'){
      // Safari requires this call before the first await in the input handler.
      Promise.resolve(motion.requestPermission()).then(attach).catch(()=>fail('体感未获授权，可点签筒摇签','denied'));
    }else attach('granted');
    return ()=>{
      window.removeEventListener('devicemotion',read);
      window.removeEventListener('orientationchange',reset);
      if(facing?.removeEventListener)facing.removeEventListener('change',reset);
    };
  };
})();
