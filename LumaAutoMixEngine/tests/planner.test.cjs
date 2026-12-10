'use strict';

const assert=require('assert');
const {AutomixEngine,VERSION,helpers}=require('../src/core/planner.js');

function beatMap(step,offset,duration,downbeats=true){
  const count=Math.floor((duration-offset)/step);
  return {gridStep:step,beats:Array.from({length:count},(_,index)=>({
    time:offset+index*step,strength:index%4?.54:1,combo:downbeats&&index%4===0?'downbeat':'',
  }))};
}

const engine=new AutomixEngine({matchWindowSeconds:20,fallbackDurationSeconds:8,maxPlaybackRateShift:.1});
const fallback=engine.plan({currentDuration:180});
assert.strictEqual(fallback.kind,'crossfade');
assert.deepStrictEqual(fallback.outgoingMatchWindow,[160,180]);
assert.deepStrictEqual(fallback.incomingMatchWindow,[0,20]);

const locked=engine.plan({
  currentMap:beatMap(.5,.2,180),nextMap:beatMap(.54,.35,180),currentDuration:180,
});
assert.strictEqual(locked.kind,'beatmatch');
assert.strictEqual(locked.style,'beat-swap');
assert.ok(locked.cueOut>=160&&locked.cueOut<=180);
assert.ok(locked.cueIn>=0&&locked.cueIn<=20);
assert.ok(locked.playbackRate>=.9&&locked.playbackRate<=1.1);
assert.strictEqual(locked.rateEnvelope.enter,.14);
assert.strictEqual(locked.rateEnvelope.settle,.72);
assert.equal(locked.maxPlaybackRateShift,.1);

const conservativeTempoPlan=new AutomixEngine({maxPlaybackRateShift:.05}).plan({currentMap:beatMap(.5,.2,180),nextMap:beatMap(.56,.35,180),currentDuration:180});
const aggressiveTempoEngine=new AutomixEngine({maxPlaybackRateShift:.15}),aggressiveTempoPlan=aggressiveTempoEngine.plan({currentMap:beatMap(.5,.2,180),nextMap:beatMap(.56,.35,180),currentDuration:180});
assert.equal(conservativeTempoPlan.kind,'phrase-blend','a tempo gap outside the selected rate limit must not force beat matching');
assert.equal(aggressiveTempoPlan.kind,'beatmatch','raising the rate limit must permit a more aggressive beat match');
assert.ok(aggressiveTempoPlan.playbackRate>1.05&&aggressiveTempoPlan.playbackRate<=1.1);
assert.match(aggressiveTempoEngine.describe(aggressiveTempoPlan),/^智能过渡 · 可信度 \d+% · 退出/);
assert.match(engine.describe(fallback),/^淡入淡出 · 可信度 0%/);

const wideGap=engine.plan({
  currentMap:beatMap(.5,.2,180),nextMap:beatMap(.72,.35,180),currentDuration:180,
});
assert.strictEqual(wideGap.kind,'phrase-blend');
assert.strictEqual(wideGap.mode,'智能乐句');
assert.notStrictEqual(wideGap.kind,'crossfade');

const curves=engine.createGainCurves(locked,101);
assert.strictEqual(curves.fadeOut.length,101);
assert.strictEqual(curves.fadeIn.length,101);
assert.ok(curves.fadeIn[20]<curves.fadeIn[50]);
assert.ok(curves.fadeIn[80]>curves.fadeIn[50]);
const protectedCurves=engine.createGainCurves({...locked,transitionHeadroom:.72},101);
assert.ok(Math.abs(protectedCurves.fadeOut[0]-1)<1e-6);
assert.ok(Math.abs(protectedCurves.fadeIn[100]-1)<1e-6);
let closestHalf={distance:1,index:0},previousShare=0;
for(let index=0;index<protectedCurves.fadeIn.length;index++){const total=protectedCurves.fadeOut[index]+protectedCurves.fadeIn[index],share=total?protectedCurves.fadeIn[index]/total:1;if(Math.abs(share-.5)<closestHalf.distance)closestHalf={distance:Math.abs(share-.5),index};assert.ok(share+1e-6>=previousShare,'incoming share must advance monotonically');previousShare=share;}
const halfIndex=closestHalf.index,halfTotal=protectedCurves.fadeOut[halfIndex]+protectedCurves.fadeIn[halfIndex];
assert.ok(Math.abs(Math.hypot(protectedCurves.fadeOut[halfIndex],protectedCurves.fadeIn[halfIndex])-1)<.001,'format protection must not create a loudness dip in the overlap curve');
assert.ok(Math.abs(halfTotal-Math.SQRT2)<.015,'the 50/50 handoff must retain equal-power loudness while peak protection remains dynamic');

