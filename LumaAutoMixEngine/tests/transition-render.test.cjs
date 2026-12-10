'use strict';
const assert=require('node:assert/strict');
const {AutomixEngine}=require('../src/core/planner.js');

function map(step,offset,duration){return{gridStep:step,confidence:.9,beats:Array.from({length:Math.floor((duration-offset)/step)},(_,index)=>({time:offset+index*step,strength:index%4?.58:1,combo:index%4?'':'downbeat'}))};}
function profile(edge,tempo,lufs,peak,vocal=.08,confidence=.9){
  const candidates=Array.from({length:48},(_,index)=>({time:edge==='outro'?156+index*.5:index*.5,strength:index%4?.58:1,accent:index%4===0,vocal,loudness:lufs,activity:.75}));
  return{duration:180,confidence,tempo:{intro:{bpm:tempo,step:60/tempo,confidence},outro:{bpm:tempo,step:60/tempo,confidence}},loudness:{integratedLufs:lufs,truePeakDb:peak,intro:{lufs,vocal,activity:.75},outro:{lufs,vocal,activity:.75}},candidates:{intro:edge==='intro'?candidates:[],outro:edge==='outro'?candidates:[]},silences:[]};
}
function assertLinearLoudness(curves,plan,message='linear loudness target'){
  const relative=plan.loudness.incomingRelativeAmplitude||1;let previousShare=0,maxErrorDb=0;
  for(let index=0;index<curves.fadeOut.length;index++){
    const progress=index/(curves.fadeOut.length-1),out=curves.fadeOut[index],incoming=curves.fadeIn[index],total=out+incoming,share=total?incoming/total:1,target=relative**progress,actual=Math.hypot(out,incoming*relative),errorDb=Math.abs(20*Math.log10(Math.max(1e-9,actual)/target));
    maxErrorDb=Math.max(maxErrorDb,errorDb);assert.ok(share+1e-6>=previousShare,'incoming share should remain progressive through the overlap');previousShare=share;
  }
  assert.ok(maxErrorDb<.001,`${message} deviated by ${maxErrorDb.toFixed(4)} dB`);
}
const engine=new AutomixEngine({matchWindowSeconds:20,maxPlaybackRateShift:.1});
const currentProfile=profile('outro',120,-10,-.7,.04,.92),nextProfile=profile('intro',116,-16,-2,.06,.9);
const plan=engine.plan({currentMap:map(.5,.2,180),nextMap:map(60/116,.1,180),currentProfile,nextProfile,currentDuration:180});
assert.ok(plan.confidence>.6);
assert.equal(plan.kind,'beatmatch');
assert.ok(plan.playbackRate!==1&&plan.playbackRate>=.9&&plan.playbackRate<=1.1);
assert.equal(plan.loudness.desiredMatchDb,6);
assert.equal(plan.loudness.matchDb,1,'true-peak ceiling must limit loudness boost');
assert.ok(plan.loudness.incomingMatchGain>1.1&&plan.loudness.incomingMatchGain<1.13);
assert.ok(plan.transitionHeadroom<=.9,'true-peak prediction must keep overlap headroom at or below the safety ceiling');
const curves=engine.createGainCurves(plan,401),outPeak=10**(currentProfile.loudness.truePeakDb/20),inPeak=10**(nextProfile.loudness.truePeakDb/20);
let renderedPeak=0;
for(let index=0;index<curves.fadeOut.length;index++){
  renderedPeak=Math.max(renderedPeak,outPeak*curves.fadeOut[index]+inPeak*curves.fadeIn[index]);
}
assertLinearLoudness(curves,plan,'outgoing-to-incoming LUFS trajectory');
assert.ok(renderedPeak<1.45,'predicted coincident peak must remain within the safety limiter range');
assert.equal(curves.fadeOut[0],1);assert.equal(curves.fadeIn[0],0);assert.equal(curves.fadeOut.at(-1),0);assert.equal(curves.fadeIn.at(-1),1);

for(const incomingMatchGain of [.5,.75,1,1.122,1.5,2]){
  const probe=engine.createLinearCurves(1001,.88,incomingMatchGain,.1);
  for(let index=0;index<probe.fadeOut.length;index++){
    const total=probe.fadeOut[index]+probe.fadeIn[index],relativeAmplitude=1/incomingMatchGain,perceivedPower=Math.sqrt(probe.fadeOut[index]**2+(probe.fadeIn[index]*relativeAmplitude)**2);
    assert.ok(total<=1+1e-6,`combined gain exceeded unity at match gain ${incomingMatchGain}`);
    assert.ok(perceivedPower<=1.001,`perceived overlap energy exceeded unity at match gain ${incomingMatchGain}`);
  }
}

const riskyCurrent=profile('outro',120,-12,-2,.95,.22),riskyNext=profile('intro',119,-12,-2,.95,.2),safePlan=engine.plan({currentMap:map(.5,.2,180),nextMap:map(.504,.1,180),currentProfile:riskyCurrent,nextProfile:riskyNext,currentDuration:180});
assert.equal(safePlan.kind,'crossfade');assert.equal(safePlan.playbackRate,1);assert.ok(safePlan.vocalOverlapRisk>.9);assert.match(safePlan.reason,/low-confidence/);

