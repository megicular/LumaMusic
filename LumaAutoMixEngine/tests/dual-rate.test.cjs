'use strict';
const assert=require('node:assert/strict');
const {AutomixEngine,rateAt,renderCurves}=require('../src/index.cjs');
const map=step=>({gridStep:step,confidence:1,beats:Array.from({length:360},(_,i)=>({time:.2+i*step,strength:i%4?.54:1,combo:i%4?'':'downbeat'}))});
for(const [outStep,inStep] of [[.5,.54],[.54,.5],[.5,.56]]){
  const plan=new AutomixEngine({maxPlaybackRateShift:.1}).plan({currentMap:map(outStep),nextMap:map(inStep),currentDuration:180});
  assert.equal(plan.kind,'beatmatch');
  assert.ok((plan.outgoingPlaybackRate-1)*(plan.playbackRate-1)<0,'both decks must share the tempo adjustment');
  assert.ok(Math.abs(plan.currentTempo*plan.outgoingPlaybackRate-plan.nextTempo*plan.playbackRate)<1e-9,'matched tempos must be equal');
  const delay=plan.incomingDelay,window=plan.incomingDuration,enter=plan.rateEnvelope.enter;
  for(const deck of ['incoming','outgoing']){
    const target=deck==='outgoing'?plan.outgoingPlaybackRate:plan.playbackRate;
    assert.equal(rateAt(plan,delay,deck),1);
    assert.ok(Math.abs(rateAt(plan,delay+window*enter*.25,deck)-(1+(target-1)*.25))<1e-9,'entry ramp must be linear');
    assert.ok(Math.abs(rateAt(plan,delay+window*(plan.rateEnvelope.settle+(1-plan.rateEnvelope.settle)*.25),deck)-(1+(target-1)*.75))<1e-9,'return ramp must be linear');
    assert.equal(rateAt(plan,plan.duration,deck),1);
  }
  const area=(1+plan.rateEnvelope.settle-plan.rateEnvelope.enter)/2;
  const outConsumed=plan.duration+(plan.outgoingPlaybackRate-1)*window*area;
  assert.ok(Math.abs(plan.startAt+outConsumed-180)<1e-7,'the outgoing deck must reach its musical end without being cut short');
  assert.ok(Math.abs(window*(1+(plan.playbackRate-1)*area)-plan.incomingSourceDuration)<1e-7,'incoming cue must include the ramps');
  const curves=renderCurves(plan,101);
  assert.equal(curves.outgoingPlaybackRate.length,101);
  assert.equal(curves.outgoingPlaybackRate[0],1);
  assert.equal(curves.outgoingPlaybackRate.at(-1),1);
}
console.log('Dual-deck linear rate tests passed');
