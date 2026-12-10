(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.LumaPlaybackContinuity=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';

  function finitePosition(value){
    const position=Number(value);
    return Number.isFinite(position)&&position>=0?position:0;
  }

  function resolveContinuationPosition(livePosition,minimumPosition=0){
    return Math.max(finitePosition(livePosition),finitePosition(minimumPosition));
  }

  function isSafeNativeStart(expectedPosition,actualPosition,confirmed=true){
    if(confirmed!==true)return false;
    const expected=finitePosition(expectedPosition),actual=Number(actualPosition);
    if(!Number.isFinite(actual)||actual<0)return false;
    const tolerance=Math.max(1.25,Math.min(3,expected*.04));
    return actual>=Math.max(0,expected-tolerance)&&actual<=expected+tolerance;
  }

  return{resolveContinuationPosition,isSafeNativeStart};
});
