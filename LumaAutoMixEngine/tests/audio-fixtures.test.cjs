'use strict';
const assert=require('node:assert/strict');
const fs=require('fs');
const os=require('os');
const path=require('path');
const ffmpeg=require('ffmpeg-static');
const {createAutomixAnalysisService}=require('../src/analysis/analysis-service.cjs');
const {AutomixEngine}=require('../src/core/planner.js');

function writeBeatWav(file,{sampleRate,bits,bpm,vocalStart=3,vocalEnd=8,duration=12}){
  const bytes=bits/8,samples=Math.floor(sampleRate*duration),dataBytes=samples*bytes,buffer=Buffer.alloc(44+dataBytes);
  buffer.write('RIFF',0);buffer.writeUInt32LE(36+dataBytes,4);buffer.write('WAVEfmt ',8);buffer.writeUInt32LE(16,16);buffer.writeUInt16LE(1,20);buffer.writeUInt16LE(1,22);buffer.writeUInt32LE(sampleRate,24);buffer.writeUInt32LE(sampleRate*bytes,28);buffer.writeUInt16LE(bytes,32);buffer.writeUInt16LE(bits,34);buffer.write('data',36);buffer.writeUInt32LE(dataBytes,40);
  const beatStep=60/bpm;
  for(let index=0;index<samples;index++){
    const time=index/sampleRate,silence=time<.45||time>duration-.55,phase=(time%beatStep),kick=phase<.11?Math.sin(2*Math.PI*(82-30*phase/.11)*time)*Math.exp(-phase*24):0,vocal=time>vocalStart&&time<vocalEnd?Math.sin(2*Math.PI*620*time)*.075:0,sample=silence?0:Math.max(-.92,Math.min(.92,kick*.58+vocal));const offset=44+index*bytes;
    if(bits===16)buffer.writeInt16LE(Math.round(sample*32767),offset);else buffer.writeIntLE(Math.round(sample*8388607),offset,3);
  }
  fs.writeFileSync(file,buffer);
}

(async()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'luma-automix-audio-')),cache=path.join(temp,'cache'),first=path.join(temp,'beat-44100-16.wav'),second=path.join(temp,'beat-48000-24.wav');
  try{
    writeBeatWav(first,{sampleRate:44100,bits:16,bpm:120,duration:80,vocalStart:8,vocalEnd:70});writeBeatWav(second,{sampleRate:48000,bits:24,bpm:116,vocalStart:4,vocalEnd:9});
    const service=createAutomixAnalysisService({ffmpegPath:()=>ffmpeg,isAllowed:file=>file.startsWith(temp),isDsdFile:()=>false,cacheDir:()=>cache});
    const [a,b]=await Promise.all([service.analyze(first,80,'fixture-a'),service.analyze(second,12,'fixture-b')]);
    assert.equal(a.ok,true,a.error);assert.equal(b.ok,true,b.error);assert.ok(a.map.beats.length>8&&b.map.beats.length>8);assert.equal(a.map.edgeOnly,true);assert.equal(a.profile.analysisMode,'transition-edges');assert.equal(a.profile.version,2);assert.ok(Number.isFinite(a.profile.loudness.integratedLufs));assert.ok(Number.isFinite(b.profile.loudness.truePeakDb));assert.ok(a.profile.candidates.intro.length>3&&a.profile.candidates.outro.some(candidate=>candidate.time>70));assert.ok(a.profile.candidates.intro.every(candidate=>Number.isFinite(candidate.activityTrend)&&Number.isFinite(candidate.boundaryStrength)));
    const cached=await service.analyze(first,80,'fixture-cache');assert.equal(cached.cached,true);
    const plan=new AutomixEngine({matchWindowSeconds:5,minSmartDurationSeconds:4,maxSmartDurationSeconds:5}).plan({currentMap:a.map,nextMap:b.map,currentProfile:a.profile,nextProfile:b.profile,currentDuration:80});assert.deepEqual(plan.outgoingMatchWindow,[75,80]);assert.deepEqual(plan.incomingMatchWindow,[0,5]);assert.ok(plan.transitionHeadroom<=.9);assert.ok(plan.loudness&&Number.isFinite(plan.loudness.matchDb));
    console.log('AutoMix encoded audio fixture pipeline tests passed');
  }finally{fs.rmSync(temp,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
