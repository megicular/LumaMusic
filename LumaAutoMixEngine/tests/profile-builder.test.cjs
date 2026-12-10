'use strict';
const assert=require('node:assert/strict');
const {createTransitionProfile}=require('../src/analysis/profile-builder.cjs');

const hopSec=.01,duration=60,frames=duration/hopSec,fullEnergy=[],lowEnergy=[],vocalEnergy=[],framePeaks=[];
for(let index=0;index<frames;index++){
  const time=index*hopSec,silent=time<1||time>58,full=silent?.0004:.08+(Math.sin(time*4)*.008),vocal=time>8&&time<48?.052:.006;
  fullEnergy.push(full);lowEnergy.push(silent?.0002:.032);vocalEnergy.push(vocal);framePeaks.push(full*2.1);
}
const beats=Array.from({length:116},(_,index)=>({time:1+index*.5,strength:index%4? .55:1,combo:index%4?'':'downbeat',confidence:.88}));
const map={duration,gridStep:.5,confidence:.86,beats,pulseBeats:beats,visualBeatCount:beats.length};
const profile=createTransitionProfile({duration,hopSec,fullEnergy,lowEnergy,vocalEnergy,framePeaks,samplePeak:.22},map,{integratedLufs:-13.4,truePeakDb:-1.2,loudnessRange:5.8});

assert.equal(profile.version,2);
assert.equal(profile.loudness.integratedLufs,-13.4);
assert.equal(profile.loudness.truePeakDb,-1.2);
assert.ok(profile.silences.some(segment=>segment.start<.2));
assert.ok(profile.silences.some(segment=>segment.end>59));
assert.ok(profile.sections.some(section=>section.type==='intro'));
assert.ok(profile.sections.some(section=>section.type==='outro'));
assert.ok(profile.tempo.intro.bpm>=119&&profile.tempo.intro.bpm<=121);
assert.ok(profile.tempo.outro.confidence>.6);
assert.ok(profile.candidates.intro.length>4&&profile.candidates.outro.length>4);
assert.ok(profile.candidates.intro.every(candidate=>Number.isFinite(candidate.activityTrend)&&Number.isFinite(candidate.vocalTrend)&&Number.isFinite(candidate.boundaryStrength)&&Number.isFinite(candidate.vocalBefore)&&Number.isFinite(candidate.vocalAfter)));
assert.ok(profile.loudness.intro.vocal<profile.loudness.outro.activity+.2);
assert.ok(profile.confidence>.5);

const longDuration=140,longFrames=longDuration/hopSec,longBeats=Array.from({length:278},(_,index)=>({time:1+index*.5,strength:index%4?.55:1,combo:index%4?'':'downbeat',confidence:.88})),longMap={duration:longDuration,gridStep:.5,confidence:.86,beats:longBeats,pulseBeats:longBeats,visualBeatCount:longBeats.length};
const variableHit=new Array(longFrames).fill(.002),variableLow=new Array(longFrames).fill(.01);
for(let frame=0;frame<7000;frame+=50){variableHit[frame]=1;variableLow[frame]=.35;}
for(let frame=7000;frame<longFrames;frame+=60){variableHit[frame]=1;variableLow[frame]=.35;}
const variable=createTransitionProfile({duration:longDuration,hopSec,fullEnergy:new Array(longFrames).fill(.07),lowEnergy:variableLow,vocalEnergy:new Array(longFrames).fill(.008),hitEnergy:variableHit,framePeaks:new Array(longFrames).fill(.18),samplePeak:.18},longMap,{integratedLufs:-14,truePeakDb:-2,loudnessRange:3});
assert.ok(Math.abs(variable.tempo.intro.bpm-120)<2,'intro must use its local tempo');
assert.ok(Math.abs(variable.tempo.outro.bpm-100)<2,'outro must use its local tempo instead of the global grid');
assert.equal(variable.tempo.outro.source,'edge-energy');

const longProfile=createTransitionProfile({duration:longDuration,hopSec,fullEnergy:new Array(longFrames).fill(.07),lowEnergy:new Array(longFrames).fill(.03),vocalEnergy:new Array(longFrames).fill(.008),framePeaks:new Array(longFrames).fill(.16),samplePeak:.16},longMap,{integratedLufs:-14,truePeakDb:-2,loudnessRange:3});
assert.equal(longProfile.edgeSeconds,60,'transition analysis must cover the full configurable 60-second search window');
assert.ok(longProfile.candidates.intro.some(candidate=>candidate.time>45),'intro candidates must extend beyond the former 30-second cap');
assert.ok(longProfile.candidates.outro.some(candidate=>candidate.time<95),'outro candidates must extend beyond the former 30-second cap');
console.log('AutoMix transition profile tests passed');
