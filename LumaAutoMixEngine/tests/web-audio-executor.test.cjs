'use strict';
const assert=require('node:assert/strict');const {WebAudioTransitionExecutor}=require('../src/web/web-audio-executor.js');
class Param{constructor(value=1){this.value=value;}cancelScheduledValues(){}cancelAndHoldAtTime(){}setValueAtTime(value){this.value=value;}linearRampToValueAtTime(value){this.value=value;}setValueCurveAtTime(values){this.value=values.at(-1);}}
function media(duration=180){return{duration,currentTime:0,playbackRate:1,defaultPlaybackRate:1,preservesPitch:false,webkitPreservesPitch:false,mozPreservesPitch:false,muted:false,paused:true,playCount:0,pauseCount:0,async play(){this.paused=false;this.playCount++;},pause(){this.paused=true;this.pauseCount++;}};}
const context={currentTime:10,destination:{},createGain(){return{gain:new Param(1),connect(){},disconnect(){}};}},limiter={threshold:new Param(0),ratio:new Param(1),knee:new Param(0),attack:new Param(.002),release:new Param(.12)},graphs=new Map(),events=[];function graph(item){if(!graphs.has(item))graphs.set(item,{gain:{gain:new Param(1)}});return graphs.get(item);}

(async()=>{
  const clock={currentTime:0},outgoing=media(),incoming=media();
  const recipe={kind:'beatmatch',duration:10,incomingDuration:8,incomingDelay:2,introOffset:0,playbackRate:1.1,outgoingPlaybackRate:.9,maxPlaybackRateShift:.15,rateEnvelope:{enter:.25,settle:.75,correction:.014},pitchPreservation:{required:true},curves:{fadeOut:[1,0],fadeIn:[0,1]}};
  const executor=new WebAudioTransitionExecutor({getAudioContext:()=>clock,ensureAudioGraph:async item=>graph(item),primeMilliseconds:0});
  await executor.prepare({outgoing,incoming,recipe});await executor.start();executor.stopClock();clearTimeout(executor.timer);clearTimeout(executor.incomingTimer);
  clock.currentTime=1;executor.tick();assert.equal(outgoing.playbackRate,1);assert.equal(incoming.playbackRate,1);
  await executor.startIncoming();clock.currentTime=2.5;executor.tick();
  assert.ok(Math.abs(outgoing.playbackRate-.975)<1e-9);assert.ok(Math.abs(incoming.playbackRate-1.025)<1e-9);
  clock.currentTime=6;executor.tick();assert.equal(outgoing.playbackRate,.9);assert.equal(incoming.playbackRate,1.1);
  assert.equal(outgoing.preservesPitch,true);assert.equal(incoming.preservesPitch,true);
  clock.currentTime=8.5;executor.tick();assert.ok(Math.abs(outgoing.playbackRate-.925)<1e-9);assert.ok(Math.abs(incoming.playbackRate-1.075)<1e-9);
  clock.currentTime=10;executor.tick();assert.equal(outgoing.playbackRate,1);assert.equal(incoming.playbackRate,1);
  await executor.prepare({outgoing,incoming,recipe});await executor.start();executor.stopClock();clock.currentTime=16;executor.tick();executor.cancel('manual');assert.equal(outgoing.playbackRate,1);assert.equal(incoming.playbackRate,1);
  console.log('Web Audio dual-deck ramps, pitch and reset tests passed');
  const unsupported=media();delete unsupported.preservesPitch;delete unsupported.webkitPreservesPitch;delete unsupported.mozPreservesPitch;
  await assert.rejects(executor.prepare({outgoing:unsupported,incoming,recipe}),/pitch/i,'beat matching must reject a deck without pitch preservation');
})().catch(error=>{console.error(error);process.exitCode=1;});
(async()=>{const outgoing=media(),incoming=media(),recipe={kind:'beatmatch',duration:10,incomingDuration:8,incomingDelay:0,introOffset:2,playbackRate:1.1,maxPlaybackRateShift:.15,rateEnvelope:{enter:.14,settle:.72,correction:0},pitchPreservation:{enabled:true,required:true,mode:'time-stretch'},limiter:{thresholdDb:-.9,ratio:4,kneeDb:1,attackSeconds:.008,releaseSeconds:.16},curves:{fadeOut:[1,.7,0],fadeIn:[0,.5,1]}},executor=new WebAudioTransitionExecutor({getAudioContext:()=>context,getMasterLimiter:()=>limiter,ensureAudioGraph:async item=>graph(item),primeMilliseconds:0,onEvent:event=>events.push(event)});await executor.prepare({outgoing,incoming,recipe});assert.equal(outgoing.playbackRate,1);assert.equal(incoming.playbackRate,1);assert.equal(incoming.currentTime,2);assert.equal(incoming.preservesPitch,true);assert.equal(incoming.webkitPreservesPitch,true);assert.equal(incoming.mozPreservesPitch,true);await executor.start();incoming.currentTime=5;context.currentTime=12;executor.tick(context.currentTime);assert.ok(incoming.playbackRate>=1&&incoming.playbackRate<=1.15);assert.equal(executor.status.pitchPreserved,true);assert.equal(incoming.preservesPitch,true);executor.cancel('manual-skip');assert.equal(outgoing.playbackRate,1);assert.equal(incoming.playbackRate,1);assert.equal(incoming.preservesPitch,true);assert.equal(executor.status.active,false);assert.ok(events.some(event=>event.type==='prepared'));assert.ok(events.some(event=>event.type==='transition-start'));assert.ok(events.some(event=>event.type==='cancelled'));console.log('Web Audio transition executor tests passed');})().catch(error=>{console.error(error);process.exitCode=1;});