const asymmetric={duration:15,outgoingDuration:10,incomingDuration:15,outgoingDelay:5,incomingDelay:0,transitionHeadroom:.84,loudness:{incomingMatchGain:1},vocalOverlapRisk:0};
const asymmetricCurves=engine.createGainCurves(asymmetric,151);
assert.equal(asymmetricCurves.fadeOut[0],1);assert.equal(asymmetricCurves.fadeIn[0],0);assert.equal(asymmetricCurves.fadeOut.at(-1),0);assert.equal(asymmetricCurves.fadeIn.at(-1),1);
assert.ok(asymmetricCurves.fadeIn[30]>0&&asymmetricCurves.fadeOut[30]>asymmetricCurves.fadeIn[30],'a 15-second incoming phrase may enter before the 10-second outgoing fade');
assert.ok(asymmetricCurves.fadeIn[1]<asymmetricCurves.fadeIn[2],'incoming gain must use a soft transient-safe attack');
const longExit={duration:29,outgoingDuration:29,incomingDuration:15,outgoingDelay:0,incomingDelay:14,transitionHeadroom:.82,loudness:{incomingMatchGain:1,incomingRelativeAmplitude:1,incomingTransitionGain:1},vocalOverlapRisk:0},longExitCurves=engine.createGainCurves(longExit,291);
assert.ok(longExitCurves.fadeOut[130]>.995&&longExitCurves.fadeIn[130]===0,'a 29-second exit must stay at normal loudness while the 15-second incoming phrase has not started');
for(let index=0;index<longExitCurves.fadeOut.length;index++)assert.ok(longExitCurves.fadeOut[index]+longExitCurves.fadeIn[index]<=1.000001,'automatic loudness trajectory must retain the unity gain safety ceiling');
const legacyTunedPlan=new AutomixEngine({transitionLoudness:1.2}).plan({currentDuration:180});assert.equal(Object.hasOwn(legacyTunedPlan,'transitionLoudness'),false,'the removed loudness override must not leak into transition plans');
const independentPair=helpers.chooseBeatPair([{time:170,accent:true,strength:1,vocalAfter:0,activityTrend:-.2,vocalTrend:-.1,boundaryStrength:.5}],[{time:15,accent:true,strength:1,vocalAfter:0,activityTrend:.2,vocalTrend:0,boundaryStrength:.5}],180,.5,.5,20,8);
assert.equal(independentPair.outgoingDuration,10);assert.equal(independentPair.incomingDuration,15);assert.equal(independentPair.duration,15);
const trimmed=helpers.smartTrimPair({incoming:{time:15}},.5,.5,'phrase-blend',engine.options,29,15);
assert.equal(trimmed.smartTrim.enabled,true);assert.equal(trimmed.outgoingDuration,19);assert.equal(trimmed.incomingSourceDuration,15);assert.equal(trimmed.introOffset,0);assert.equal(trimmed.smartTrim.skippedIncomingLeadIn,0);assert.equal(trimmed.smartTrim.preservedOutgoingBeforeMix,10);assert.equal(trimmed.smartTrim.allowanceSeconds,4);
const trimmedIntro=helpers.smartTrimPair({incoming:{time:29}},.5,.5,'phrase-blend',engine.options,10,29);assert.equal(trimmedIntro.outgoingDuration,10);assert.equal(trimmedIntro.incomingSourceDuration,14);assert.equal(trimmedIntro.introOffset,15);assert.equal(trimmedIntro.smartTrim.skippedIncomingLeadIn,15);
const safeUntrimmed=helpers.smartTrimPair({incoming:{time:15}},.5,.5,'crossfade',engine.options,29,15);assert.equal(safeUntrimmed.smartTrim.enabled,false);assert.equal(safeUntrimmed.introOffset,0);

const narrowEngine=new AutomixEngine({matchWindowSeconds:5,minSmartDurationSeconds:4,maxSmartDurationSeconds:5});
const narrowPlan=narrowEngine.plan({currentMap:beatMap(.5,.2,180),nextMap:beatMap(.52,.35,180),currentDuration:180});
assert.deepStrictEqual(narrowPlan.outgoingMatchWindow,[175,180]);
assert.deepStrictEqual(narrowPlan.incomingMatchWindow,[0,5]);
const wideEngine=new AutomixEngine({matchWindowSeconds:60,maxSmartDurationSeconds:60,maxPlaybackRateShift:.4});
const wideWindowPlan=wideEngine.plan({currentMap:beatMap(.5,.2,180),nextMap:beatMap(.52,.35,180),currentDuration:180});
assert.deepStrictEqual(wideWindowPlan.outgoingMatchWindow,[120,180]);
assert.deepStrictEqual(wideWindowPlan.incomingMatchWindow,[0,60]);
assert.equal(wideEngine.options.maxSmartDurationSeconds,60);
assert.equal(wideEngine.options.maxPlaybackRateShift,.4);
assert.ok(Number.isFinite(wideWindowPlan.outgoingDuration)&&Number.isFinite(wideWindowPlan.incomingDuration));
assert.equal(wideWindowPlan.duration,Math.max(wideWindowPlan.outgoingDuration,wideWindowPlan.incomingDuration));

console.log(`Luma AutoMix ${VERSION}: all tests passed`);
