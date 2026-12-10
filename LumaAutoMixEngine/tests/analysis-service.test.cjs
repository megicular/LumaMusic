'use strict';
const assert=require('node:assert/strict');
const fs=require('fs');
const os=require('os');
const path=require('path');
const {EventEmitter}=require('events');
const {createAutomixAnalysisService}=require('../src/analysis/analysis-service.cjs');

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'luma-automix-service-')),input=path.join(temp,'track.wav');fs.writeFileSync(input,Buffer.from('fixture'));
let killed=false,spawnedArgs=[];
function spawnProcess(_command,args){spawnedArgs=args;const child=new EventEmitter();child.stdout=new EventEmitter();child.stderr=new EventEmitter();child.kill=()=>{killed=true;setImmediate(()=>child.emit('close',1));return true;};return child;}
let cacheLimit=130;const cacheDirectory=path.join(temp,'cache');
const service=createAutomixAnalysisService({ffmpegPath:()=>'',isAllowed:()=>true,isDsdFile:()=>false,cacheDir:()=>cacheDirectory,maxCacheBytes:()=>cacheLimit,spawnProcess});
(async()=>{
  const pending=service.analyze(input,180,'cancel-me');
  for(let attempt=0;attempt<20&&!service.status().activeJobs;attempt++)await new Promise(resolve=>setTimeout(resolve,5));
  assert.equal(service.status().activeJobs,1);
  assert.equal(spawnedArgs[spawnedArgs.indexOf('-t')+1],'62.000','transition decoding must cover the 60-second search window plus analysis guard');
  const cancelled=service.cancel('cancel-me');assert.equal(cancelled.cancelled,1);assert.equal(killed,true);
  const result=await pending;assert.equal(result.ok,false);assert.equal(result.cancelled,true);assert.equal(service.status().activeJobs,0);
  fs.mkdirSync(cacheDirectory,{recursive:true});const oldest=path.join(cacheDirectory,'oldest.json'),middle=path.join(cacheDirectory,'middle.json'),newest=path.join(cacheDirectory,'newest.json');for(const file of[oldest,middle,newest])fs.writeFileSync(file,'x'.repeat(80));fs.utimesSync(oldest,new Date(1000),new Date(1000));fs.utimesSync(middle,new Date(2000),new Date(2000));fs.utimesSync(newest,new Date(3000),new Date(3000));const pruned=await service.pruneCache();assert.equal(pruned.deletedFiles,2);assert.equal(fs.existsSync(oldest),false);assert.equal(fs.existsSync(middle),false);assert.equal(fs.existsSync(newest),true);assert.ok(pruned.sizeBytes<=cacheLimit);const info=await service.cacheInfo();assert.equal(info.directory,path.resolve(cacheDirectory));assert.equal(info.maxBytes,cacheLimit);assert.equal(info.fileCount,1);
  fs.rmSync(temp,{recursive:true,force:true});console.log('AutoMix cancellable analysis service tests passed');
})().catch(error=>{try{fs.rmSync(temp,{recursive:true,force:true});}catch{}console.error(error);process.exitCode=1;});
