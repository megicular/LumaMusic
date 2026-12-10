'use strict';

const clamp=(value,min=0,max=1)=>Math.max(min,Math.min(max,Number(value)||0));
const db=value=>20*Math.log10(Math.max(1e-9,Number(value)||0));
function median(values){if(!values.length)return 0;const sorted=values.slice().sort((a,b)=>a-b);return sorted[Math.floor(sorted.length/2)];}
function percentile(values,p){if(!values.length)return 0;const sorted=values.slice().sort((a,b)=>a-b);return sorted[Math.min(sorted.length-1,Math.max(0,Math.round((sorted.length-1)*p)))];}
function normalizeTempo(bpm){bpm=Number(bpm)||0;if(!bpm)return 0;while(bpm<72)bpm*=2;while(bpm>144)bpm/=2;return bpm;}
function eventTime(event){return typeof event==='number'?event:Number(event?.time);}

function tempoProfile(map,start,end){
  const beats=(map?.beats?.length?map.beats:map?.pulseBeats)||[],gaps=[],confidences=[];
  let previous=0;
  for(const beat of beats){
    const time=eventTime(beat);if(!Number.isFinite(time)||time<start||time>end)continue;
    if(previous){let gap=time-previous;while(gap<.34)gap*=2;while(gap>1.1)gap*=.5;if(gap>=.34&&gap<=1.1)gaps.push(gap);}
    if(Number.isFinite(Number(beat?.confidence)))confidences.push(Number(beat.confidence));previous=time;
  }
  if(gaps.length<3){const step=Number(map?.gridStep)||0;return {bpm:normalizeTempo(step?60/step:0),step,confidence:gaps.length?.35:.18,beatCount:gaps.length+1,variation:1};}
  const step=median(gaps),deviations=gaps.map(gap=>Math.abs(gap-step)),variation=median(deviations)/Math.max(.001,step);
  return {bpm:normalizeTempo(60/step),step,confidence:clamp((1-variation*8)*.72+clamp(gaps.length/24)*.18+(median(confidences)||.5)*.1),beatCount:gaps.length+1,variation};
}

function tempoFromEnergy(decoded,start,end,fallback){
  const hop=Number(decoded.hopSec)||.01,source=decoded.hitEnergy||decoded.lowEnergy||[],from=Math.max(1,Math.floor(start/hop)),to=Math.min(source.length-1,Math.ceil(end/hop));
  if(to-from<300)return fallback;
  const novelty=[];let slow=0;
  for(let index=from;index<=to;index++){const value=Number(source[index])||0;slow=slow*.94+value*.06;novelty.push(Math.max(0,value-slow*.82));}
  const minLag=Math.round(.34/hop),maxLag=Math.round(.84/hop),scores=[];let best={lag:0,score:0};
  for(let lag=minLag;lag<=maxLag;lag++){let sum=0,left=0,right=0;for(let index=lag;index<novelty.length;index++){const a=novelty[index],b=novelty[index-lag];sum+=a*b;left+=a*a;right+=b*b;}const score=sum/Math.sqrt(Math.max(1e-12,left*right));scores.push(score);if(score>best.score)best={lag,score};}
  const baseline=median(scores),contrast=best.score>0?clamp((best.score-baseline)/Math.max(.02,best.score),0,1):0,confidence=clamp(best.score*.6+contrast*.4,0,1);
  if(!best.lag||confidence<Math.max(.32,(Number(fallback?.confidence)||0)*.72))return fallback;
  const step=best.lag*hop,bpm=normalizeTempo(60/step);return{bpm,step:60/bpm,confidence:Number(Math.max(confidence,fallback?.confidence*.55||0).toFixed(3)),beatCount:Math.round((end-start)/(60/bpm)),variation:Number((1-confidence).toFixed(3)),source:'edge-energy'};
}

