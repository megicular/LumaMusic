/* The visual uses the existing transition analysis; it never changes the mix. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.LumaHandoffRhythm=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const turn=2*Math.PI;
  const timeOf=event=>typeof event==='number'?event:Number(event?.time);
  function localGrid(map,tempo,start,end){
    const step=Number(tempo?.step),confidence=Number(tempo?.confidence);
    if(!Number.isFinite(confidence)||confidence<.42||!(step>=.27&&step<=1.35)||!(end>start))return null;
    const events=map?.beats?.length?map.beats:map?.pulseBeats;
    if(!events?.length)return null;
    // Only keep nearby time markers. The prepared mix already owns the analysis maps.
    const spacing=step*3,low=start-spacing,high=end+spacing;let lo=0,hi=events.length;
    while(lo<hi){const mid=(lo+hi)>>>1;if(timeOf(events[mid])<low)lo=mid+1;else hi=mid;}
    const times=[],indices=[];let consistent=0,intervals=0;
    for(let i=lo;i<events.length&&times.length<220;i++){
      const time=timeOf(events[i]);if(!Number.isFinite(time))continue;if(time>high)break;
      if(!times.length){times.push(time);indices.push(0);continue;}
      const gap=time-times.at(-1);if(gap<step*.53)continue;
      const steps=Math.max(1,Math.round(gap/step));
      intervals++;
      if(steps<=3&&Math.abs(gap/steps-step)<=step*.29)consistent++;
      times.push(time);indices.push(indices.at(-1)+steps);
    }
    const last=times.at(-1);
    if(times.length<4||consistent/intervals<.8||times[0]>start+spacing||last<end-spacing)return null;
    return{times,indices,step};
  }
  function createTransitionRhythm(result,recipe){
    const outStart=Number(recipe?.startAt),inStart=Math.max(0,Number(recipe?.introOffset)||0);
    const outLength=Number(recipe?.outgoingDuration??recipe?.duration),inLength=Number(recipe?.incomingSourceDuration??recipe?.incomingDuration??recipe?.duration);
    return{
      outgoing:localGrid(result?.maps?.outgoing,result?.profiles?.outgoing?.tempo?.outro,outStart,outStart+outLength),
      incoming:localGrid(result?.maps?.incoming,result?.profiles?.incoming?.tempo?.intro,inStart,inStart+inLength)
    };
  }
  function phaseAt(rhythm,position,anchor){
    if(!Number.isFinite(position))return 0;
    if(!rhythm)return (position-anchor)*turn/1.6;
    const {times,indices,step}=rhythm;
    if(position<=times[0])return (position-times[0])/step*turn/2;
    const last=times.length-1;
    if(position>=times[last])return (indices[last]+(position-times[last])/step)*turn/2;
    let lo=0,hi=last;
    while(hi-lo>1){const mid=(lo+hi)>>>1;if(times[mid]<=position)lo=mid;else hi=mid;}
    const ratio=(position-times[lo])/(times[hi]-times[lo]);
    // One visual wave per two beats: slower than flashing on each beat, with the same timing.
    return (indices[lo]+(indices[hi]-indices[lo])*ratio)*turn/2;
  }
  return{createTransitionRhythm,phaseAt};
});
