'use strict';
const assert=require('node:assert/strict');
const {createTransitionRecipe,rateAt,rateCurve,validateTransitionRecipe,assertTransitionRecipe,executorCapabilities,describeExecutorContract}=require('../src/index.cjs');
const {createEngineService}=require('../src/node/engine-service.cjs');

const plan={kind:'beatmatch',duration:29,incomingDelay:14,incomingDuration:15,playbackRate:1.12,maxPlaybackRateShift:.2,rateEnvelope:{enter:.14,settle:.72,correction:.014},curves:{playbackRate:[]}};
const times=[0,14,14+15*.07,14+15*.14,14+15*.72,29];
const expected=[1,1,1.06,1.12,1.12,1];
for(let index=0;index<times.length;index++)assert.ok(Math.abs(rateAt(plan,times[index])-expected[index])<1e-6,`unexpected rate at ${times[index]}`);
const curve=rateCurve(plan,times.length);
for(let index=0;index<curve.length;index++)assert.ok(Math.abs(curve[index]-rateAt(plan,index/(curve.length-1)*plan.duration))<1e-12,'rateCurve must use the executor contract timeline');

const recipe=createTransitionRecipe({outgoingTrack:{id:'a',duration:180},incomingTrack:{id:'b',duration:180}});
assert.equal(validateTransitionRecipe(recipe).ok,true);
assert.equal(recipe.executorContractVersion,2);
assert.match(validateTransitionRecipe({...recipe,executorContractVersion:99}).errors.join(';'),/executorContractVersion/);
assert.equal(rateAt(recipe,0),1);
assert.equal(rateAt(recipe,recipe.duration),1);
assert.throws(()=>assertTransitionRecipe({...recipe,pitchPreservation:{enabled:false,required:true,mode:'time-stretch'}}),/Invalid transition recipe/);
assert.throws(()=>assertTransitionRecipe({...recipe,curves:{...recipe.curves,fadeIn:recipe.curves.fadeIn.slice(0,8)}}),/same point count/);
assert.throws(()=>assertTransitionRecipe({...recipe,limiter:{...recipe.limiter,ratio:99}}),/limiter.ratio/);
assert.equal(validateTransitionRecipe({...recipe,rateEnvelope:{...recipe.rateEnvelope,settle:1}}).ok,false,'a ramp must leave time to return to unity');

const capabilities=executorCapabilities();
assert.equal(capabilities.webAudioExecutor,true);
assert.equal(capabilities.nativePcmExecutor,false);
assert.equal(capabilities.hostNativeExecutor,true);
assert.equal(capabilities.transitionRecipeVersion,1);
assert.equal(capabilities.transitionExecutorContractVersion,2);
const contract=describeExecutorContract();
assert.equal(contract.rateTimeline,'wall-clock');
assert.equal(contract.executors.nativePcm.hostManaged,true);
assert.equal(contract.executors.webAudio.pitchPreservation,'media-element');
const service=createEngineService({clientId:'executor-contract-test'});
const hello=service.hello();
assert.equal(hello.capabilities.nativePcmExecutor,false);
assert.equal(hello.capabilities.hostNativeExecutor,true);
assert.equal(hello.executorContract.contractVersion,2);
console.log('Executor contract tests passed');