function aggregateEnergy(decoded,integratedLufs){
  const {fullEnergy=[],lowEnergy=[],vocalEnergy=[],hopSec=.01}=decoded,group=Math.max(1,Math.round(.25/hopSec)),points=[];
  const globalRms=Math.sqrt(fullEnergy.reduce((sum,value)=>sum+value*value,0)/Math.max(1,fullEnergy.length));
  const fallbackLufs=db(globalRms)-.7,referenceLufs=Number.isFinite(integratedLufs)?integratedLufs:fallbackLufs,calibration=referenceLufs-db(globalRms);
  for(let offset=0;offset<fullEnergy.length;offset+=group){
    const end=Math.min(fullEnergy.length,offset+group);let fullSq=0,lowSq=0,vocalSq=0,peak=0;
    for(let index=offset;index<end;index++){
      const full=fullEnergy[index]||0,low=lowEnergy[index]||0,vocal=vocalEnergy[index]||0;
      fullSq+=full*full;lowSq+=low*low;vocalSq+=vocal*vocal;peak=Math.max(peak,decoded.framePeaks?.[index]||0);
    }
    const count=Math.max(1,end-offset),full=Math.sqrt(fullSq/count),low=Math.sqrt(lowSq/count),vocal=Math.sqrt(vocalSq/count);
    const loudness=db(full)+calibration,activity=clamp((loudness-(referenceLufs-34))/28),vocalRatio=vocal/Math.max(1e-7,vocal+low*.8);
    points.push({time:(offset+(end-offset)/2)*hopSec,loudness:Number(loudness.toFixed(2)),activity:Number(activity.toFixed(3)),vocal:Number((clamp((vocalRatio-.28)*1.75)*activity).toFixed(3)),low:Number(clamp(low/Math.max(1e-7,full)).toFixed(3)),peak:Number(peak.toFixed(5))});
  }
  return {points,referenceLufs,globalRms};
}

function silenceSegments(points,referenceLufs,duration){
  const threshold=Math.max(-62,referenceLufs-30),segments=[];let start=null;
  for(let index=0;index<=points.length;index++){
    const point=points[index],silent=point&&point.loudness<threshold;
    if(silent&&start===null)start=Math.max(0,point.time-.125);
    if(!silent&&start!==null){const end=point?point.time-.125:duration;if(end-start>=.35)segments.push({start:Number(start.toFixed(3)),end:Number(end.toFixed(3)),duration:Number((end-start).toFixed(3))});start=null;}
  }
  return segments;
}

function pointAt(points,time){if(!points.length)return {loudness:-60,activity:0,vocal:0,low:0,peak:0};const index=Math.max(0,Math.min(points.length-1,Math.round(time/.25-.5)));return points[index];}
function windowMean(points,start,end,key,fallback=0){let sum=0,count=0;for(const point of points){if(point.time<start||point.time>end)continue;sum+=Number(point[key])||0;count++;}return count?sum/count:fallback;}
function regionStats(points,start,end){
  const selected=points.filter(point=>point.time>=start&&point.time<=end),active=selected.filter(point=>point.activity>.08);
  const source=active.length?active:selected;
  return {lufs:Number((median(source.map(point=>point.loudness))||-60).toFixed(2)),vocal:Number((source.reduce((sum,point)=>sum+point.vocal,0)/Math.max(1,source.length)).toFixed(3)),activity:Number((source.reduce((sum,point)=>sum+point.activity,0)/Math.max(1,source.length)).toFixed(3)),peak:Number((Math.max(0,...source.map(point=>point.peak))).toFixed(5))};
}
function findStructure(points,referenceLufs,duration,silences){
  const activeThreshold=referenceLufs-10;let introEnd=Math.min(12,duration*.08),outroStart=Math.max(introEnd,duration-Math.min(12,duration*.08));
  for(let index=0;index<points.length-4;index++){
    const window=points.slice(index,index+4);if(window.every(point=>point.loudness>activeThreshold&&point.activity>.32)){introEnd=Math.max(1,window[0].time);break;}
  }
  for(let index=points.length-4;index>=0;index--){
    const window=points.slice(index,index+4);if(window.every(point=>point.loudness>activeThreshold&&point.activity>.32)){outroStart=Math.min(duration-1,window.at(-1).time);break;}
  }
  if(outroStart<introEnd)outroStart=Math.max(introEnd,duration-4);
  const sections=[{type:'intro',start:0,end:Number(introEnd.toFixed(2))}];
  silences.filter(segment=>segment.start>introEnd+3&&segment.end<outroStart-3&&segment.duration>=.75).slice(0,6).forEach(segment=>sections.push({type:'break',start:segment.start,end:segment.end}));
  sections.push({type:'body',start:Number(introEnd.toFixed(2)),end:Number(outroStart.toFixed(2))},{type:'outro',start:Number(outroStart.toFixed(2)),end:Number(duration.toFixed(2))});
  return sections.sort((a,b)=>a.start-b.start);
}
function transitionCandidates(map,points,start,end,limit=96){
  const beats=(map?.beats?.length?map.beats:map?.pulseBeats)||[];
  return beats.map((beat,index)=>({beat,time:eventTime(beat),index})).filter(item=>Number.isFinite(item.time)&&item.time>=start&&item.time<=end).map(item=>{
    const point=pointAt(points,item.time),beforeStart=Math.max(start,item.time-2.5),afterEnd=Math.min(end,item.time+3.5),vocalBefore=windowMean(points,beforeStart,item.time,'vocal',point.vocal),vocalAfter=windowMean(points,item.time,afterEnd,'vocal',point.vocal),activityBefore=windowMean(points,beforeStart,item.time,'activity',point.activity),activityAfter=windowMean(points,item.time,afterEnd,'activity',point.activity),activityTrend=clamp(activityAfter-activityBefore,-1,1),vocalTrend=clamp(vocalAfter-vocalBefore,-1,1),boundaryStrength=clamp(Math.abs(activityTrend)*.65+Math.abs(vocalTrend)*.35),accent=!!(item.beat?.combo==='downbeat'||item.beat?.combo==='drop'||item.beat?.primary);
    return {time:Number(item.time.toFixed(4)),strength:Number(clamp(Math.max(Number(item.beat?.strength)||0,Number(item.beat?.impact)||0)+(accent?.12:0),0,1.2).toFixed(3)),accent,vocal:point.vocal,loudness:point.loudness,activity:point.activity,vocalBefore:Number(vocalBefore.toFixed(3)),vocalAfter:Number(vocalAfter.toFixed(3)),activityBefore:Number(activityBefore.toFixed(3)),activityAfter:Number(activityAfter.toFixed(3)),activityTrend:Number(activityTrend.toFixed(3)),vocalTrend:Number(vocalTrend.toFixed(3)),boundaryStrength:Number(boundaryStrength.toFixed(3))};
  }).sort((a,b)=>(b.accent-a.accent)||(b.strength-a.strength)).slice(0,limit).sort((a,b)=>a.time-b.time);
}

