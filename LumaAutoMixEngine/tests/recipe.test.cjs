'use strict';
const assert=require('node:assert/strict');
const {createTransitionRecipe,renderCurves,rateCurve}=require('../src/core/recipe.cjs');
const {DEFAULT_CONFIG}=require('../src/config/schema.js');

function map(step,offset,duration){return{gridStep:step,confidence:.92,beats:Array.from({length:Math.floor((duration-offset)/step)},(_,index)=>({time:offset+index*step,strength:index%4?.6:1,combo:index%4?'':'downbeat'}))};}
function profile(edge,bpm,lufs){const candidates=Array.from({length:46},(_,index)=>({time:edge==='outro'?156+index*.5:index*.5,strength:index%4?.6:1,accent:index%4===0,vocal:.04,loudness:lufs,activity:.7}));return{duration:180,confidence:.92,tempo:{intro:{bpm,step:60/bpm,confidence:.9},outro:{bpm,step:60/bpm,confidence:.9}},loudness:{integratedLufs:lufs,truePeakDb:-1.5,intro:{lufs,vocal:.04,activity:.7},outro:{lufs,vocal:.04,activity:.7}},candidates:{intro:edge==='intro'?candidates:[],outro:edge==='outro'?candidates:[]},silences:[]};}

const outgoing={id:'a',filePath:'a.flac',duration:180,sampleRate:44100,bitsPerSample:16},incoming={id:'b',filePath:'b.flac',duration:180,sampleRate:96000,bitsPerSample:24};
const recipe=createTransitionRecipe({outgoingTrack:outgoing,incomingTrack:incoming,outgoingAnalysis:{map:map(.5,.2,180),profile:profile('outro',120,-11)},incomingAnalysis:{map:map(60/116,.1,180),profile:profile('intro',116,-14)},config:{...DEFAULT_CONFIG},configRevision:7});
assert.equal(recipe.engineVersion,'1.5.0');
assert.equal(recipe.algorithmVersion,'3.8.0');
assert.equal(recipe.executorContractVersion,2);
assert.equal(recipe.configSchemaVersion,3);
assert.equal(recipe.configRevision,7);
assert.ok(recipe.confidenceBreakdown&&Number.isFinite(recipe.confidenceBreakdown.tempo),'recipes must expose confidence contributors');
assert.ok(recipe.decision&&Number.isFinite(recipe.decision.requestedRate),'recipes must expose the transition decision trace');
assert.equal(recipe.formatTransition.mismatch,true);
assert.equal(recipe.formatTransition.sampleRate,true);
assert.equal(recipe.formatTransition.bitDepth,true);
assert.equal(Object.hasOwn(recipe,'transitionLoudness'),false);
assert.equal(Object.hasOwn(recipe.plan,'transitionLoudness'),false);
assert.ok(recipe.transitionHeadroom<=.82);
assert.equal(recipe.curves.points,256);
assert.equal(recipe.curves.fadeOut[0],1);
assert.equal(recipe.curves.fadeIn[0],0);
assert.equal(recipe.curves.fadeOut.at(-1),0);
assert.equal(recipe.curves.fadeIn.at(-1),1);
assert.equal(recipe.curves.playbackRate[0],1);
assert.equal(recipe.curves.playbackRate.at(-1),1);
assert.deepEqual(recipe.pitchPreservation,{enabled:true,required:recipe.kind==='beatmatch',mode:'time-stretch'});
const rerender=renderCurves(recipe.plan,33);
assert.equal(rerender.points,33);
const delayedRate=rateCurve({kind:'beatmatch',duration:10,incomingDelay:2,incomingDuration:8,playbackRate:1.1,rateEnvelope:{enter:.14,settle:.72,correction:0}},101);
assert.equal(delayedRate[10],1,'rate must remain neutral before the incoming deck starts');
assert.ok(delayedRate[30]>1.01,'rate envelope must engage after the incoming deck starts');
assert.equal(delayedRate.at(-1),1,'rate must settle at unity at handoff');
console.log('AutoMix transition recipe tests passed');