const sameTrackPlan=engine.plan({currentMap:map(.5,.2,180),nextMap:map(.504,.1,180),currentProfile:riskyCurrent,nextProfile:riskyNext,currentDuration:180,sameTrack:true}),sameTrackCurves=engine.createGainCurves(sameTrackPlan,401);
assert.equal(sameTrackPlan.kind,safePlan.kind);assert.equal(sameTrackPlan.style,safePlan.style);assert.equal(sameTrackPlan.duration,safePlan.duration);assert.equal(sameTrackPlan.playbackRate,safePlan.playbackRate);
const safeCurves=engine.createGainCurves(safePlan,401);assert.deepEqual([...sameTrackCurves.fadeOut],[...safeCurves.fadeOut]);assert.deepEqual([...sameTrackCurves.fadeIn],[...safeCurves.fadeIn]);

const quietOutgoing=profile('outro',120,-18,-4,.04,.92),loudIncoming=profile('intro',118,-9,-1,.04,.92),loudPlan=engine.plan({currentMap:map(.5,.2,180),nextMap:map(60/118,.1,180),currentProfile:quietOutgoing,nextProfile:loudIncoming,currentDuration:180}),loudCurves=engine.createGainCurves(loudPlan,1001),relativeIncoming=10**((loudIncoming.loudness.intro.lufs-quietOutgoing.loudness.outro.lufs)/20);let maxRelativeLoudness=0;
assert.equal(loudPlan.loudness.matchDb,-9);assert.equal(loudPlan.loudness.incomingTransitionGain,1);assert.equal(loudPlan.loudness.postTransitionReleaseSeconds,0);assert.equal(loudPlan.loudness.targetDeltaDb,9);
for(let index=0;index<loudCurves.fadeOut.length;index++)maxRelativeLoudness=Math.max(maxRelativeLoudness,Math.sqrt(loudCurves.fadeOut[index]**2+(loudCurves.fadeIn[index]*relativeIncoming)**2));
assertLinearLoudness(loudCurves,loudPlan,'9 dB upward LUFS trajectory');assert.ok(Math.abs(maxRelativeLoudness-relativeIncoming)<.001,'the handoff must finish at the incoming song loudness');
assert.equal(loudCurves.fadeIn.at(-1),1,'the incoming song must reach its native level at handoff without a delayed gain release');
const veryQuietOutgoing=profile('outro',120,-27,-8,.04,.92),veryLoudIncoming=profile('intro',118,-9,-1,.04,.92),extremePlan=engine.plan({currentMap:map(.5,.2,180),nextMap:map(60/118,.1,180),currentProfile:veryQuietOutgoing,nextProfile:veryLoudIncoming,currentDuration:180}),extremeCurves=engine.createGainCurves(extremePlan,1001),extremeRatio=10**((veryLoudIncoming.loudness.intro.lufs-veryQuietOutgoing.loudness.outro.lufs)/20);let extremeRelativeLoudness=0;
assert.equal(extremePlan.loudness.matchDb,-18);assert.equal(extremePlan.loudness.incomingTransitionGain,1);assert.equal(extremePlan.loudness.targetDeltaDb,18);
for(let index=0;index<extremeCurves.fadeOut.length;index++)extremeRelativeLoudness=Math.max(extremeRelativeLoudness,Math.sqrt(extremeCurves.fadeOut[index]**2+(extremeCurves.fadeIn[index]*extremeRatio)**2));
assertLinearLoudness(extremeCurves,extremePlan,'18 dB upward LUFS trajectory');assert.ok(Math.abs(extremeRelativeLoudness-extremeRatio)<.001,'an 18 dB mismatch must arrive at the next song without a handoff jump');

let seed=0x3a71c9,random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/0x100000000;};
for(let scenario=0;scenario<400;scenario++){
  const window=5+random()*55,duration=65+random()*535,outStep=.34+random()*.5,inStep=.34+random()*.5,randomMap=(step,offset)=>({gridStep:step,confidence:.2+random()*.8,beats:Array.from({length:Math.floor((duration-offset)/step)},(_,index)=>({time:offset+index*step,strength:index%4?.45+random()*.25:.9+random()*.2,combo:index%4?'':'downbeat'}))}),stressEngine=new AutomixEngine({matchWindowSeconds:window,minSmartDurationSeconds:Math.min(8,Math.max(4,window*.45)),maxSmartDurationSeconds:window,maxPlaybackRateShift:.4}),stressPlan=stressEngine.plan({currentMap:randomMap(outStep,random()*outStep),nextMap:randomMap(inStep,random()*inStep),currentDuration:duration}),stressCurves=stressEngine.createGainCurves(stressPlan,129);let lastShare=0;
  for(const key of['duration','outgoingDuration','incomingDuration','outgoingDelay','incomingDelay','playbackRate','startAt'])assert.ok(Number.isFinite(stressPlan[key]),`${key} must stay finite in randomized scenario ${scenario}`);
  assert.ok(stressPlan.outgoingDuration<=stressPlan.duration+1e-8&&stressPlan.incomingDuration<=stressPlan.duration+1e-8);
  for(let index=0;index<stressCurves.fadeOut.length;index++){const out=stressCurves.fadeOut[index],incoming=stressCurves.fadeIn[index],total=out+incoming,share=total?incoming/total:1;assert.ok(Number.isFinite(out)&&Number.isFinite(incoming));assert.ok(out>=-1e-7&&incoming>=-1e-7);assert.ok(total<=1.42+1e-6);assert.ok(share+1e-5>=lastShare,'randomized incoming share must never reverse');lastShare=share;}
  assertLinearLoudness(stressCurves,stressPlan,`randomized LUFS trajectory ${scenario}`);
}
console.log('AutoMix offline transition render metrics passed');