function createTransitionProfile(decoded,map,loudness={}){
  const duration=Math.max(0,Number(decoded.duration)||Number(map?.duration)||0),edge=Math.min(60,duration);
  const integratedLufs=Number(loudness.integratedLufs),truePeakDb=Number(loudness.truePeakDb),loudnessRange=Number(loudness.loudnessRange);
  const aggregate=aggregateEnergy(decoded,Number.isFinite(integratedLufs)?integratedLufs:undefined),points=aggregate.points;
  const silences=silenceSegments(points,aggregate.referenceLufs,duration),intro=regionStats(points,0,edge),outro=regionStats(points,Math.max(0,duration-edge),duration);
  const introTempo=tempoFromEnergy(decoded,0,edge,tempoProfile(map,0,edge)),outroTempo=tempoFromEnergy(decoded,Math.max(0,duration-edge),duration,tempoProfile(map,Math.max(0,duration-edge),duration)),mapConfidence=clamp(Number(map?.confidence)||.5);
  const profileConfidence=clamp(mapConfidence*.45+introTempo.confidence*.25+outroTempo.confidence*.3);
  return {
    version:2,duration:Number(duration.toFixed(3)),confidence:Number(profileConfidence.toFixed(3)),
    loudness:{integratedLufs:Number((Number.isFinite(integratedLufs)?integratedLufs:aggregate.referenceLufs).toFixed(2)),truePeakDb:Number((Number.isFinite(truePeakDb)?truePeakDb:db(Math.max(1e-7,decoded.samplePeak||0))).toFixed(2)),range:Number((Number.isFinite(loudnessRange)?loudnessRange:percentile(points.map(point=>point.loudness),.9)-percentile(points.map(point=>point.loudness),.1)).toFixed(2)),intro,outro},
    tempo:{intro:introTempo,outro:outroTempo},silences,sections:findStructure(points,aggregate.referenceLufs,duration,silences),
    candidates:{intro:transitionCandidates(map,points,0,edge),outro:transitionCandidates(map,points,Math.max(0,duration-edge),duration)},
    edgeSeconds:edge,
  };
}

module.exports={createTransitionProfile,helpers:{aggregateEnergy,tempoProfile,tempoFromEnergy,regionStats,normalizeTempo,db,clamp}};
