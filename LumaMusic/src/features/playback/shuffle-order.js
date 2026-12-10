(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.LumaShuffleOrder=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';

  function create(items,currentId,random=Math.random){
    const source=Array.isArray(items)?items.slice():[];
    if(source.length<2)return source;
    const currentIndex=source.findIndex(item=>item?.id===currentId),current=currentIndex>=0?source.splice(currentIndex,1)[0]:source.shift();
    for(let index=source.length-1;index>0;index--){
      const draw=Number(random()),swap=Math.max(0,Math.min(index,Math.floor((Number.isFinite(draw)?draw:0)* (index+1))));
      [source[index],source[swap]]=[source[swap],source[index]];
    }
    return [current,...source];
  }

  function pickStart(items,currentId,random=Math.random){
    const source=Array.isArray(items)?items.slice():[];
    if(!source.length)return null;
    const eligible=source.length>1?source.filter(item=>item?.id!==currentId):source;
    const pool=eligible.length?eligible:source;
    const draw=Number(random()),normalized=Number.isFinite(draw)?Math.max(0,Math.min(.9999999999999999,draw)):0;
    return pool[Math.min(pool.length-1,Math.floor(normalized*pool.length))]||null;
  }

  return {VERSION:'1.0.0',create,pickStart};
});
