(function(root){
  'use strict';
  var cards = [
    {id:'small-03',number:'第三签',grade:'小吉',poem:['微风携喜至','新叶向阳生','莫嫌春意浅','小步亦前行'],note:'此签寓意小有收获，好运藏在日常之间。一点意外的惊喜，一件顺利办成的小事，都可能让心情明亮起来。眼下适合稳稳向前，不必急求大成，积攒的小幸运，也能铺成一段好光景。'},
    {id:'middle-12',number:'第十二签',grade:'中吉',poem:['雨歇山色新','溪回路渐明','长风催轻棹','好景伴君行'],note:'此签寓意渐入顺境，先前的阻滞正在松动。手头的事情，有望朝期待的方向发展；曾经犹豫的一步，也可以慢慢迈出。保持自己的节奏，留意身边的机会，好消息值得期待。'},
    {id:'great-23',number:'第二十三签',grade:'大吉',poem:['云开见晴日','风顺送轻舟','前路逢春色','佳音入小楼'],note:'此签寓意时来运转，渐入佳境。先前停滞的事情，有望迎来转机；等待的消息，也多了一分好意。遇到机会，不妨主动向前一步，让好运与自己的努力相逢。'}
  ];
  cards.forEach(function(c){Object.freeze(c.poem);Object.freeze(c);});Object.freeze(cards);
  function find(id){return cards.filter(function(c){return c.id===id;})[0]||null;}
  function draw(random){var value=(random||Math.random)();if(typeof value!=='number'||!isFinite(value)||value<0||value>=1)throw new Error('抽签随机数无效');return cards[Math.floor(value*cards.length)];}
  var KEY='dengyu.fortunes.v1',serial=0;
  function createJournal(storage){
    function list(){
      var raw=storage.getItem(KEY);if(raw===null||raw===undefined||raw==='')return [];
      var data;try{data=JSON.parse(raw);}catch(_){throw new Error('签册暂时无法读取，原有记录已保留');}
      if(!Array.isArray(data)||data.some(function(e){return !e||typeof e.id!=='string'||!find(e.cardId)||typeof e.createdAt!=='number'||!isFinite(e.createdAt);}))throw new Error('签册格式异常，原有记录已保留');
      return data.slice().sort(function(a,b){return b.createdAt-a.createdAt;}).slice(0,60);
    }
    return {list:list,add:function(cardId,requestId){
      if(!find(cardId))throw new Error('签文不存在');
      var entries=list();
      if(requestId!==undefined){
        if(typeof requestId!=='string'||!requestId||requestId.length>100)throw new Error('签册记录编号无效');
        var saved=entries.find(function(entry){return entry.id===requestId;});
        if(saved){
          if(saved.cardId!==cardId)throw new Error('签册记录编号冲突');
          return saved;
        }
      }
      var now=Date.now(),entry={id:requestId||now.toString(36)+'-'+(++serial).toString(36)+'-'+Math.random().toString(36).slice(2,9),cardId:cardId,createdAt:now};
      entries.unshift(entry);storage.setItem(KEY,JSON.stringify(entries.slice(0,60)));return entry;
    }};
  }
  var api={cards:cards,draw:draw,find:find,createJournal:createJournal};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.Fortunes=api;
})(typeof window!=='undefined'?window:this);
