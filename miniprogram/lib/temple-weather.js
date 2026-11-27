(function (root) {
  'use strict';
  const beijing = {latitude: 39.9, longitude: 116.4};
  const conditions = {
    0:'晴', 1:'大部晴朗', 2:'局部多云', 3:'阴', 45:'雾', 48:'雾凇',
    51:'小毛雨',53:'毛雨',55:'浓毛雨',56:'冻毛雨',57:'冻毛雨',
    61:'小雨',63:'中雨',65:'大雨',66:'冻雨',67:'冻雨',
    71:'小雪',73:'中雪',75:'大雪',77:'米雪',80:'阵雨',81:'阵雨',82:'强阵雨',
    85:'阵雪',86:'强阵雪',95:'雷雨',96:'雷雨伴冰雹',99:'雷雨伴冰雹'
  };
  function kind(code) {
    if ([71,73,75,77,85,86].includes(code)) return 'snow';
    if (code>=51) return 'rain';
    if (code>=45) return 'fog';
    return code>=2?'cloud':'sun';
  }
  function bounded(action, ms) {
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('timeout')),ms);
      Promise.resolve().then(action).then(resolve,reject).finally(()=>clearTimeout(timer));
    });
  }
  const minute=60000;
  function observationTime(time,offset){
    if(typeof time!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(time)||
      !Number.isInteger(offset)||Math.abs(offset)>14*3600)return NaN;
    const utc=Date.parse(time+':00Z');
    if(!Number.isFinite(utc)||new Date(utc).toISOString().slice(0,16)!==time)return NaN;
    return utc-offset*1000;
  }
  function createSession({locate,request,display}){
    let generation=0, point=beijing, enabled=false, paused=false, disposed=false, due=0, timer, busy=false;
    function schedule(){
      clearTimeout(timer);
      if(enabled&&!paused&&!busy)timer=setTimeout(resume,Math.max(0,due-Date.now()));
    }
    async function update(local=false){
      clearTimeout(timer);
      const revision=++generation;
      busy=true;
      display({source:'loading',label:local?'正在定位…':'正在更新天气…'});
      if(local){
        try{
          const {latitude,longitude}=await bounded(()=>revision===generation?locate():null,5500);
          if(revision!==generation)return;
          if(Number.isFinite(latitude)&&Math.abs(latitude)<=90&&Number.isFinite(longitude)&&Math.abs(longitude)<=180){
            point={latitude:+latitude.toFixed(1),longitude:+longitude.toFixed(1)};
          }
        }catch(_){}
      }
      if(revision!==generation)return;
      const place=point===beijing?'北京':'所在地';
      const url='https://api.open-meteo.com/v1/forecast?latitude='+point.latitude+'&longitude='+point.longitude+'&current=weather_code,temperature_2m&timezone=auto';
      let result={source:'offline',kind:'sun',label:'离线 · 晴景'};
      let next=Date.now()+5*minute;
      try{
        const response=await bounded(()=>revision===generation?request(url):null,8500);
        if(revision!==generation)return;
        const current=response.current, time=observationTime(current.time,response.utc_offset_seconds);
        const now=Date.now(),age=now-time;
        if(Number.isFinite(time)&&age>=-5*minute&&Number.isFinite(current.temperature_2m)&&conditions[current.weather_code]&&Number.isInteger(current.weather_code)){
          if(age>=60*minute)result={source:'stale',kind:'sun',label:'天气已过期 · 晴景'};
          else{
            result={source:'Open-Meteo',kind:kind(current.weather_code),time:current.time,label:place+' · '+conditions[current.weather_code]+' '+Math.round(current.temperature_2m)+'°'};
            next=Math.min(now+15*minute,time+60*minute);
          }
        }
      }catch(_){}
      if(revision!==generation)return;
      busy=false;due=next;
      display(result);schedule();
    }
    function resume(){
      paused=false;
      if(!enabled||busy)return;
      if(Date.now()>=due)return update();
      schedule();
    }
    function pause(){
      paused=true;++generation;clearTimeout(timer);
      if(busy)due=0;
      busy=false;
    }
    return {
      select(local){if(disposed)return;enabled=true;paused=false;point=beijing;return update(local);},
      resume,pause,
      close(){pause();disposed=true;enabled=false;point=beijing;}
    };
  }
  const api={createSession};
  if(typeof module==='object'&&module.exports) module.exports=api;
  else root.TempleWeather=api;
})(typeof window==='undefined'?globalThis:window);
