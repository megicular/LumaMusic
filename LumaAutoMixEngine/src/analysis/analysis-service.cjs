'use strict';

const fs=require('fs');
const path=require('path');
const crypto=require('crypto');
const {spawn}=require('child_process');
const {buildBeatMapFromLowEnergy}=require('./rhythm/beat-analyzer.cjs');
const {createTransitionProfile}=require('./profile-builder.cjs');
const {ANALYSIS_CACHE_VERSION}=require('../constants.cjs');

const CACHE_VERSION=ANALYSIS_CACHE_VERSION;
const DEFAULT_CACHE_LIMIT_BYTES=512*1024*1024;
function createAutomixAnalysisService({ffmpegPath,isAllowed,isDsdFile,cacheDir,maxCacheBytes=()=>DEFAULT_CACHE_LIMIT_BYTES,spawnProcess=spawn}){
  const jobs=new Map();let anonymousSerial=0,pruneChain=Promise.resolve();
  async function writeJsonAtomic(file,value){
    const temporary=`${file}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    try{await fs.promises.writeFile(temporary,value,'utf8');await fs.promises.rename(temporary,file);}
    finally{await fs.promises.unlink(temporary).catch(()=>{});}
  }
  function cacheLimit(){const value=Number(typeof maxCacheBytes==='function'?maxCacheBytes():maxCacheBytes);return Number.isFinite(value)&&value>=0?Math.floor(value):DEFAULT_CACHE_LIMIT_BYTES;}
  async function inspectCache(){
    const directory=path.resolve(cacheDir()),files=[];let sizeBytes=0;
    try{const entries=await fs.promises.readdir(directory,{withFileTypes:true});for(const entry of entries){if(!entry.isFile()||!entry.name.endsWith('.json'))continue;const file=path.join(directory,entry.name);try{const stat=await fs.promises.stat(file);files.push({file,size:stat.size,mtime:stat.mtimeMs});sizeBytes+=stat.size;}catch{}}}catch(error){if(error?.code!=='ENOENT')throw error;}
    return{directory,maxBytes:cacheLimit(),sizeBytes,fileCount:files.length,files};
  }
  async function cacheInfo(){const info=await inspectCache();return{directory:info.directory,maxBytes:info.maxBytes,sizeBytes:info.sizeBytes,fileCount:info.fileCount};}
  async function pruneCache(protectedFiles=[]){
    const protectedSet=new Set(protectedFiles.map(file=>path.resolve(file))),info=await inspectCache();let sizeBytes=info.sizeBytes,deletedFiles=0,deletedBytes=0;
    info.files.sort((a,b)=>a.mtime-b.mtime);
    for(const item of info.files){if(sizeBytes<=info.maxBytes)break;if(protectedSet.has(path.resolve(item.file)))continue;try{await fs.promises.unlink(item.file);sizeBytes-=item.size;deletedBytes+=item.size;deletedFiles++;}catch{}}
    return{directory:info.directory,maxBytes:info.maxBytes,sizeBytes,fileCount:Math.max(0,info.fileCount-deletedFiles),deletedFiles,deletedBytes};
  }
  function schedulePrune(protectedFiles=[]){pruneChain=pruneChain.catch(()=>{}).then(()=>pruneCache(protectedFiles));return pruneChain;}
  function makeBiquad(type,freq,q,sampleRate){
    freq=Math.max(8,Math.min(freq,sampleRate*.45));const w0=2*Math.PI*freq/sampleRate,cos=Math.cos(w0),sin=Math.sin(w0),alpha=sin/(2*(q||.707));let b0,b1,b2;
    if(type==='highpass'){b0=(1+cos)*.5;b1=-(1+cos);b2=(1+cos)*.5;}else{b0=(1-cos)*.5;b1=1-cos;b2=(1-cos)*.5;}
    const a0=1+alpha,inv=1/a0;return {b0:b0*inv,b1:b1*inv,b2:b2*inv,a1:-2*cos*inv,a2:(1-alpha)*inv,x1:0,x2:0,y1:0,y2:0};
  }
  function runBiquad(state,input){const output=state.b0*input+state.b1*state.x1+state.b2*state.x2-state.a1*state.y1-state.a2*state.y2;state.x2=state.x1;state.x1=input;state.y2=state.y1;state.y1=output;return output;}
  function parseLoudness(log,samplePeak,fullEnergy){
    const integrated=[...log.matchAll(/I:\s*(-?[\d.]+)\s*LUFS/g)].at(-1),range=[...log.matchAll(/LRA:\s*([\d.]+)\s*LU/g)].at(-1),peak=[...log.matchAll(/Peak:\s*(-?[\d.]+)\s*dBFS/g)].at(-1);
    const rms=Math.sqrt(fullEnergy.reduce((sum,value)=>sum+value*value,0)/Math.max(1,fullEnergy.length));
    return {integratedLufs:integrated?Number(integrated[1]):20*Math.log10(Math.max(1e-9,rms))-.7,loudnessRange:range?Number(range[1]):0,truePeakDb:peak?Number(peak[1]):20*Math.log10(Math.max(1e-9,samplePeak))};
  }
  function decodeAudioProfile(input,durationSec,record,start=0,length=durationSec){
    return new Promise((resolve,reject)=>{
      const sampleRate=durationSec>900?4000:8000,hopSec=.01,hopSize=Math.round(sampleRate*hopSec),limit=Math.min(7200,Math.max(0,Number(length)||0));
      const args=['-hide_banner','-nostats','-loglevel','info'];if(start>0)args.push('-ss',start.toFixed(3));args.push('-i',input);if(limit>0)args.push('-t',limit.toFixed(3));
      args.push('-filter:a','ebur128=peak=true:framelog=quiet','-map','0:a:0','-vn','-ac','1','-ar',String(sampleRate),'-f','f32le','pipe:1');
      const child=spawnProcess(ffmpegPath(),args,{windowsHide:true});record.child=child;
      const lowEnergy=[],hitEnergy=[],vocalEnergy=[],fullEnergy=[],framePeaks=[];
      const lowHp=makeBiquad('highpass',32,.72,sampleRate),lowLp=makeBiquad('lowpass',180,.82,sampleRate),vocalHp=makeBiquad('highpass',180,.72,sampleRate),vocalLp=makeBiquad('lowpass',3400,.72,sampleRate);
      let carry=Buffer.alloc(0),lowSq=0,vocalSq=0,fullSq=0,framePeak=0,lowPeak=0,frameCount=0,samples=0,samplePeak=0,log='',settled=false;
      const settle=(error,value)=>{if(settled)return;settled=true;record.child=null;error?reject(error):resolve(value);};
      const pushFrame=()=>{const count=Math.max(1,frameCount);lowEnergy.push(Math.sqrt(lowSq/count));vocalEnergy.push(Math.sqrt(vocalSq/count));fullEnergy.push(Math.sqrt(fullSq/count));hitEnergy.push(lowPeak);framePeaks.push(framePeak);lowSq=vocalSq=fullSq=framePeak=lowPeak=frameCount=0;};
      child.stdout.on('data',chunk=>{
        const data=carry.length?Buffer.concat([carry,chunk]):chunk,bytes=data.length-data.length%4;
        for(let offset=0;offset<bytes;offset+=4){const inputSample=data.readFloatLE(offset),absolute=Math.abs(inputSample),low=runBiquad(lowLp,runBiquad(lowHp,inputSample)),vocal=runBiquad(vocalLp,runBiquad(vocalHp,inputSample));lowSq+=low*low;vocalSq+=vocal*vocal;fullSq+=inputSample*inputSample;framePeak=Math.max(framePeak,absolute);lowPeak=Math.max(lowPeak,Math.abs(low));samplePeak=Math.max(samplePeak,absolute);frameCount++;samples++;if(frameCount>=hopSize)pushFrame();}carry=bytes<data.length?data.subarray(bytes):Buffer.alloc(0);
      });
      child.stderr.on('data',chunk=>{if(log.length<2_000_000)log+=chunk.toString();});
      child.on('error',error=>settle(error));
      child.on('close',code=>{if(record.cancelled)return settle(Object.assign(new Error('AutoMix analysis cancelled'),{name:'AbortError'}));if(code!==0)return settle(new Error(log||`AutoMix FFmpeg ${code}`));if(frameCount)pushFrame();const decoded={lowEnergy,hitEnergy,vocalEnergy,fullEnergy,framePeaks,hopSec,duration:samples/sampleRate,samplePeak,offset:start};decoded.loudness=parseLoudness(log,samplePeak,fullEnergy);settle(null,decoded);});
    });
  }
  function decorateMap(map,duration,source){map.version=4;map.duration=duration||map.duration||0;map.tempo=map.gridStep?60/map.gridStep:0;map.confidence=Math.min(1,Math.max(.18,(map.visualBeatCount||0)/Math.max(16,(map.duration||1)*.8)));map.tempoSource=source;map.component='automix/rhythm/beat-analyzer';return map;}
  function buildFullPayload(decoded,duration){const map=decorateMap(buildBeatMapFromLowEnergy(decoded.lowEnergy,decoded.hitEnergy,decoded.hopSec,decoded.duration||duration),decoded.duration||duration,'luma-offline-full');if(!map?.beats?.length)throw new Error('节拍分析器未检测到稳定节拍');return{map,profile:createTransitionProfile(decoded,map,decoded.loudness)};}
  function shiftEvent(event,offset){return typeof event==='number'?event+offset:{...event,time:Number(event.time)+offset};}
  function shiftMap(map,offset,duration){const shifted={...map,duration};for(const key of['beats','pulseBeats','cameraBeats'])shifted[key]=(map[key]||[]).map(event=>shiftEvent(event,offset));shifted.kicks=(map.kicks||[]).map(time=>Number(time)+offset);return shifted;}
  function edgeIntegratedLufs(first,second){const a=10**((Number(first)||-60)/10),b=10**((Number(second)||-60)/10);return 10*Math.log10(Math.max(1e-9,(a+b)/2));}
  async function buildTransitionPayload(filePath,duration,record){
    if(!duration||duration<=74)return buildFullPayload(await decodeAudioProfile(filePath,duration,record),duration);
    const edge=Math.min(62,duration/2),outroOffset=Math.max(0,duration-edge),introDecoded=await decodeAudioProfile(filePath,duration,record,0,edge),outroDecoded=await decodeAudioProfile(filePath,duration,record,outroOffset,edge);
    const introMap=decorateMap(buildBeatMapFromLowEnergy(introDecoded.lowEnergy,introDecoded.hitEnergy,introDecoded.hopSec,introDecoded.duration),introDecoded.duration,'luma-edge-intro'),outroLocalMap=decorateMap(buildBeatMapFromLowEnergy(outroDecoded.lowEnergy,outroDecoded.hitEnergy,outroDecoded.hopSec,outroDecoded.duration),outroDecoded.duration,'luma-edge-outro'),outroMap=shiftMap(outroLocalMap,outroOffset,duration);
    if(!introMap.beats?.length||!outroMap.beats?.length)throw new Error('首尾过渡区未检测到稳定节拍');
    const merge=key=>[...(introMap[key]||[]),...(outroMap[key]||[])].sort((a,b)=>(typeof a==='number'?a:a.time)-(typeof b==='number'?b:b.time)),steps=[introMap.gridStep,outroLocalMap.gridStep].map(Number).filter(value=>value>0),gridStep=steps.reduce((sum,value)=>sum+value,0)/Math.max(1,steps.length),map=decorateMap({gridStep,beats:merge('beats'),pulseBeats:merge('pulseBeats'),cameraBeats:merge('cameraBeats'),kicks:merge('kicks'),visualBeatCount:(introMap.visualBeatCount||0)+(outroMap.visualBeatCount||0),edgeOnly:true},duration,'luma-transition-edges');
    map.confidence=Math.sqrt(introMap.confidence*outroLocalMap.confidence);
    const introProfile=createTransitionProfile(introDecoded,introMap,introDecoded.loudness),outroProfile=createTransitionProfile(outroDecoded,outroLocalMap,outroDecoded.loudness),shiftCandidate=candidate=>({...candidate,time:candidate.time+outroOffset}),shiftSegment=segment=>({...segment,start:segment.start+outroOffset,end:segment.end+outroOffset}),introEnd=Math.min(edge,introProfile.sections.find(section=>section.type==='intro')?.end||Math.min(8,edge)),outroStart=outroOffset+(outroProfile.sections.find(section=>section.type==='outro')?.start||Math.max(0,edge-8)),integratedLufs=edgeIntegratedLufs(introProfile.loudness.integratedLufs,outroProfile.loudness.integratedLufs);
    const profile={version:2,duration,confidence:Number(Math.sqrt(introProfile.confidence*outroProfile.confidence).toFixed(3)),loudness:{integratedLufs:Number(integratedLufs.toFixed(2)),truePeakDb:Math.max(introProfile.loudness.truePeakDb,outroProfile.loudness.truePeakDb),range:Math.max(introProfile.loudness.range,outroProfile.loudness.range),intro:introProfile.loudness.intro,outro:outroProfile.loudness.outro},tempo:{intro:introProfile.tempo.intro,outro:outroProfile.tempo.outro},silences:[...introProfile.silences.filter(segment=>segment.start<edge),...outroProfile.silences.map(shiftSegment)],sections:[{type:'intro',start:0,end:introEnd},{type:'body',start:introEnd,end:outroStart},{type:'outro',start:outroStart,end:duration}],candidates:{intro:introProfile.candidates.intro,outro:outroProfile.candidates.outro.map(shiftCandidate)},edgeSeconds:edge,analysisMode:'transition-edges'};
    return{map,profile};
  }
  async function analyze(filePath,declaredDuration=0,requestId='',options={}){
    if(!isAllowed(filePath))return {ok:false,error:'文件不在已添加的音乐目录中'};
    const dsd=isDsdFile(filePath);if(dsd&&!options.allowDsd)return {ok:false,unsupported:'dsd-exclusive'};
    const consumer=requestId||`anonymous-${++anonymousSerial}`,stat=await fs.promises.stat(filePath),duration=Math.max(0,Number(declaredDuration)||0),purpose=options.purpose==='visual'?'visual':'transition';
    const key=crypto.createHash('sha1').update(`${filePath}|${stat.size}|${stat.mtimeMs}|${CACHE_VERSION}|${purpose}`).digest('hex');fs.mkdirSync(cacheDir(),{recursive:true});const cacheFile=path.join(cacheDir(),key+'.json');
    try{const cached=JSON.parse(await fs.promises.readFile(cacheFile,'utf8'));if(cached?.profile?.version===2){const now=new Date();await fs.promises.utimes(cacheFile,now,now).catch(()=>{});return {ok:true,...cached,cached:true};}}catch{}
    if(jobs.has(key)){const existing=jobs.get(key);existing.consumers.add(consumer);return existing.promise;}
    const record={key,cacheFile,child:null,cancelled:false,consumers:new Set([consumer]),promise:null};
    record.promise=(async()=>{let payload;if(purpose==='transition'&&!dsd)payload=await buildTransitionPayload(filePath,duration,record);else{payload=buildFullPayload(await decodeAudioProfile(filePath,duration,record),duration);if(dsd)payload.profile.analysisMode='dsd-sequential-full';}await writeJsonAtomic(cacheFile,JSON.stringify(payload));await schedulePrune([cacheFile,...[...jobs.values()].map(job=>job.cacheFile).filter(Boolean)]);return {ok:true,...payload,purpose,cached:false};})().catch(error=>({ok:false,cancelled:error?.name==='AbortError',error:error.message})).finally(()=>jobs.delete(key));
    jobs.set(key,record);return record.promise;
  }
  function cancel(requestId){let cancelled=0;for(const record of jobs.values()){if(!record.consumers.delete(requestId))continue;cancelled++;if(!record.consumers.size){record.cancelled=true;try{record.child?.kill();}catch{}}}return {ok:true,cancelled};}
  function cancelAll(){let cancelled=0;for(const record of jobs.values()){cancelled+=record.consumers.size;record.consumers.clear();record.cancelled=true;try{record.child?.kill();}catch{}}return{ok:true,cancelled};}
  function status(){return {activeJobs:jobs.size,consumers:[...jobs.values()].reduce((sum,job)=>sum+job.consumers.size,0),cacheVersion:CACHE_VERSION};}
  return {analyze,cancel,cancelAll,status,cacheInfo,pruneCache,schedulePrune};
}
module.exports={createAutomixAnalysisService,CACHE_VERSION,DEFAULT_CACHE_LIMIT_BYTES};
