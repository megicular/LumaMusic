(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.LumaQueueOperations=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';

  function move(items,fromIndex,toIndex){
    const queue=Array.isArray(items)?items.slice():[],from=Number(fromIndex),to=Number(toIndex);
    if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||from>=queue.length||to<0||to>=queue.length||from===to)return queue;
    const[moved]=queue.splice(from,1);queue.splice(to,0,moved);return queue;
  }

  function remove(items,index){
    const queue=Array.isArray(items)?items.slice():[],target=Number(index);
    if(Number.isInteger(target)&&target>=0&&target<queue.length)queue.splice(target,1);
    return queue;
  }

  function insertNext(items,currentIndex,track){
    const queue=Array.isArray(items)?items.slice():[],current=Number(currentIndex);
    if(!track)return{queue,currentIndex:Number.isInteger(current)?current:-1,insertedIndex:-1,alreadyCurrent:false};
    if(!Number.isInteger(current)||current<0||current>=queue.length)return{queue:[track],currentIndex:-1,insertedIndex:0,alreadyCurrent:false};
    const currentId=queue[current]?.id,existing=queue.findIndex(item=>item?.id===track.id);
    if(existing===current)return{queue,currentIndex:current,insertedIndex:current,alreadyCurrent:true};
    let adjustedCurrent=current;if(existing>=0){queue.splice(existing,1);if(existing<adjustedCurrent)adjustedCurrent--;}
    const insertedIndex=adjustedCurrent+1;queue.splice(insertedIndex,0,track);
    return{queue,currentIndex:adjustedCurrent,insertedIndex,alreadyCurrent:track.id===currentId};
  }

  function centeredScrollTop(currentScrollTop,viewportHeight,itemViewportTop,itemHeight,scrollHeight){
    const scroll=Number(currentScrollTop)||0,viewport=Math.max(0,Number(viewportHeight)||0);
    const itemTop=Number(itemViewportTop)||0,height=Math.max(0,Number(itemHeight)||0);
    const maximum=Math.max(0,(Number(scrollHeight)||0)-viewport);
    return Math.max(0,Math.min(maximum,scroll+itemTop-(viewport-height)/2));
  }

  return {VERSION:'1.1.0',move,remove,insertNext,centeredScrollTop};
});