(async()=>{
  const localContext={currentTime:0,destination:{},createGain(){return{gain:new Param(1),connect(){},disconnect(){}};}},localLimiter={threshold:new Param(0),ratio:new Param(1),knee:new Param(0),attack:new Param(.002),release:new Param(.12)},localGraphs=new Map();
  const localGraph=item=>{if(!localGraphs.has(item))localGraphs.set(item,{gain:{gain:new Param(1)}});return localGraphs.get(item);};
  const outgoing=media(),incoming=media(),recipe={kind:'beatmatch',duration:10,incomingDuration:8,incomingDelay:0,introOffset:0,playbackRate:1.1,maxPlaybackRateShift:.15,rateEnvelope:{enter:.14,settle:.72,correction:0},limiter:{thresholdDb:-.9,ratio:4,kneeDb:1,attackSeconds:.008,releaseSeconds:.16},curves:{fadeOut:[1,0],fadeIn:[0,1]}};
  const executor=new WebAudioTransitionExecutor({getAudioContext:()=>localContext,getMasterLimiter:()=>localLimiter,ensureAudioGraph:async item=>localGraph(item),primeMilliseconds:0});
  await executor.prepare({outgoing,incoming,recipe});await executor.start();executor.stopClock();clearTimeout(executor.timer);
  for(let step=1;step<=325&&executor.active;step++){const delta=.02;localContext.currentTime=step*delta;incoming.currentTime+=(Number(incoming.playbackRate)||1)*delta;executor.tick(localContext.currentTime);}
  assert.ok(localContext.currentTime>=6.5&&localContext.currentTime<10,'the asymmetric transition must still be active before handoff');
  assert.ok(incoming.playbackRate>1.05,`rate must remain matched until the handoff timeline settles, got ${incoming.playbackRate}`);
  executor.cancel('test-end');
  console.log('Web Audio asymmetric rate timeline regression passed');
})().catch(error=>{console.error(error);process.exitCode=1;});

(async()=>{
  const localContext={currentTime:0,destination:{},createGain(){return{gain:new Param(1),connect(){},disconnect(){}};}},localLimiter={threshold:new Param(0),ratio:new Param(1),knee:new Param(0),attack:new Param(.002),release:new Param(.12)},localGraphs=new Map();
  const localGraph=item=>{if(!localGraphs.has(item))localGraphs.set(item,{gain:{gain:new Param(1)}});return localGraphs.get(item);};
  const outgoing=media(),incoming=media(),recipe={kind:'beatmatch',duration:10,incomingDuration:10,incomingDelay:0,introOffset:0,playbackRate:1.35,maxPlaybackRateShift:.4,rateEnvelope:{enter:.14,settle:.72,correction:0},limiter:{thresholdDb:-.9,ratio:4,kneeDb:1,attackSeconds:.008,releaseSeconds:.16},curves:{fadeOut:[1,0],fadeIn:[0,1]}};
  const executor=new WebAudioTransitionExecutor({getAudioContext:()=>localContext,getMasterLimiter:()=>localLimiter,ensureAudioGraph:async item=>localGraph(item),primeMilliseconds:0});
  await executor.prepare({outgoing,incoming,recipe});await executor.start();executor.stopClock();clearTimeout(executor.timer);
  for(let step=1;step<=200&&executor.active;step++){const delta=.02;localContext.currentTime=step*delta;incoming.currentTime+=(Number(incoming.playbackRate)||1)*delta;executor.tick(localContext.currentTime);}
  assert.ok(incoming.playbackRate>1.3&&incoming.playbackRate<=1.4,`40% rate authority must reach the requested transition rate, got ${incoming.playbackRate}`);
  executor.cancel('test-end');
  console.log('Web Audio 40 percent rate limit regression passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
