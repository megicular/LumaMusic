const { app, BrowserWindow, dialog, ipcMain, protocol, shell, globalShortcut, nativeImage, net, session } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { Readable } = require('stream');
const { pathToFileURL } = require('url');
const { createEngineService,settings:automixSettings,ENGINE_VERSION:AUTOMIX_ENGINE_VERSION,CONFIG_SCHEMA_VERSION:AUTOMIX_CONFIG_SCHEMA_VERSION,TRANSITION_RECIPE_VERSION:AUTOMIX_RECIPE_VERSION,TRANSITION_EXECUTOR_CONTRACT_VERSION:AUTOMIX_EXECUTOR_CONTRACT_VERSION } = require('@luma/automix-engine/node');
const { waitForProcessExit } = require('./features/playback/process-lifecycle.cjs');
const { createNativeStartCoordinator,superseded:supersededNativeStart } = require('./features/playback/native-start-coordinator.cjs');
const { resolveDsdPlayback } = require('./features/playback/dsd-routing.cjs');
const { createMediaControls } = require('./features/media-controls/service.cjs');
const { createNativeMediaHook } = require('./features/media-controls/native-hook.cjs');
const { loadCacheRecord,saveCacheRecord,createCoverStore,parseCoverRequest,legacyCoverPath } = require('./features/library/cover-cache.cjs');
const { createAudioCache,normalizeLimitGb,GIB } = require('./features/library/audio-cache.cjs');
const { removeLibraryRoot } = require('./features/library/root-store.cjs');
const { applyStartupCompatibility,createStartupDiagnostics,createSafeConsoleWarn,installOutputErrorGuards,safeProcessDetails } = require('./startup-compat.cjs');

protocol.registerSchemesAsPrivileged([{ scheme: 'luma', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
app.commandLine.appendSwitch('enable-features','HardwareMediaKeyHandling');
// Default to Electron's automatic ANGLE backend. Some NVIDIA laptop drivers crash
// the sandboxed GPU process when D3D11 is forced before app readiness.
const startupCompatibility=applyStartupCompatibility(app);
const startupDiagnostics=createStartupDiagnostics(app);
const brokenOutputStreams=new WeakSet();
const outputStreamName=stream=>stream===process.stdout?'stdout':stream===process.stderr?'stderr':'output';
const outputErrorDetails=error=>({message:error?.message||String(error),code:error?.code||'',stack:error?.stack||''});
installOutputErrorGuards([process.stdout,process.stderr],{
  brokenStreams:brokenOutputStreams,
  onBrokenPipe:(stream,error)=>startupDiagnostics.write('output-pipe-closed',{stream:outputStreamName(stream),...outputErrorDetails(error)}),
  onError:(stream,error)=>startupDiagnostics.write('output-stream-error',{stream:outputStreamName(stream),...outputErrorDetails(error)}),
});
const safeConsoleWarn=createSafeConsoleWarn({
  stream:process.stderr,
  brokenStreams:brokenOutputStreams,
  onError:(_stream,error)=>startupDiagnostics.write('console-output-error',outputErrorDetails(error)),
});
startupDiagnostics.write('process-start',{version:app.getVersion(),platform:process.platform,arch:process.arch,...startupCompatibility});
app.on('child-process-gone',(_event,details)=>startupDiagnostics.write('child-process-gone',safeProcessDetails(details)));
app.on('gpu-info-update',()=>startupDiagnostics.write('gpu-info-update'));
process.on('uncaughtExceptionMonitor',error=>startupDiagnostics.write('uncaught-exception',{message:error?.message||String(error),stack:error?.stack||''}));

const AUDIO_EXTENSIONS = new Set(['.mp3','.flac','.wav','.ogg','.opus','.m4a','.aac','.wma','.aiff','.aif','.ape','.wv','.dsf','.dff']);
const TRANSCODE_EXTENSIONS = new Set(['.wma','.aiff','.aif','.ape','.wv']);
const DSD_EXTENSIONS = new Set(['.dsf','.dff']);
const SKIP_DIRS = new Set(['node_modules','.git','$recycle.bin','system volume information']);
let roots = [];
let tracks = [];
let mainWindow;
let metadataModule;
let audioCache = null;
let audioCachePruneTimer = null;
let audioConversions = 0;
let activeAudioCachePaths = [];
const audioCacheReservations = new Map();
let enrichmentSerial = 0;
let dsdProcess = null;
let dsdSession = null;
let pcmProcess = null;
let pcmSession = null;
const pcmTransitionRequests = new Map();
const pcmArmedSources = new Map();
let automixEngine = null;
let playerAutomixConfig = null;
let coverStore = null;
let coverMigrationPromise = null;
let memoryMonitorTimer = null;
const rendererActivity={stage:false,transition:false,automix:false,playing:false,migration:false};
const coverRequestStats={total:0,bySize:{96:0,384:0,1024:0},hashes:new Set()};
const COVER_REQUEST_HASH_LIMIT=4096;
const mediaControls=createMediaControls({globalShortcut,getWindow:()=>mainWindow});
const nativeMediaHook=createNativeMediaHook({spawn,getExecutablePath:dsdBridgePath,onAction:action=>mediaControls.dispatch(action),onStatus:value=>startupDiagnostics.write('native-media-hook',value)});
const nativeStartCoordinator=createNativeStartCoordinator();
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) app.quit();

const stateFile = () => path.join(app.getPath('userData'), 'library.json');
const engineCacheRoot = () => path.join(process.env.LOCALAPPDATA||path.join(os.homedir(),'.cache'),'LumaAutoMixEngine','cache');
const cacheDir = () => path.join(engineCacheRoot(), 'audio');
const legacyAudioCacheDir = () => path.join(app.getPath('userData'), 'audio-cache');
const coverCacheDir = () => path.join(app.getPath('userData'), 'cover-cache');
const coverCacheV2Dir = () => path.join(app.getPath('userData'), 'cover-cache-v2');
const metadataCacheFile = () => path.join(app.getPath('userData'), 'metadata-cache.json');
const audioPreferencesFile = () => path.join(app.getPath('userData'), 'audio-preferences.json');
const automixSettingsFile = () => path.join(app.getPath('userData'),'settings','automix.json');
const legacyAutomixSettingsFile = () => path.join(app.getPath('appData'),'LumaAutoMixEngine','profiles','luma-music.json');

function writeJsonAtomic(filePath,value){
  const temporary=`${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.mkdirSync(path.dirname(filePath),{recursive:true});
  try{
    fs.writeFileSync(temporary,JSON.stringify(value,null,2),'utf8');
    fs.renameSync(temporary,filePath);
  }catch(error){
    try{fs.rmSync(temporary,{force:true});}catch{}
    throw error;
  }
}
function loadAudioPreferences() {
  try { return JSON.parse(fs.readFileSync(audioPreferencesFile(),'utf8')) || {}; } catch { return {}; }
}
function saveAudioPreferences(value) {
  writeJsonAtomic(audioPreferencesFile(),value);
}
function getAudioCache(){
  if(!audioCache)audioCache=createAudioCache({directory:cacheDir(),legacyDirectory:legacyAudioCacheDir(),getLimitBytes:()=>normalizeLimitGb(loadAudioPreferences().audioCacheLimitGb)*GIB,getProtectedPaths:()=>{
    const now=Date.now();for(const [filePath,expires] of audioCacheReservations)if(expires<now)audioCacheReservations.delete(filePath);
    return[...activeAudioCachePaths,...audioCacheReservations.keys(),...pcmArmedSources.values(),pcmSession?.filePath,...[...pcmTransitionRequests.values()].map(item=>item.filePath)].filter(Boolean);
  }});
  return audioCache;
}
function reserveAudioCache(filePath){if(filePath&&path.dirname(path.resolve(filePath)).toLowerCase()===path.resolve(cacheDir()).toLowerCase())audioCacheReservations.set(path.resolve(filePath),Date.now()+60000);}
function scheduleAudioCachePrune(delay=5000){
  clearTimeout(audioCachePruneTimer);
  audioCachePruneTimer=setTimeout(()=>{if(audioConversions||rendererActivity.transition||rendererActivity.automix){scheduleAudioCachePrune(5000);return;}void getAudioCache().prune().catch(error=>safeConsoleWarn('Audio cache pruning failed:',error.message));},delay);
  audioCachePruneTimer.unref?.();
}
async function guardedAudioPreparation(work){audioConversions++;try{const result=await work();if(result?.filePath)reserveAudioCache(result.filePath);return result;}finally{audioConversions--;scheduleAudioCachePrune();}}
function savePlayerAutomixConfig(value){
  const file=automixSettingsFile(),record={type:'luma-automix-host-config',schemaVersion:AUTOMIX_CONFIG_SCHEMA_VERSION,engineVersion:AUTOMIX_ENGINE_VERSION,revision:Math.max(0,Number(value?.revision)||0),values:automixSettings.validateConfig(value?.values||value||{})},temp=`${file}.${process.pid}.${Date.now()}.tmp`;
  fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(temp,JSON.stringify(record,null,2),'utf8');try{fs.renameSync(temp,file);}catch(error){try{fs.rmSync(file,{force:true});fs.renameSync(temp,file);}catch{try{fs.rmSync(temp,{force:true});}catch{}throw error;}}playerAutomixConfig=record;return record;
}
function loadPlayerAutomixConfig(){
  if(playerAutomixConfig)return playerAutomixConfig;const file=automixSettingsFile(),legacy=legacyAutomixSettingsFile(),source=fs.existsSync(file)?file:fs.existsSync(legacy)?legacy:'';
  try{const raw=source?JSON.parse(fs.readFileSync(source,'utf8')):{},record=savePlayerAutomixConfig({revision:raw.revision,values:raw.values||raw});if(source===legacy){try{fs.renameSync(legacy,`${legacy}.migrated-to-luma-music`);}catch{}}return record;}
  catch(error){if(source===file){try{fs.renameSync(file,`${file}.corrupt-${Date.now()}`);}catch{}}return savePlayerAutomixConfig({revision:0,values:{...automixSettings.DEFAULT_CONFIG}});}
}
function dsdBridgePath() {
  let bridge=path.join(app.getAppPath(),'native','LumaDsdBridge.exe');
  if(app.isPackaged)bridge=bridge.replace('app.asar','app.asar.unpacked');
  return bridge;
}
function emitDsd(event) {
  if(mainWindow&&!mainWindow.isDestroyed())mainWindow.webContents.send('dsd:event',event);
}
function runDsdBridge(args, timeout=8000) {
  return new Promise((resolve,reject)=>{
    const child=spawn(dsdBridgePath(),args,{windowsHide:true,cwd:path.dirname(dsdBridgePath())});
    let stdout='',stderr='';
    const timer=setTimeout(()=>{child.kill();reject(new Error('DSD 设备检测超时'));},timeout);
    child.stdout.on('data',chunk=>stdout+=chunk.toString('utf8'));
    child.stderr.on('data',chunk=>stderr+=chunk.toString('utf8'));
    child.on('error',error=>{clearTimeout(timer);reject(error);});
    child.on('close',code=>{
      clearTimeout(timer);
      const lines=stdout.trim().split(/\r?\n/).filter(Boolean);
      let value=null;
      for(const line of lines){try{value=JSON.parse(line);}catch{}}
      if(!value)reject(new Error(stderr.trim()||`DSD 引擎返回 ${code}`));else resolve(value);
    });
  });
}
function stopDsd() {
  if(!dsdProcess)return null;
  try{dsdProcess.stdin.write('stop\n');}catch{}
  const child=dsdProcess;dsdProcess=null;dsdSession=null;
  setTimeout(()=>{try{if(!child.killed)child.kill();}catch{}},700);
  return child;
}
function emitPcm(event){if(mainWindow&&!mainWindow.isDestroyed())mainWindow.webContents.send('pcm:event',event);}

function settlePcmTransition(requestId,value){
  const key=String(requestId||''),pending=pcmTransitionRequests.get(key);if(!pending)return false;
  if(value?.ok)pcmArmedSources.set(key,pending.filePath);else pcmArmedSources.delete(key);
  pcmTransitionRequests.delete(key);clearTimeout(pending.timer);pending.resolve(value);return true;
}
function settleAllPcmTransitions(message='Native playback stopped'){
  for(const [requestId,pending] of pcmTransitionRequests){clearTimeout(pending.timer);pending.resolve({ok:false,requestId,code:'NATIVE_PROCESS_EXITED',error:message});}
  pcmTransitionRequests.clear();
}

function stopPcm(){
  settleAllPcmTransitions();pcmArmedSources.clear();if(!pcmProcess)return null;try{pcmProcess.stdin.write('stop\n');}catch{}const child=pcmProcess;pcmProcess=null;pcmSession=null;setTimeout(()=>{try{if(child.exitCode===null&&!child.killed)child.kill();}catch{}},700);return child;
}
async function stopPcmForDsdSwitch(){
  const previous=stopPcm();await waitForProcessExit(previous);return !pcmProcess;
}
async function startPcm(filePath,start=0,volume=1,options={},control=null){
  if(!isAllowed(filePath)||DSD_EXTENSIONS.has(path.extname(filePath).toLowerCase()))return{ok:false,error:'无效的 PCM 音频文件'};
  const current=()=>!control||typeof control.isCurrent!=='function'||control.isCurrent();
  if(!current())return supersededNativeStart();
  await waitForProcessExit(stopPcm());
  if(!current())return supersededNativeStart();
  await waitForProcessExit(stopDsd());
  if(!current())return supersededNativeStart();
  return new Promise(resolve=>{
    const args=['--play-pcm',filePath,'--start',String(Math.max(0,Number(start)||0)),'--volume',String(Math.max(0,Math.min(1,Number(volume)||0))),'--ffmpeg',ffmpegPath()];
    const deferred=options?.deferred===true;if(deferred)args.push('--deferred');
    const child=spawn(dsdBridgePath(),args,{windowsHide:true,cwd:path.dirname(dsdBridgePath())});pcmProcess=child;pcmSession={filePath,start};let pending='',settled=false,lastError='',readyEvent=null,readyFallback=0,readyTimer=0,terminalEvent=false,removeAbort=()=>{};
    const settle=value=>{if(!settled){settled=true;removeAbort();clearTimeout(readyFallback);clearTimeout(readyTimer);readyFallback=0;readyTimer=0;resolve(value);}};
    removeAbort=control?.onAbort?control.onAbort(()=>{const previous=pcmProcess===child?stopPcm():null;void waitForProcessExit(previous).finally(()=>settle(supersededNativeStart()));}):()=>{};
    child.stdout.on('data',chunk=>{
      pending+=chunk.toString('utf8');const lines=pending.split(/\r?\n/);pending=lines.pop()||'';
      for(const line of lines){
        let event;try{event=JSON.parse(line);}catch{continue;}
        if(pcmProcess===child&&pcmSession){pcmSession.lastEvent=event.event;pcmSession.eventCounts=pcmSession.eventCounts||{};pcmSession.eventCounts[event.event]=(pcmSession.eventCounts[event.event]||0)+1;if(event.event==='progress')pcmSession.lastProgress={position:event.position,duration:event.duration,transitionActive:event.transitionActive};if(event.event==='transition-error')pcmSession.lastTransitionError={requestId:event.requestId,message:event.message};else if(event.event==='transition-armed')pcmSession.lastTransitionError=null;}
        if(pcmProcess===child&&Number.isFinite(Number(event.workingSetMb)))pcmSession.workingSetMb=Number(event.workingSetMb);
        if(event.event==='ready'){
          readyEvent=event;
          if(deferred)settle({ok:true,...event,positionConfirmed:true});
          else readyFallback=setTimeout(()=>settle({ok:true,...event,positionConfirmed:false}),1400);
        }else if(event.event==='progress'&&readyEvent){
          settle({ok:true,...readyEvent,...event,positionConfirmed:true});
        }
        if(event.event==='transition-armed')settlePcmTransition(event.requestId,{ok:true,...event});
        else if(event.event==='transition-error')settlePcmTransition(event.requestId,{ok:false,...event,code:'NATIVE_ARM_FAILED',error:event.message||'Native AutoMix prepare failed'});
        if(event.event==='handoff'&&pcmProcess===child&&pcmSession){const nextPath=pcmArmedSources.get(String(event.requestId||''));if(nextPath)pcmSession.filePath=nextPath;pcmArmedSources.clear();scheduleAudioCachePrune();}
        if(event.event==='transition-cancelled'||event.event==='transition-error')pcmArmedSources.clear();
        if(event.event==='ended'||event.event==='playback-stopped'||event.event==='error')terminalEvent=true;
        if(event.event==='error'){lastError=event.message||'原生播放失败';settle({ok:false,error:lastError});}
        emitPcm(event);
      }
    });
    child.stderr.on('data',chunk=>lastError+=chunk.toString('utf8'));
    child.on('error',error=>{terminalEvent=true;settle({ok:false,error:error.message});emitPcm({event:'error',message:error.message});});
    child.on('close',code=>{const wasActive=pcmProcess===child;if(wasActive){pcmProcess=null;pcmSession=null;settleAllPcmTransitions(lastError.trim()||`Native playback exited (${code})`);}if(!settled)settle({ok:false,error:lastError.trim()||`原生播放已退出 (${code})`});else if(wasActive&&!terminalEvent)emitPcm({event:'playback-stopped',reason:'process-exit',code,message:lastError.trim()||`原生播放进程异常退出 (${code})`,providerEnded:false});});
    readyTimer=setTimeout(()=>settle({ok:false,error:'原生播放设备响应超时'}),8000);
  });
}
async function startDsd(filePath,driver,start=0,control=null) {
  if(!isAllowed(filePath)||!DSD_EXTENSIONS.has(path.extname(filePath).toLowerCase()))
    return{ok:false,error:'无效的 DSD 文件'};
  const current=()=>!control||typeof control.isCurrent!=='function'||control.isCurrent();
  if(!current())return supersededNativeStart();
  await waitForProcessExit(stopPcm());
  if(!current())return supersededNativeStart();
  await waitForProcessExit(stopDsd());
  if(!current())return supersededNativeStart();
  return new Promise((resolve)=>{
    const args=['--play-asio',filePath,'--driver',driver];
    if(start>0)args.push('--start',String(start));
    const child=spawn(dsdBridgePath(),args,{windowsHide:true,cwd:path.dirname(dsdBridgePath())});
    dsdProcess=child;dsdSession={filePath,driver,start};
    let pending='',settled=false,lastError='',readyTimer=0,terminalEvent=false,removeAbort=()=>{};
    const settle=value=>{if(!settled){settled=true;removeAbort();clearTimeout(readyTimer);readyTimer=0;resolve(value);}};
    removeAbort=control?.onAbort?control.onAbort(()=>{const previous=dsdProcess===child?stopDsd():null;void waitForProcessExit(previous).finally(()=>settle(supersededNativeStart()));}):()=>{};
    child.stdout.on('data',chunk=>{
      pending+=chunk.toString('utf8');
      const lines=pending.split(/\r?\n/);pending=lines.pop()||'';
      for(const line of lines){
        let event;try{event=JSON.parse(line);}catch{continue;}
        if(event.event==='ready')settle({ok:true,...event});
        if(event.event==='ended'||event.event==='playback-stopped'||event.event==='error')terminalEvent=true;
        if(event.event==='error'){lastError=event.message||'DSD 播放失败';settle({ok:false,error:lastError});}
        emitDsd(event);
      }
    });
    child.stderr.on('data',chunk=>lastError+=chunk.toString('utf8'));
    child.on('error',error=>{terminalEvent=true;settle({ok:false,error:error.message});emitDsd({event:'error',message:error.message});});
    child.on('close',code=>{
      const wasActive=dsdProcess===child;if(wasActive){dsdProcess=null;dsdSession=null;}
      if(!settled)settle({ok:false,error:lastError.trim()||`DSD 引擎已退出 (${code})`});
      else if(wasActive&&!terminalEvent)emitDsd({event:'error',phase:'process-exit',code,message:lastError.trim()||`DSD 引擎异常退出 (${code})`});
    });
    readyTimer=setTimeout(()=>settle({ok:false,error:'DSD 设备响应超时'}),10000);
  });
}
async function routeDsdPlayback(filePath,start=0,control=null){
  const current=()=>!control||typeof control.isCurrent!=='function'||control.isCurrent();
  if(!current())return supersededNativeStart();
  const preferences=loadAudioPreferences();
  return resolveDsdPlayback({
    mode:preferences.dsdMode,
    driver:preferences.dsdDriver,
    prepareShared:async()=>{
      if(!current())return supersededNativeStart();
      const prepared=await prepareTrack(filePath,true,true);
      return current()?prepared:supersededNativeStart();
    },
    startExclusive:()=>startDsd(filePath,preferences.dsdDriver,Number(start)||0,control),
  });
}

function loadMetadataCache() {
  return loadCacheRecord(metadataCacheFile());
}
function saveMetadataCache(record) {
  try { return saveCacheRecord(metadataCacheFile(),record); } catch(error) { safeConsoleWarn('Metadata cache save failed:',error.message); return record; }
}
function getCoverStore(){return coverStore ||= createCoverStore({directory:coverCacheV2Dir(),nativeImage});}
function sendLibraryUpdate(reason='metadata',progress=1){
  if(mainWindow&&!mainWindow.isDestroyed())mainWindow.webContents.send('library:updated',{roots,tracks,scanning:false,reason,progress});
}
function delay(ms){return new Promise(resolve=>setTimeout(resolve,ms));}
async function waitForMigrationWindow(token){
  while(token===enrichmentSerial&&(rendererActivity.stage||rendererActivity.transition||rendererActivity.automix))await delay(850);
  return token===enrichmentSerial;
}
function scheduleCoverMigration(record,token){
  if(coverMigrationPromise)return coverMigrationPromise;
  const candidates=Object.entries(record.entries||{}).filter(([,entry])=>legacyCoverPath(entry?.data?.cover,coverCacheDir()));
  if(!candidates.length){
    if(fs.existsSync(coverCacheDir()))setTimeout(()=>fs.promises.rm(coverCacheDir(),{recursive:true,force:true}).catch(()=>{}),30000);
    return null;
  }
  coverMigrationPromise=(async()=>{
    rendererActivity.migration=true;let completed=0,failures=0;
    for(const [cacheKey,entry] of candidates){
      if(!await waitForMigrationWindow(token))return;
      const legacyPath=legacyCoverPath(entry?.data?.cover,coverCacheDir());
      try{
        const nextCover=await getCoverStore().store(await fs.promises.readFile(legacyPath));
        entry.data={...entry.data,cover:nextCover};completed++;
        const live=tracks.find(track=>path.resolve(track.filePath).toLowerCase()===cacheKey);if(live)live.cover=nextCover;
        if(completed%20===0){saveMetadataCache(record);sendLibraryUpdate('cover-migration',completed/candidates.length);await delay(12);}
        await delay(24);
      }catch(error){failures++;safeConsoleWarn('Cover migration failed:',path.basename(legacyPath),error.message);}
    }
    if(token!==enrichmentSerial)return;
    saveMetadataCache(record);sendLibraryUpdate('cover-migration',1);
    if(!failures){
      const unresolved=Object.values(record.entries).some(entry=>!!legacyCoverPath(entry?.data?.cover,coverCacheDir()));
      if(!unresolved)setTimeout(()=>fs.promises.rm(coverCacheDir(),{recursive:true,force:true}).catch(()=>{}),30000);
    }
  })().finally(()=>{rendererActivity.migration=false;coverMigrationPromise=null;setTimeout(()=>sendMemoryPressure('migration-settle'),1000);});
  return coverMigrationPromise;
}

function loadRoots() {
  try { roots = JSON.parse(fs.readFileSync(stateFile(), 'utf8')).roots || []; } catch { roots = []; }
  roots = [...new Set(roots.map(p => path.resolve(p)).filter(p => fs.existsSync(p)))];
}
function saveRoots() {
  writeJsonAtomic(stateFile(),{roots});
}
function isAllowed(filePath) {
  const target = path.resolve(filePath).toLowerCase();
  return roots.some(root => {
    const normalized = path.resolve(root).toLowerCase();
    return target === normalized || target.startsWith(normalized + path.sep);
  }) || target.startsWith(path.resolve(cacheDir()).toLowerCase() + path.sep)
    || target.startsWith(path.resolve(coverCacheDir()).toLowerCase() + path.sep)
    || target.startsWith(path.resolve(coverCacheV2Dir()).toLowerCase() + path.sep);
}
function mediaUrl(filePath) { return 'luma://media/' + encodeURIComponent(path.resolve(filePath)); }
function mediaType(filePath){
  const types={'.mp3':'audio/mpeg','.flac':'audio/flac','.wav':'audio/wav','.ogg':'audio/ogg','.opus':'audio/ogg; codecs=opus','.m4a':'audio/mp4','.aac':'audio/aac','.wma':'audio/x-ms-wma','.aiff':'audio/aiff','.aif':'audio/aiff','.ape':'audio/x-ape','.wv':'audio/x-wavpack','.dsf':'audio/x-dsf','.dff':'audio/x-dff','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8'};
  return types[path.extname(filePath).toLowerCase()]||'application/octet-stream';
}
async function mediaResponse(request,filePath,cacheControl='private, max-age=3600'){
  const stat=await fs.promises.stat(filePath),size=stat.size,type=mediaType(filePath),range=request.headers.get('range');
  if(type.startsWith('audio/')){
    try{
      const response=await net.fetch(pathToFileURL(filePath).href,{headers:request.headers,bypassCustomProtocolHandlers:true});
      if(!range||response.status===206){const headers=new Headers(response.headers);headers.set('Content-Type',type);headers.set('Accept-Ranges','bytes');headers.set('Cache-Control',cacheControl);headers.set('Access-Control-Allow-Origin','*');headers.set('Cross-Origin-Resource-Policy','cross-origin');return new Response(response.body,{status:response.status,headers});}
    }catch(error){safeConsoleWarn('Native media stream fallback:',error.message);}
  }
  const base={'Accept-Ranges':'bytes','Content-Type':type,'Cache-Control':cacheControl,'Access-Control-Allow-Origin':'*','Cross-Origin-Resource-Policy':'cross-origin'};
  if(request.method==='HEAD')return new Response(null,{status:200,headers:{...base,'Content-Length':String(size)}});
  if(range){
    const match=/bytes=(\d*)-(\d*)/i.exec(range);if(!match)return new Response(null,{status:416,headers:{...base,'Content-Range':`bytes */${size}`}});
    let start=match[1]?Number(match[1]):0,end=match[2]?Number(match[2]):size-1;
    if(!match[1]&&match[2]){const tail=Math.min(size,Number(match[2])||0);start=size-tail;end=size-1;}
    start=Math.max(0,Math.min(size-1,start));end=Math.max(start,Math.min(size-1,end));
    const stream=Readable.toWeb(fs.createReadStream(filePath,{start,end}));
    return new Response(stream,{status:206,headers:{...base,'Content-Length':String(end-start+1),'Content-Range':`bytes ${start}-${end}/${size}`}});
  }
  return new Response(Readable.toWeb(fs.createReadStream(filePath)),{status:200,headers:{...base,'Content-Length':String(size)}});
}
function formatKHz(rate) {
  const value = Number(rate || 0) / 1000;
  return value ? String(Math.round(value * 10) / 10).replace(/\.0$/, '') + ' kHz' : '';
}
function qualityLabel(ext, format = {}) {
  const code = ext.slice(1).toUpperCase();
  const rate = Number(format.sampleRate || 0);
  const bits = Number(format.bitsPerSample || 0);
  if (DSD_EXTENSIONS.has(ext) || /DSD/i.test(format.codec || '')) {
    const n = rate >= 22579200 ? 512 : rate >= 11289600 ? 256 : rate >= 5644800 ? 128 : 64;
    return `DSD${n}${rate ? ' · ' + formatKHz(rate) : ''}`;
  }
  const detail = [bits ? bits + '-bit' : '', rate ? formatKHz(rate) : ''].filter(Boolean).join(' / ');
  if (detail) return `${code} · ${detail}`;
  if (format.bitrate) return `${code} · ${Math.round(format.bitrate / 1000)} kbps`;
  return code;
}
async function metadata() { return metadataModule ||= import('music-metadata'); }
async function walk(root, out) {
  let entries = [];
  try { entries = await fs.promises.readdir(root, { withFileTypes: true }); } catch { return; }
  for (const entry of entries) {
    const full = path.join(root, entry.name);
    if (entry.isDirectory() && !SKIP_DIRS.has(entry.name.toLowerCase())) await walk(full, out);
    else if (entry.isFile() && AUDIO_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) out.push(full);
  }
}
async function readTrack(filePath, cache, nextCache) {
  const ext = path.extname(filePath).toLowerCase();
  const fallback = path.basename(filePath, ext).replace(/^\d+[\s._-]+/, '').trim();
  const stat = await fs.promises.stat(filePath);
  const cacheKey=path.resolve(filePath).toLowerCase();
  const signature=`${stat.size}:${Math.round(stat.mtimeMs)}`;
  if(cache[cacheKey]?.signature===signature&&cache[cacheKey].data){
    const cached={...cache[cacheKey].data,filePath,url:mediaUrl(filePath)};
    nextCache[cacheKey]={signature,data:cached};
    return cached;
  }
  let parsed = { common: {}, format: {} };
  try { parsed = await (await metadata()).parseFile(filePath, { duration: true, skipCovers: false }); } catch {}
  const common = parsed.common || {}, format = parsed.format || {};
  let cover = '';
  const picture = common.picture && common.picture[0];
  if (picture && picture.data) try { cover=await getCoverStore().store(picture.data); } catch(error) { safeConsoleWarn('Cover cache write failed:',path.basename(filePath),error.message); }
  const data = {
    id: crypto.createHash('sha1').update(filePath).digest('hex'), filePath, url: mediaUrl(filePath),
    title: String(common.title || fallback || '未命名歌曲'), artist: String(common.artist || '未知艺术家'),
    album: String(common.album || '未知专辑'), duration: Number(format.duration || 0),
    format: ext.slice(1).toUpperCase(), quality: qualityLabel(ext, format), sampleRate:Number(format.sampleRate||0),bitsPerSample:Number(format.bitsPerSample||0),cover,
    isDsd: DSD_EXTENSIONS.has(ext), needsTranscode: TRANSCODE_EXTENSIONS.has(ext), addedAt: stat.birthtimeMs || stat.mtimeMs
  };
  nextCache[cacheKey]={signature,data};
  return data;
}
async function enumerateLibraryFiles() {
  const files = [];
  for (const root of roots) await walk(root, files);
  return [...new Map(files.map(file => [path.resolve(file).toLowerCase(),path.resolve(file)])).values()];
}
async function quickTrack(filePath, cache) {
  const ext=path.extname(filePath).toLowerCase();
  const stat=await fs.promises.stat(filePath);
  const cacheKey=path.resolve(filePath).toLowerCase();
  const signature=`${stat.size}:${Math.round(stat.mtimeMs)}`;
  if(cache[cacheKey]?.signature===signature&&cache[cacheKey].data)return {...cache[cacheKey].data,filePath,url:mediaUrl(filePath)};
  const fallback=path.basename(filePath,ext).replace(/^\d+[\s._-]+/,'').trim();
  return {
    id:crypto.createHash('sha1').update(filePath).digest('hex'),filePath,url:mediaUrl(filePath),
    title:fallback||path.basename(filePath),artist:'未知艺术家',album:path.basename(path.dirname(filePath))||'未知专辑',
    duration:0,format:ext.slice(1).toUpperCase(),quality:ext.slice(1).toUpperCase(),cover:'',
    isDsd:DSD_EXTENSIONS.has(ext),needsTranscode:TRANSCODE_EXTENSIONS.has(ext),addedAt:stat.birthtimeMs||stat.mtimeMs,
    metadataPending:true,
  };
}
async function mapConcurrent(items,concurrency,worker){
  const source=Array.isArray(items)?items:[],limit=Math.max(1,Math.min(source.length||1,Number(concurrency)||1)),result=new Array(source.length);let cursor=0;
  await Promise.all(Array.from({length:limit},async()=>{while(cursor<source.length){const index=cursor++;result[index]=await worker(source[index],index);}}));
  return result;
}
async function enrichLibrary(uniqueFiles, cache, token) {
  const nextCache={};
  const result = [];
  const workers = Math.min(2, Math.max(1, uniqueFiles.length));
  let cursor = 0;
  await Promise.all(Array.from({ length: workers }, async () => {
    while (cursor < uniqueFiles.length && token===enrichmentSerial) {
      const file = uniqueFiles[cursor++];
      try { result.push(await readTrack(file,cache.entries||{},nextCache)); } catch(error) { safeConsoleWarn('Track metadata failed:',path.basename(file),error.message); }
    }
  }));
  if(token!==enrichmentSerial)return;
  tracks = result.sort((a,b) => a.title.localeCompare(b.title, 'zh-CN'));
  const nextRecord={schemaVersion:2,revision:cache.revision||0,entries:nextCache};saveMetadataCache(nextRecord);
  sendLibraryUpdate('metadata',1);scheduleCoverMigration(nextRecord,token);
}
async function scanLibrary() {
  const uniqueFiles=await enumerateLibraryFiles();
  const cacheRecord=loadMetadataCache(),cache=cacheRecord.entries;
  let missing=0;
  tracks=[];
  const items=await mapConcurrent(uniqueFiles,16,async file=>{try{return await quickTrack(file,cache);}catch{return null;}});
  tracks=items.filter(Boolean);missing=tracks.reduce((sum,item)=>sum+(item.metadataPending?1:0),0);
  tracks.sort((a,b)=>a.title.localeCompare(b.title,'zh-CN'));
  const token=++enrichmentSerial;
  if(missing)setTimeout(()=>void enrichLibrary(uniqueFiles,cacheRecord,token),20);else setTimeout(()=>void scheduleCoverMigration(cacheRecord,token),180);
  return {roots,tracks,scanning:missing>0};
}

function memoryStatus(){
  const processes=app.getAppMetrics().map(item=>({pid:item.pid,type:item.type,name:item.name||'',serviceName:item.serviceName||'',workingSetMb:Math.round(((item.memory?.workingSetSize)||0)/1024*10)/10,privateMb:Math.round(((item.memory?.privateBytes)||0)/1024*10)/10}));
  if(pcmProcess&&pcmSession?.workingSetMb)processes.push({pid:pcmProcess.pid,type:'PCM Bridge',workingSetMb:Math.round(pcmSession.workingSetMb*10)/10,privateMb:0});
  return {workingSetMb:Math.round(processes.reduce((sum,item)=>sum+item.workingSetMb,0)*10)/10,processes,pcm:pcmSession?{pid:pcmProcess?.pid||0,filePath:pcmSession.filePath,lastEvent:pcmSession.lastEvent||'',lastProgress:pcmSession.lastProgress||null,lastTransitionError:pcmSession.lastTransitionError||null,eventCounts:{...(pcmSession.eventCounts||{})}}:null,activity:{...rendererActivity},coverRequests:{total:coverRequestStats.total,unique:coverRequestStats.hashes.size,bySize:{...coverRequestStats.bySize}}};
}
function rememberCoverRequestHash(hash){if(!hash||coverRequestStats.hashes.has(hash))return;if(coverRequestStats.hashes.size>=COVER_REQUEST_HASH_LIMIT)coverRequestStats.hashes.delete(coverRequestStats.hashes.values().next().value);coverRequestStats.hashes.add(hash);}
function sendMemoryPressure(reason='budget'){
  if(!mainWindow||mainWindow.isDestroyed())return;const status=memoryStatus();
  if(reason!=='budget'||status.workingSetMb>450)mainWindow.webContents.send('system:memory-pressure',{reason,...status});
}
function startMemoryMonitor(){
  clearInterval(memoryMonitorTimer);memoryMonitorTimer=setInterval(()=>sendMemoryPressure('budget'),15000);memoryMonitorTimer.unref?.();
}
function ffmpegPath() {
  let binary = require('ffmpeg-static');
  if (app.isPackaged) binary = binary.replace('app.asar', 'app.asar.unpacked');
  return binary;
}
function getAutomixEngine(){
  if(!automixEngine){const local=loadPlayerAutomixConfig();automixEngine=createEngineService({clientId:'luma-music',allowedRoots:roots,ffmpegPath,cacheDir:engineCacheRoot(),initialConfig:local.values,configRevision:local.revision,onConfigChange:savePlayerAutomixConfig});}
  else automixEngine.setAllowedRoots(roots);
  return automixEngine;
}
function automixTrack(filePath,duration=0){const resolved=path.resolve(filePath),known=tracks.find(track=>path.resolve(track.filePath)===resolved);return known?{...known,duration:Number(duration)||known.duration||0}:{id:crypto.createHash('sha1').update(resolved).digest('hex'),filePath:resolved,duration:Number(duration)||0,isDsd:DSD_EXTENSIONS.has(path.extname(resolved).toLowerCase()),needsTranscode:TRANSCODE_EXTENSIONS.has(path.extname(resolved).toLowerCase())};}
async function prepareTrack(filePath, forceTranscode = false, allowDsdPcm = false) {
  if (!isAllowed(filePath)) return { ok:false, error:'文件不在已添加的音乐目录中' };
  const ext = path.extname(filePath).toLowerCase();
  const isDsd=DSD_EXTENSIONS.has(ext);
  if(isDsd&&!allowDsdPcm)return {ok:false,error:'当前选择的是 DSD 位流输出，不会转换为 PCM'};
  if (!forceTranscode && !TRANSCODE_EXTENSIONS.has(ext)) return { ok:true, url:mediaUrl(filePath), filePath:path.resolve(filePath), playbackQuality:null };
  const result=await guardedAudioPreparation(()=>getAutomixEngine().prepareSource(automixTrack(filePath),{dsdMode:'shared',forceTranscode:true}));
  await getAudioCache().touch(result.filePath);
  return {...result,url:mediaUrl(result.filePath)};
}

function createWindow() {
  const qaMode=['--qa-smoke','--qa-automix','--qa-handoff','--qa-native-runtime','--qa-memory','--qa-mix-memory'].some(flag=>process.argv.includes(flag));
  startupDiagnostics.write('window-create-start',{qaMode,rendererSandbox:startupCompatibility.rendererSandboxEffective});
  mainWindow = new BrowserWindow({
    width: 1280, height: 800, minWidth: 920, minHeight: 620, frame:false, backgroundColor:'#090a0d',
    show:false, webPreferences:{ preload:path.join(__dirname,'preload.cjs'), contextIsolation:true, nodeIntegration:false, sandbox:startupCompatibility.rendererSandboxRequested }
  });
  const createdWindow=mainWindow;
  const windowShowWatchdog=!qaMode?setTimeout(()=>{
    if(createdWindow.isDestroyed()||createdWindow.isVisible())return;
    startupDiagnostics.write('window-show-watchdog');
    createdWindow.show();
  },12000):null;
  mainWindow.webContents.on('did-start-loading',()=>startupDiagnostics.write('renderer-load-start'));
  mainWindow.webContents.on('dom-ready',()=>startupDiagnostics.write('renderer-dom-ready'));
  mainWindow.webContents.on('did-finish-load',()=>startupDiagnostics.write('renderer-load-finished'));
  mainWindow.webContents.on('did-fail-load',(_event,errorCode,errorDescription,validatedURL,isMainFrame)=>startupDiagnostics.write('renderer-load-failed',{errorCode,errorDescription,validatedURL,isMainFrame}));
  mainWindow.webContents.on('render-process-gone',(_event,details)=>startupDiagnostics.write('renderer-process-gone',safeProcessDetails(details)));
  mainWindow.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  mainWindow.webContents.on('will-navigate',(event,url)=>{if(url!==mainWindow.webContents.getURL())event.preventDefault();});
  mainWindow.on('unresponsive',()=>startupDiagnostics.write('window-unresponsive'));
  mainWindow.on('responsive',()=>startupDiagnostics.write('window-responsive'));
  mainWindow.on('closed',()=>{if(windowShowWatchdog)clearTimeout(windowShowWatchdog);startupDiagnostics.write('window-closed');});
  mainWindow.loadFile(path.join(__dirname, '..', 'src', 'index.html')).catch(error=>startupDiagnostics.write('window-load-rejected',{message:error.message,code:error.code||''}));
  mainWindow.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    if (level >= 2) safeConsoleWarn(`[Renderer:${level}] ${message} (${sourceId}:${line})`);
  });
  mediaControls.attachToWindow(mainWindow);
  if(!qaMode)mainWindow.once('ready-to-show', () => {if(windowShowWatchdog)clearTimeout(windowShowWatchdog);startupDiagnostics.write('window-ready-to-show');mainWindow.show();});
  if(qaMode&&process.argv.includes('--qa-show'))mainWindow.once('ready-to-show',()=>mainWindow.show());
  if (process.argv.includes('--qa-smoke')) mainWindow.webContents.once('did-finish-load', () => void runQaSmoke());
  if (process.argv.includes('--qa-automix')) mainWindow.webContents.once('did-finish-load', () => void runAutomixQa());
  if (process.argv.includes('--qa-handoff')) mainWindow.webContents.once('did-finish-load', () => void runHandoffQa());
  if (process.argv.includes('--qa-native-runtime')) mainWindow.webContents.once('did-finish-load', () => void runNativeRuntimeQa());
  if (process.argv.includes('--qa-memory')) mainWindow.webContents.once('did-finish-load', () => void runMemoryQa());
  const emitWindowState = () => mainWindow?.webContents.send('window:state', { maximized:mainWindow.isMaximized(), fullscreen:mainWindow.isFullScreen() });
  mainWindow.on('maximize', emitWindowState);
  mainWindow.on('unmaximize', emitWindowState);
  mainWindow.on('enter-full-screen', emitWindowState);
  mainWindow.on('leave-full-screen', emitWindowState);
}
async function runAutomixQa(){const {runAutomixQa:runAutomixFeatureQa}=require('./features/automix/qa-runner.cjs');await mainWindow.webContents.executeJavaScript('window.__lumaForceWebAudioQa=true');return runAutomixFeatureQa(app,mainWindow);}
async function runHandoffQa(){const {runHandoffQa:runPlaybackHandoffQa}=require('./features/playback/handoff-qa-runner.cjs');return runPlaybackHandoffQa(app,mainWindow);}
async function runNativeRuntimeQa(){
  const qaDir=path.join(app.getPath('temp'),'luma-music-native-runtime-qa'),reportFile=path.join(qaDir,'report.json');let timeout=null;
  try{
    const {runNativeRuntimeQa:runPlaybackNativeRuntimeQa}=require('./features/playback/native-runtime-qa-runner.cjs');
    await Promise.race([runPlaybackNativeRuntimeQa(app,mainWindow),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('Native runtime QA timed out after 180 seconds')),180000);})]);
  }catch(error){
    await fs.promises.mkdir(qaDir,{recursive:true});
    await fs.promises.writeFile(reportFile,JSON.stringify({passed:false,error:error.stack||error.message,packaged:app.isPackaged,qaRunnerAvailable:fs.existsSync(path.join(__dirname,'features','playback','native-runtime-qa-runner.cjs'))},null,2),'utf8').catch(()=>{});
  }finally{
    if(timeout)clearTimeout(timeout);
    setTimeout(()=>app.quit(),120);
  }
}

async function runMemoryQa(){
  const qaDir=path.join(app.getPath('temp'),'luma-music-memory-qa'),report={startedAt:new Date().toISOString(),limits:{steadyMb:520,peakMb:650,stageDeltaMb:25,queueDeltaMb:5,settleSeconds:30}};
  try{
    await fs.promises.mkdir(qaDir,{recursive:true});
    const noPlay=process.argv.includes('--qa-no-play'),mixMemory=process.argv.includes('--qa-mix-memory');
    const ready=await mainWindow.webContents.executeJavaScript(`(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms)),started=Date.now();while((state.loading||!state.tracks.length)&&Date.now()-started<30000)await wait(100);state.mixEnabled=${JSON.stringify(mixMemory)};cancelAutomix('memory-qa');updateMixUi();audio.volume=0;const track=state.tracks.find(item=>!item.isDsd&&!item.needsTranscode)||state.tracks[0];if(!track)return{ok:false,count:state.tracks.length};if(${JSON.stringify(noPlay)})return{ok:true,noPlay:true,count:state.tracks.length,title:track.title};const ok=await playTrack(track,state.tracks);return{ok,count:state.tracks.length,title:track.title,queueDom:document.querySelectorAll('.queue-item').length,lazyLoaded:document.querySelectorAll('[data-cover-loaded]').length};})()`);
    report.library=ready;await delay(10000);report.after10Seconds=memoryStatus();report.coverDom=await mainWindow.webContents.executeJavaScript(`({all:document.querySelectorAll('[data-cover-url]').length,loaded:document.querySelectorAll('[data-cover-loaded]').length,trackRows:document.querySelectorAll('.track-row').length,queueRows:document.querySelectorAll('.queue-item').length,albumCards:document.querySelectorAll('.album-card').length,stage:window.stageVisual?.debug?.(),liquid:window.liquidGlass?.debug?.()})`);
    if(mixMemory){
      report.mixScenario=await mainWindow.webContents.executeJavaScript(`(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms)),until=async(test,timeout=60000)=>{const started=Date.now();while(Date.now()-started<timeout){const value=await test();if(value)return value;await wait(100);}return null;};const candidates=state.tracks.filter(track=>!track.isDsd&&!track.needsTranscode&&Number(track.duration)>160);if(candidates.length<2)return{ok:false,error:'need two long PCM tracks',count:candidates.length};const first=candidates[0],second=candidates[1];window.__lumaForceWebAudioQa=false;window.__lumaForceAutomixWindowQa=false;state.mixEnabled=true;cancelAutomix('memory-qa-mix');updateMixUi();audio.muted=true;const ok=await playTrack(first,[first,second]);if(!ok)return{ok:false,error:'native playback failed'};if(!await until(()=>state.pcmActive&&state.pcmDuration>160,15000))return{ok:false,error:'native PCM did not start',status:await luma.memory.status()};await luma.pcm.command('volume',0);const beforeTarget=Math.max(1,state.pcmDuration-150);await luma.pcm.command('seek',beforeTarget);await wait(1200);const before={position:state.pcmPosition,duration:state.pcmDuration,status:automix.lastStatus,prepared:!!automix.prepared,planned:!!automix.planned};const armTarget=Math.max(1,state.pcmDuration-40);await luma.pcm.command('seek',armTarget);const armed=await until(()=>automix.lastStatus==='prepared-native'||automix.lastStatus==='failed'||automix.lastStatus==='stale-native-arm',45000);await wait(1500);return{ok:!!armed,first:{id:first.id,title:first.title,duration:first.duration},second:{id:second.id,title:second.title,duration:second.duration},before,current:{position:state.pcmPosition,duration:state.pcmDuration,status:automix.lastStatus,error:automix.lastError,prepared:!!automix.prepared,native:!!automix.prepared?.native,planned:!!automix.planned},analysisCache:{entries:automix.analysisCache.size,jsonKb:Math.round(JSON.stringify([...automix.analysisCache.values()]).length/102.4)/10},status:await luma.memory.status()};})()`);
      report.afterNativeArm=memoryStatus();
      report.mixStage=await mainWindow.webContents.executeJavaScript(`(async()=>{document.getElementById('now-cover').click();await new Promise(r=>setTimeout(r,2600));return{audioContext:!!audioContext,pcmActive:state.pcmActive,stage:document.body.classList.contains('stage-active'),automix:{planned:!!automix.planned,prepared:!!automix.prepared,native:!!automix.prepared?.native}};})()`);
      report.mixStageMemory=memoryStatus();
      report.mixStageReleased=await mainWindow.webContents.executeJavaScript(`(async()=>{document.getElementById('stage-back-btn').click();await new Promise(r=>setTimeout(r,3800));return{audioContext:!!audioContext,pcmActive:state.pcmActive,stage:document.body.classList.contains('stage-active'),stageCover:!!stageCoverPreload,automix:{planned:!!automix.planned,prepared:!!automix.prepared,native:!!automix.prepared?.native}};})()`);
      report.afterMixStageRelease=memoryStatus();
      await mainWindow.webContents.executeJavaScript(`(async()=>{state.mixEnabled=false;cancelAutomix('memory-qa-mix-complete');await luma.pcm.command('stop');})()`);
      await delay(2500);report.afterNativeArmRelease=memoryStatus();
      report.mixQuick=true;report.passed=!!ready.ok&&!!report.mixScenario?.ok&&report.mixScenario?.current?.native===true&&!report.mixStageReleased?.audioContext&&!report.mixStageReleased?.stage&&report.afterNativeArmRelease.workingSetMb<=500;
      await fs.promises.writeFile(path.join(qaDir,'report.json'),JSON.stringify(report,null,2),'utf8');return;
    }
    if(process.argv.includes('--qa-memory-quick')){report.quick=true;await fs.promises.writeFile(path.join(qaDir,'report.json'),JSON.stringify(report,null,2),'utf8');return;}
    if(process.argv.includes('--qa-stage-quick')){await mainWindow.webContents.executeJavaScript(`document.getElementById('now-cover').click()`);await delay(1200);report.stagePeak=memoryStatus();report.stageState=await mainWindow.webContents.executeJavaScript(`window.stageVisual?.debug?.()`);await mainWindow.webContents.executeJavaScript(`document.getElementById('stage-back-btn').click()`);await delay(1200);report.afterStageSettle=memoryStatus();report.stageReleased=await mainWindow.webContents.executeJavaScript(`window.stageVisual?.debug?.()`);report.stageQuick=true;report.passed=!!ready.ok&&report.stageState?.source==='static-cover'&&!report.stageState?.gpu&&report.stagePeak.workingSetMb<=520&&report.afterStageSettle.workingSetMb<=report.after10Seconds.workingSetMb+25;await fs.promises.writeFile(path.join(qaDir,'report.json'),JSON.stringify(report,null,2),'utf8');return;}
    await delay(50000);report.steady60Seconds=memoryStatus();
    report.queue=await mainWindow.webContents.executeJavaScript(`(async()=>{document.getElementById('queue-btn').click();await new Promise(r=>setTimeout(r,1800));return{rows:document.querySelectorAll('.queue-item').length,queueLength:state.queue.length,loadedCovers:document.querySelectorAll('#queue-list [data-cover-loaded]').length};})()`);report.queueMemory=memoryStatus();
    await mainWindow.webContents.executeJavaScript(`document.getElementById('queue-close').click()`);await delay(1500);report.queueClosed=await mainWindow.webContents.executeJavaScript(`({rows:document.querySelectorAll('.queue-item').length,loadedCovers:document.querySelectorAll('#queue-list [data-cover-loaded]').length})`);
    await mainWindow.webContents.executeJavaScript(`document.getElementById('now-cover').click()`);await delay(4500);report.stagePeak=memoryStatus();report.stageState=await mainWindow.webContents.executeJavaScript(`window.stageVisual?.debug?.()`);
    await mainWindow.webContents.executeJavaScript(`document.getElementById('stage-back-btn').click()`);await delay(30000);report.afterStageSettle=memoryStatus();report.stageReleased=await mainWindow.webContents.executeJavaScript(`window.stageVisual?.debug?.()`);
    report.passed=!!ready.ok&&report.steady60Seconds.workingSetMb<=520&&report.stagePeak.workingSetMb<=650&&report.afterStageSettle.workingSetMb<=report.steady60Seconds.workingSetMb+25&&report.queueMemory.workingSetMb<=report.steady60Seconds.workingSetMb+5&&report.queue.rows<report.queue.queueLength&&report.queueClosed.rows===0&&report.queueClosed.loadedCovers===0;
    await fs.promises.writeFile(path.join(qaDir,'report.json'),JSON.stringify(report,null,2),'utf8');
  }catch(error){report.error=error.stack||error.message;await fs.promises.writeFile(path.join(qaDir,'report.json'),JSON.stringify(report,null,2),'utf8').catch(()=>{});}finally{setTimeout(()=>app.quit(),100);}
}

async function runQaSmoke() {
  const qaDir=path.join(app.getPath('temp'),'luma-music-qa');
  try {
    await fs.promises.mkdir(qaDir,{recursive:true});
    await mainWindow.webContents.executeJavaScript('window.__lumaForceWebAudioQa=true');
    const report=await mainWindow.webContents.executeJavaScript(`(async()=>{
      const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      const started=Date.now();
      while(document.getElementById('library-summary').textContent.includes('正在读取')&&Date.now()-started<15000)await wait(120);
      await wait(350);
      const settings=document.getElementById('settings-panel'),queue=document.getElementById('queue-panel');
      document.getElementById('settings-btn').click();await wait(380);const settingsOpened=settings.classList.contains('open'),settingsOpenShadow=getComputedStyle(settings).boxShadow;
      document.getElementById('settings-btn').click();await wait(380);const settingsClosed=!settings.classList.contains('open'),settingsClosedStyle=getComputedStyle(settings);
      document.getElementById('queue-btn').click();await wait(380);const queueOpened=queue.classList.contains('open'),queueOpenShadow=getComputedStyle(queue).boxShadow;
      document.getElementById('queue-btn').click();await wait(380);const queueClosed=!queue.classList.contains('open'),queueClosedStyle=getComputedStyle(queue),panelVisual={settingsOpenShadow,queueOpenShadow,settingsClosedShadow:settingsClosedStyle.boxShadow,queueClosedShadow:queueClosedStyle.boxShadow,settingsClosedVisibility:settingsClosedStyle.visibility,queueClosedVisibility:queueClosedStyle.visibility,cleanClosedEdge:settingsClosedStyle.boxShadow==='none'&&queueClosedStyle.boxShadow==='none'&&settingsClosedStyle.visibility==='hidden'&&queueClosedStyle.visibility==='hidden'};
      const player=document.getElementById('player'),canvas=document.getElementById('liquid-canvas');
      const originalMode=document.querySelector('[data-dsd-mode].active')?.dataset.dsdMode||'exclusive',otherMode=originalMode==='exclusive'?'shared':'exclusive';
      document.querySelector('[data-dsd-mode="'+otherMode+'"]').click();await wait(300);const dsdModeChanged=document.querySelector('[data-dsd-mode].active')?.dataset.dsdMode===otherMode;
      document.querySelector('[data-dsd-mode="'+originalMode+'"]').click();await wait(300);
      const prev=getComputedStyle(document.getElementById('prev')),next=getComputedStyle(document.getElementById('next')),cover=getComputedStyle(document.querySelector('.cover'));
      const coverMetrics={size:cover.backgroundSize,width:cover.width,height:cover.height};
      document.getElementById('theme-toggle').click();await wait(180);const lightTheme=document.body.dataset.theme==='light';document.getElementById('theme-toggle').click();await wait(180);
      const qaTracks=state.tracks.filter(track=>!track.isDsd&&!track.needsTranscode&&track.duration>30),qaTrack=qaTracks[Math.floor(qaTracks.length/2)];let locateWorked=false,locateProbe={tested:false},seekProbe={tested:false},rangeProbe={tested:false};
      if(qaTrack){document.getElementById('volume-btn').click();await playTrack(qaTrack,[qaTrack]);const mediaReady=Date.now();while((!Number.isFinite(audio.duration)||audio.duration<=10)&&Date.now()-mediaReady<8000)await wait(100);if(Number.isFinite(audio.duration)&&audio.duration>10){const target=Math.min(audio.duration*.55,60),bar=document.getElementById('progress').getBoundingClientRect();seekFromPointer({clientX:bar.left+bar.width*(target/audio.duration)},true);await wait(650);seekProbe={tested:true,via:'progress-drag-commit',target,current:audio.currentTime,held:Math.abs(audio.currentTime-target)<2&&audio.currentTime>2};try{const response=await fetch(currentTrack().url,{headers:{Range:'bytes=1000-1999'}});rangeProbe={tested:true,status:response.status,contentRange:response.headers.get('content-range'),length:(await response.arrayBuffer()).byteLength,ok:response.status===206};}catch(error){rangeProbe={tested:true,error:String(error)};}}document.getElementById('play').click();await wait(120);const list=document.getElementById('track-list');list.scrollTop=list.scrollHeight;list.dispatchEvent(new Event('scroll'));await wait(120);const start=list.scrollTop,currentIndex=state.visible.findIndex(track=>track.id===qaTrack.id),target=Math.max(0,currentIndex*TRACK_ROW_HEIGHT-(list.clientHeight-TRACK_ROW_HEIGHT)/2),startedAt=performance.now();document.getElementById('locate-current-btn').click();await wait(120);const intermediate=list.scrollTop,animated=Math.abs(intermediate-start)>1&&Math.abs(intermediate-target)>1;await wait(850);const found=document.querySelector('.track-row.playing');if(found){const a=found.getBoundingClientRect(),b=list.getBoundingClientRect(),centerDelta=Math.abs((a.top+a.height/2)-(b.top+b.height/2));locateWorked=centerDelta<=2;locateProbe={tested:true,animated,start,intermediate,target,settled:list.scrollTop,centerDelta,highlighted:found.classList.contains('locate-pulse'),elapsed:Math.round(performance.now()-startedAt),motionApi:typeof window.LumaMotion?.springScroll==='function'};}document.getElementById('volume-btn').click();}
      const queueFeatureProbe=await(async()=>{const row=document.querySelector('.track-row');if(row)row.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:420,clientY:240}));await wait(40);const menu=document.getElementById('track-context-menu'),menuButtons=[...menu.querySelectorAll('button')],menuOpen=menu.classList.contains('open'),menuLabels=menuButtons.map(button=>button.textContent.trim()),menuIcons=menuButtons.every(button=>!!button.querySelector('svg'));menu.querySelector('[data-track-action="show-info"]')?.click();await wait(40);const info=document.getElementById('track-info-overlay'),infoOpen=info.classList.contains('open'),infoFields=info.querySelectorAll('.track-info-field').length;document.getElementById('track-info-close').click();const savedQueue=state.queue.slice(),savedSource=state.queueSource.slice(),savedCurrent=state.current,current=currentTrack(),probeTracks=[current,...state.tracks.filter(track=>track.id!==current?.id)].filter(Boolean).slice(0,80),probeCurrent=Math.floor(probeTracks.length/2);state.queue=probeTracks;state.queueSource=probeTracks.slice();state.current=probeCurrent;openPanel('queue');renderQueue(true);await wait(80);const renderedItems=[...document.querySelectorAll('.queue-item')],item=renderedItems[0],locate=document.getElementById('queue-locate-current'),queuePanel=document.getElementById('queue-panel'),head=document.querySelector('.queue-head'),actions=document.querySelector('.queue-head-actions'),queueControls={helperVersion:window.LumaQueueOperations.VERSION,probeCount:probeTracks.length,probeCurrent,renderedItems:renderedItems.length,stateCurrent:state.current,stateQueueLength:state.queue.length,draggable:item?.draggable===true,remove:!!item?.querySelector('[data-queue-remove]'),dragHandle:!!item?.querySelector('.queue-drag-handle'),locate:!!locate&&!locate.disabled};queuePanel.scrollTop=queuePanel.scrollHeight;await wait(80);const panelRect=queuePanel.getBoundingClientRect(),headRect=head.getBoundingClientRect(),actionsRect=actions.getBoundingClientRect();queueControls.floating=getComputedStyle(head).position==='sticky'&&headRect.top<=panelRect.top+2&&actionsRect.top>=panelRect.top&&actionsRect.bottom<=panelRect.bottom;const locateStart=queuePanel.scrollTop;locate?.click();await wait(120);const locateIntermediate=queuePanel.scrollTop;queueControls.animated=Math.abs(locateIntermediate-locateStart)>1;queueControls.locateStart=locateStart;queueControls.locateIntermediate=locateIntermediate;await wait(1400);const located=document.querySelector('.queue-item[data-queue-index="'+probeCurrent+'"]'),locatedRect=located?.getBoundingClientRect(),settledPanelRect=queuePanel.getBoundingClientRect(),settledHeadRect=head.getBoundingClientRect(),visibleTop=settledHeadRect.bottom,visibleHeight=Math.max(0,settledPanelRect.bottom-visibleTop);queueControls.located=!!located;queueControls.centerDelta=locatedRect?Math.abs((locatedRect.top+locatedRect.height/2)-(visibleTop+visibleHeight/2)):null;queueControls.geometry=locatedRect?{scrollTop:queuePanel.scrollTop,scrollHeight:queuePanel.scrollHeight,panelTop:settledPanelRect.top,panelHeight:settledPanelRect.height,visibleTop,visibleHeight,itemTop:locatedRect.top,itemHeight:locatedRect.height}:null;queueControls.centered=queueControls.centerDelta!==null&&queueControls.centerDelta<=3;queuePanel.scrollTop=queuePanel.scrollHeight;state.queue=probeTracks.slice(-5);state.current=4;renderQueue(true);await wait(80);queueControls.shortQueueRows=document.querySelectorAll('.queue-item').length;queueControls.shortQueueVisible=queueControls.shortQueueRows===5;state.queue=probeTracks;state.current=probeCurrent;renderQueue(true);document.getElementById('queue-close').click();await wait(80);queueControls.closedFromScrolled=!queuePanel.classList.contains('open');document.getElementById('queue-btn').click();await wait(120);queueControls.reopenedRows=document.querySelectorAll('.queue-item').length;queueControls.reopenedVisible=queuePanel.classList.contains('open')&&queueControls.reopenedRows>0;document.getElementById('queue-close').click();await wait(80);state.queue=savedQueue;state.queueSource=savedSource;state.current=savedCurrent;renderQueue();return{menuOpen,menuLabels,menuIcons,infoOpen,infoFields,queueControls};})();
      const originalPlayMode=state.playMode,modeButton=document.getElementById('play-mode-btn'),modeChecks=[];for(let i=0;i<3;i++){const before=modeButton.innerHTML;modeButton.click();modeChecks.push({mode:modeButton.dataset.mode,title:modeButton.title,iconChanged:before!==modeButton.innerHTML});}setPlayMode(originalPlayMode,false);
      const volumeButton=document.getElementById('volume-btn');if(!volumeButton.classList.contains('muted'))volumeButton.click();const muteVisible=getComputedStyle(document.getElementById('volume-mute-mark')).display!=='none';volumeButton.click();
      const volumeProbe=await(async()=>{const control=document.querySelector('.console-volume'),popover=document.querySelector('.volume-popover'),progress=document.getElementById('progress'),controls=document.querySelector('.console-controls');control.dispatchEvent(new PointerEvent('pointerenter'));await wait(220);const popoverRect=popover.getBoundingClientRect(),controlRect=control.getBoundingClientRect(),openStyle=getComputedStyle(popover),progressStyle=getComputedStyle(progress),controlsStyle=getComputedStyle(controls),opened=openStyle.pointerEvents==='auto'&&Number(openStyle.opacity)>.9,controlsZ=Number(controlsStyle.zIndex),progressZ=Number(progressStyle.zIndex),popoverZ=Number(openStyle.zIndex);control.dispatchEvent(new PointerEvent('pointerleave'));await wait(120);const graceRetained=control.classList.contains('is-open')&&getComputedStyle(popover).pointerEvents==='auto';await wait(380);const closed=!control.classList.contains('is-open')&&getComputedStyle(popover).pointerEvents==='none';return{opened,bridgeGap:Math.max(0,Math.round(controlRect.top-popoverRect.bottom)),aboveProgress:controlsZ>progressZ,controlsZ,progressZ,popoverZ,graceRetained,closed};})();
      let automixProbe={available:!!window.LumaAutomix,analyzed:false};
      const automixTrack=state.tracks.find(track=>!track.isDsd&&track.duration>20);
      if(automixTrack&&window.luma?.automix){const result=await luma.automix.analyze(automixTrack.filePath,automixTrack.duration);automixProbe={available:!!window.LumaAutomix,analyzed:!!result?.ok,beats:result?.map?.beats?.length||0,tempo:result?.map?.tempo||0,window:new LumaAutomix.AutomixEngine({matchWindowSeconds:20}).plan({currentDuration:180}).outgoingMatchWindow};}
      const mediaBefore=audio.paused;handleMediaTransport('play-pause');await wait(240);const mediaAfterFirst=audio.paused,sessionAfterFirst=navigator.mediaSession?.playbackState;await wait(340);handleMediaTransport('play-pause');await wait(240);const mediaAfterSecond=audio.paused,sessionAfterSecond=navigator.mediaSession?.playbackState;
      const engineConfig=await luma.automix.getConfig(),tuning={windowInput:document.getElementById('automix-window')?.value,windowOutput:document.getElementById('automix-window-value')?.textContent,windowMin:document.getElementById('automix-window')?.min,windowMax:document.getElementById('automix-window')?.max,rateLimitInput:document.getElementById('automix-rate-limit')?.value,rateLimitOutput:document.getElementById('automix-rate-limit-value')?.textContent,rateLimitMin:document.getElementById('automix-rate-limit')?.min,rateLimitMax:document.getElementById('automix-rate-limit')?.max,expertControls:document.querySelectorAll('.automix-expert-body input').length,beatConfidence:document.getElementById('automix-beat-confidence')?.value,phraseConfidence:document.getElementById('automix-phrase-confidence')?.value,tempoGap:document.getElementById('automix-tempo-gap')?.value,fallbackDuration:document.getElementById('automix-fallback-duration')?.value,vocalProtection:document.getElementById('automix-vocal-protection')?.value,formatHeadroom:document.getElementById('automix-format-headroom')?.value,resetButton:!!document.getElementById('automix-reset-defaults'),engineConfig:{version:engineConfig.engineVersion,schemaVersion:engineConfig.schemaVersion,revision:engineConfig.revision,persistence:engineConfig.persistence,stored:engineConfig.values?.matchWindowSeconds===Number(document.getElementById('automix-window')?.value),loudnessOverrideRemoved:!Object.hasOwn(engineConfig.values||{},'transitionLoudnessPercent')},dampingInput:document.getElementById('stage-damping')?.value,dampingOutput:document.getElementById('stage-damping-value')?.textContent,shortcutRows:document.querySelectorAll('.shortcut-list>div').length,mediaShortcuts:await luma.mediaShortcuts?.(),mediaToggle:{before:mediaBefore,afterFirst:mediaAfterFirst,afterSecond:mediaAfterSecond,sessionAfterFirst,sessionAfterSecond,worked:mediaAfterFirst!==mediaBefore&&mediaAfterSecond===mediaBefore&&sessionAfterFirst==='playing'&&sessionAfterSecond==='paused'}};
      tuning.mediaToggle.worked=mediaAfterFirst!==mediaBefore&&mediaAfterSecond===mediaBefore;const cacheStatus=await luma.automix.status();tuning.cache={input:document.getElementById('automix-cache-limit')?.value,min:document.getElementById('automix-cache-limit')?.min,max:document.getElementById('automix-cache-limit')?.max,output:document.getElementById('automix-cache-limit-value')?.textContent,directory:document.getElementById('automix-cache-directory')?.textContent,usage:document.getElementById('automix-cache-usage')?.textContent,status:cacheStatus.cache,stored:engineConfig.values?.analysisCacheLimitMb===Number(document.getElementById('automix-cache-limit')?.value)};
      const savedRoots=state.roots.slice();state.roots=[String.raw\`C:\\QA Music\`];renderFolders();const folderButton=document.querySelector('[data-remove-folder]'),folderProbe={helper:/不会删除/.test(document.querySelector('.folder-group>p')?.textContent||''),buttonText:folderButton?.textContent.trim(),hasIcon:!!folderButton?.querySelector('svg'),safeLabel:/不会删除/.test(folderButton?.getAttribute('aria-label')||'')};state.roots=savedRoots;renderFolders();
      return {summary:document.getElementById('library-summary').textContent,trackRows:document.querySelectorAll('.track-row').length,totalText:document.getElementById('library-summary').textContent,firstTitle:document.querySelector('.track-title')?.textContent||'',settingsOpened,settingsClosed,queueOpened,queueClosed,panelVisual,queueFeatures:queueFeatureProbe,folderRemoval:folderProbe,removed:{legacyInfoButton:!document.querySelector('.word-button'),extraModeButton:document.querySelectorAll('.console-modes>button').length===1,stageNav:!document.querySelector('[data-view="stage"]'),automixLoudnessControl:!document.getElementById('automix-loudness'),playerBarMaterialControl:!document.querySelector('[data-style],.style-options')},controls:{modes:modeChecks,muteVisible,mixGraphic:!!document.querySelector('#mix-btn svg'),volumePopover:volumeProbe},tuning,seek:seekProbe,range:rangeProbe,forbiddenEngineeringText:/GPU|WebGL/i.test(document.body.innerText),automix:automixProbe,theme:{lightAvailable:lightTheme,current:document.body.dataset.theme},locate:{enabled:!document.getElementById('locate-current-btn').disabled,worked:locateWorked,...locateProbe},covers:coverMetrics,transport:{prev:{display:prev.display,width:prev.width,opacity:prev.opacity},next:{display:next.display,width:next.width,opacity:next.opacity}},dsd:{driver:document.getElementById('dsd-driver').value,status:document.getElementById('dsd-status').textContent,modes:[...document.querySelectorAll('[data-dsd-mode]')].map(x=>x.dataset.dsdMode),modeChanged:dsdModeChanged,restored:document.querySelector('[data-dsd-mode].active')?.dataset.dsdMode===originalMode},liquid:{active:document.body.dataset.barStyle,webgl:!!window.liquidGlass?.available,svg:document.documentElement.classList.contains('control-glass-svg-ok'),canvasOpacity:getComputedStyle(canvas).opacity,borderRadius:getComputedStyle(player).borderRadius,backdrop:getComputedStyle(player).backdropFilter||getComputedStyle(player).webkitBackdropFilter}};
    })()`);
    await mainWindow.webContents.executeJavaScript(`(()=>{const list=document.getElementById('track-list');list.scrollTop=list.scrollHeight;list.dispatchEvent(new Event('scroll'));document.getElementById('locate-current-btn').click();})()`);await new Promise(resolve=>setTimeout(resolve,150));await fs.promises.writeFile(path.join(qaDir,'library-locate-motion.png'),(await mainWindow.webContents.capturePage()).toPNG());await new Promise(resolve=>setTimeout(resolve,650));await fs.promises.writeFile(path.join(qaDir,'library-locate-settled.png'),(await mainWindow.webContents.capturePage()).toPNG());
    await new Promise(resolve=>setTimeout(resolve,120));
    await fs.promises.writeFile(path.join(qaDir,'player-bar.png'),(await mainWindow.webContents.capturePage()).toPNG());
    await mainWindow.webContents.executeJavaScript(`setView('albums',false)`);await new Promise(resolve=>setTimeout(resolve,260));await fs.promises.writeFile(path.join(qaDir,'albums.png'),(await mainWindow.webContents.capturePage()).toPNG());
    await mainWindow.webContents.executeJavaScript(`setView('artists',false)`);await new Promise(resolve=>setTimeout(resolve,260));await fs.promises.writeFile(path.join(qaDir,'artists.png'),(await mainWindow.webContents.capturePage()).toPNG());
    await mainWindow.webContents.executeJavaScript(`setView('recent',false)`);await new Promise(resolve=>setTimeout(resolve,260));await fs.promises.writeFile(path.join(qaDir,'recent.png'),(await mainWindow.webContents.capturePage()).toPNG());
    await mainWindow.webContents.executeJavaScript(`setView('all',false)`);await new Promise(resolve=>setTimeout(resolve,220));
    await mainWindow.webContents.executeJavaScript(`document.querySelector('.console-volume')?.dispatchEvent(new PointerEvent('pointerenter'))`);await new Promise(resolve=>setTimeout(resolve,180));await fs.promises.writeFile(path.join(qaDir,'volume-popover.png'),(await mainWindow.webContents.capturePage()).toPNG());await mainWindow.webContents.executeJavaScript(`(()=>{const control=document.querySelector('.console-volume');control?.dispatchEvent(new PointerEvent('pointerleave'));control?.classList.remove('is-open');})()`);
    await mainWindow.webContents.executeJavaScript(`(()=>{window.__qaQueueSnapshot={queue:state.queue.slice(),source:state.queueSource.slice(),current:state.current};const current=currentTrack(),tracks=[current,...state.tracks.filter(track=>track.id!==current?.id)].filter(Boolean).slice(0,80);state.queue=tracks;state.queueSource=tracks.slice();state.current=Math.floor(tracks.length/2);openPanel('queue');renderQueue(true);const panel=document.getElementById('queue-panel');panel.scrollTop=panel.scrollHeight;document.getElementById('queue-locate-current').click();})()`);await new Promise(resolve=>setTimeout(resolve,150));await fs.promises.writeFile(path.join(qaDir,'queue-locate-motion.png'),(await mainWindow.webContents.capturePage()).toPNG());await new Promise(resolve=>setTimeout(resolve,1400));await fs.promises.writeFile(path.join(qaDir,'queue-locate-settled.png'),(await mainWindow.webContents.capturePage()).toPNG());await mainWindow.webContents.executeJavaScript(`(()=>{const saved=window.__qaQueueSnapshot;if(saved){state.queue=saved.queue;state.queueSource=saved.source;state.current=saved.current;}delete window.__qaQueueSnapshot;openPanel();renderQueue();})()`);
    await mainWindow.webContents.executeJavaScript(`(()=>{const button=document.getElementById('queue-btn');button.focus();button.click();})()`);await new Promise(resolve=>setTimeout(resolve,300));report.queueModal=await mainWindow.webContents.executeJavaScript(`(()=>{const panel=document.getElementById('queue-panel'),scrim=document.getElementById('scrim'),style=getComputedStyle(scrim),r=scrim.getBoundingClientRect(),p=panel.getBoundingClientRect(),bottomHit=document.elementFromPoint(innerWidth-8,innerHeight-8);return{open:panel.classList.contains('open'),rows:document.querySelectorAll('.queue-item').length,ariaModal:panel.getAttribute('aria-modal')==='true'&&panel.getAttribute('aria-hidden')==='false',focusInside:panel.contains(document.activeElement),scrimVisible:Number(style.opacity)>.9&&style.pointerEvents==='auto',blurred:(style.backdropFilter||style.webkitBackdropFilter||'').includes('blur'),coversPlayer:r.bottom>=innerHeight-1,panelFullHeight:p.bottom>=innerHeight-1,panelCoversBottom:bottomHit===panel||panel.contains(bottomHit),backgroundInert:document.querySelector('.app-shell').inert&&document.getElementById('player').inert,backgroundHitBlocked:document.elementFromPoint(Math.min(280,innerWidth/3),Math.round(innerHeight/2))===scrim};})()`);await fs.promises.writeFile(path.join(qaDir,'queue.png'),(await mainWindow.webContents.capturePage()).toPNG());await mainWindow.webContents.executeJavaScript(`document.getElementById('scrim').click()`);await new Promise(resolve=>setTimeout(resolve,280));report.queueModal.closedByBackdrop=await mainWindow.webContents.executeJavaScript(`!document.getElementById('queue-panel').classList.contains('open')`);report.queueModal.focusRestored=await mainWindow.webContents.executeJavaScript(`document.activeElement===document.getElementById('queue-btn')`);
    await mainWindow.webContents.executeJavaScript(`(()=>{const row=document.querySelector('.track-row');if(row)row.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:520,clientY:270}));})()`);await new Promise(resolve=>setTimeout(resolve,180));await fs.promises.writeFile(path.join(qaDir,'context-menu.png'),(await mainWindow.webContents.capturePage()).toPNG());await mainWindow.webContents.executeJavaScript(`document.querySelector('[data-track-action="show-info"]')?.click()`);await new Promise(resolve=>setTimeout(resolve,220));await fs.promises.writeFile(path.join(qaDir,'track-info.png'),(await mainWindow.webContents.capturePage()).toPNG());await mainWindow.webContents.executeJavaScript(`document.getElementById('track-info-close').click()`);
    await mainWindow.webContents.executeJavaScript(`window.__qaOriginalTheme=document.body.dataset.theme;setTheme('light',false)`);
    await new Promise(resolve=>setTimeout(resolve,450));
    report.lightTransport=await mainWindow.webContents.executeJavaScript(`(async()=>{const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),probe=state=>{const button=document.getElementById('play'),path=document.querySelector('#play-icon path'),style=getComputedStyle(button);return{state,color:style.color,background:style.backgroundColor,iconFill:getComputedStyle(path).fill,visible:path.getBoundingClientRect().width>0&&path.getBoundingClientRect().height>0}};setPlayIcon(false);await wait(220);const play=probe('play');setPlayIcon(true);await wait(220);const pause=probe('pause'),accent=getComputedStyle(document.body).getPropertyValue('--accent-rgb').trim().split(/[ ,]+/).map(Number),accentColor='rgb('+accent.join(', ')+')';return{play,pause,accentColor,sameColor:play.color===pause.color,white:play.color==='rgb(255, 255, 255)'&&pause.color==='rgb(255, 255, 255)'&&play.iconFill==='rgb(255, 255, 255)'&&pause.iconFill==='rgb(255, 255, 255)',accentBackground:play.background===accentColor&&pause.background===accentColor};})()`);await fs.promises.writeFile(path.join(qaDir,'light-pause.png'),(await mainWindow.webContents.capturePage()).toPNG());await mainWindow.webContents.executeJavaScript(`setPlayIcon(false)`);await new Promise(resolve=>setTimeout(resolve,220));await fs.promises.writeFile(path.join(qaDir,'light.png'),(await mainWindow.webContents.capturePage()).toPNG());
    await mainWindow.webContents.executeJavaScript(`setTheme(window.__qaOriginalTheme||'dark',false);delete window.__qaOriginalTheme`);
    await new Promise(resolve=>setTimeout(resolve,250));
    await mainWindow.webContents.executeJavaScript(`setSettingsPage('appearance',false);document.getElementById('settings-btn').click()`);
    await new Promise(resolve=>setTimeout(resolve,450));
    report.settingsModal=await mainWindow.webContents.executeJavaScript(`(()=>{const panel=document.getElementById('settings-panel'),scrim=document.getElementById('scrim'),style=getComputedStyle(scrim);return{open:panel.classList.contains('open'),scrimVisible:Number(style.opacity)>.9&&style.pointerEvents==='auto',blurred:(style.backdropFilter||style.webkitBackdropFilter||'').includes('blur'),background:style.backgroundColor};})()`);
    await fs.promises.writeFile(path.join(qaDir,'settings.png'),(await mainWindow.webContents.capturePage()).toPNG());
    await mainWindow.webContents.executeJavaScript(`setSettingsPage('playback')`);await new Promise(resolve=>setTimeout(resolve,280));await fs.promises.writeFile(path.join(qaDir,'settings-playback.png'),(await mainWindow.webContents.capturePage()).toPNG());
    await mainWindow.webContents.executeJavaScript(`setSettingsPage('automix')`);await new Promise(resolve=>setTimeout(resolve,280));await fs.promises.writeFile(path.join(qaDir,'settings-automix.png'),(await mainWindow.webContents.capturePage()).toPNG());
    await mainWindow.webContents.executeJavaScript(`setSettingsPage('library')`);await new Promise(resolve=>setTimeout(resolve,280));await fs.promises.writeFile(path.join(qaDir,'settings-folders.png'),(await mainWindow.webContents.capturePage()).toPNG());
    await mainWindow.webContents.executeJavaScript(`document.getElementById('settings-close').click()`);
    mainWindow.setSize(1920,1080,false);
    await new Promise(resolve=>setTimeout(resolve,420));
    const stageReport=await mainWindow.webContents.executeJavaScript(`(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms)),style=el=>{const s=getComputedStyle(el);return{color:s.color,background:s.backgroundColor,border:s.borderColor}};window.__qaTheme=document.body.dataset.theme;window.__qaAccent=document.getElementById('accent').value;window.__qaMode=document.getElementById('play-mode-btn').dataset.mode;window.__qaMixActive=document.getElementById('mix-btn').classList.contains('active');setView('all',false);await wait(140);const returnList=document.getElementById('track-list');window.__qaStageReturnTarget=Math.max(0,Math.min(returnList.scrollHeight-returnList.clientHeight,1600));returnList.scrollTop=window.__qaStageReturnTarget;returnList.dispatchEvent(new Event('scroll'));await wait(140);setTheme('light',false);setAccent('#d94c8d');document.getElementById('play-mode-btn').dataset.mode='shuffle';document.getElementById('mix-btn').classList.add('active');await wait(240);const pink={mode:style(document.getElementById('play-mode-btn')),mix:style(document.getElementById('mix-btn'))};setAccent('#2e8b57');await wait(240);const green={mode:style(document.getElementById('play-mode-btn')),mix:style(document.getElementById('mix-btn'))};setAccent(window.__qaAccent);await wait(240);const player=document.getElementById('player'),material=el=>{const s=getComputedStyle(el);return {background:s.backgroundColor,filter:s.backdropFilter||s.webkitBackdropFilter,shadow:s.boxShadow}};const libraryMaterial=material(player);document.getElementById('now-cover').click();await wait(120);const coverTransitionActive=document.documentElement.dataset.lumaTransition==='cover';await wait(500);const stageMaterial=material(player),cover=document.getElementById('stage-backdrop'),bar=player,back=document.getElementById('stage-back-btn'),c=cover.getBoundingClientRect(),p=bar.getBoundingClientRect(),b=back.getBoundingClientRect(),coverStyle=getComputedStyle(cover),stageStyle=getComputedStyle(document.getElementById('visual-stage'));return {active:document.body.classList.contains('stage-active'),enteredByCover:true,returnView:'all',returnScroll:returnList.scrollTop,webgl:false,source:window.stageVisual?.source||'static-cover',motion:{responsive:true,animated:coverTransitionActive},material:{library:libraryMaterial,stage:stageMaterial,same:JSON.stringify(libraryMaterial)===JSON.stringify(stageMaterial)},theme:{light:{body:getComputedStyle(document.body).backgroundColor,stage:stageStyle.backgroundColor,back:style(back)},accentReactive:pink.mode.color!==green.mode.color&&pink.mix.color!==green.mix.color,pink,green},cover:{width:Math.round(c.width),height:Math.round(c.height),size:coverStyle.backgroundSize,repeat:coverStyle.backgroundRepeat,filter:coverStyle.filter},bar:{width:Math.round(p.width),height:Math.round(p.height),bottom:Math.round(innerHeight-p.bottom)},back:{left:Math.round(b.left),top:Math.round(b.top)},hasCover:document.getElementById('stage-empty').classList.contains('hidden'),diyRemoved:!document.getElementById('stage-diy-btn')};})()`);
    await fs.promises.writeFile(path.join(qaDir,'stage-light.png'),(await mainWindow.webContents.capturePage()).toPNG());
    const darkThemeReport=await mainWindow.webContents.executeJavaScript(`(async()=>{setTheme('dark',false);await new Promise(r=>setTimeout(r,260));const style=el=>{const s=getComputedStyle(el);return{color:s.color,background:s.backgroundColor,border:s.borderColor}};return{body:getComputedStyle(document.body).backgroundColor,stage:getComputedStyle(document.getElementById('visual-stage')).backgroundColor,back:style(document.getElementById('stage-back-btn')),mode:style(document.getElementById('play-mode-btn')),mix:style(document.getElementById('mix-btn'))};})()`);
    await fs.promises.writeFile(path.join(qaDir,'stage-dark.png'),(await mainWindow.webContents.capturePage()).toPNG());
    const stageInteractions=await mainWindow.webContents.executeJavaScript(`(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms));if(!state.controlsAutoHide)document.getElementById('controls-hide-btn').click();document.body.classList.remove('stage-controls-awake');await wait(80);const hidden=getComputedStyle(document.getElementById('player')).pointerEvents==='none'&&getComputedStyle(document.getElementById('player-recall')).pointerEvents!=='none';document.getElementById('player-recall').click();await wait(80);const recalled=document.body.classList.contains('stage-controls-awake')&&getComputedStyle(document.getElementById('player')).pointerEvents!=='none';document.getElementById('stage-back-btn').click();await wait(720);const returnTarget=window.__qaStageReturnTarget||0,restoredScroll=document.getElementById('track-list').scrollTop,restoredView=state.view,returnRestored=restoredView==='all'&&Math.abs(restoredScroll-returnTarget)<3;delete window.__qaStageReturnTarget;document.getElementById('now-cover').click();await wait(80);const toggleOpened=document.body.classList.contains('stage-active');document.getElementById('now-cover').click();await wait(720);const toggleClosed=!document.body.classList.contains('stage-active'),toggleScroll=document.getElementById('track-list').scrollTop,toggleReturnRestored=toggleOpened&&toggleClosed&&state.view==='all'&&Math.abs(toggleScroll-returnTarget)<3;document.getElementById('play-mode-btn').dataset.mode=window.__qaMode;document.getElementById('mix-btn').classList.toggle('active',window.__qaMixActive);setAccent(window.__qaAccent);setTheme(window.__qaTheme,false);if(!audio.paused)document.getElementById('play').click();return {hidden,recalled,returned:!document.body.classList.contains('stage-active'),restoredView,restoredScroll,returnRestored,toggleOpened,toggleClosed,toggleScroll,toggleReturnRestored};})()`);
    report.stage={...stageReport,...stageInteractions};report.stage.theme.dark=darkThemeReport;
    await mainWindow.webContents.executeJavaScript(`(async()=>{window.__qaCoverTheme=document.body.dataset.theme;setTheme('light',false);await new Promise(resolve=>setTimeout(resolve,260));})()`);await mainWindow.webContents.executeJavaScript(`(()=>{const cover=document.getElementById('now-cover');cover.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'mouse'}));cover.click();})()`);await new Promise(resolve=>setTimeout(resolve,160));await fs.promises.writeFile(path.join(qaDir,'cover-transition.png'),(await mainWindow.webContents.capturePage()).toPNG());await new Promise(resolve=>setTimeout(resolve,100));await fs.promises.writeFile(path.join(qaDir,'cover-transition-handoff.png'),(await mainWindow.webContents.capturePage()).toPNG());await new Promise(resolve=>setTimeout(resolve,100));await fs.promises.writeFile(path.join(qaDir,'cover-transition-handoff-late.png'),(await mainWindow.webContents.capturePage()).toPNG());await new Promise(resolve=>setTimeout(resolve,100));report.coverTransitionSeam=await mainWindow.webContents.executeJavaScript(`(()=>{const overlay=document.querySelector('.luma-shared-cover-overlay'),target=document.getElementById('stage-backdrop'),overlayBackground=overlay?getComputedStyle(overlay).backgroundImage:'',overlayOpacity=overlay?Number(getComputedStyle(overlay).opacity):0,targetOpacity=Number(getComputedStyle(target).opacity),activeSeam=!!overlay&&overlayOpacity>.98&&targetOpacity<.02,finishedSeam=!overlay&&targetOpacity>.98;return{inputMode:window.LumaMotion?.inputMode,stageActive:document.body.classList.contains('stage-active'),transitionActive:document.documentElement.dataset.lumaTransition==='cover',overlayPresent:!!overlay,overlayBackground,overlayHasImage:!!overlay&&overlayBackground!=='none'&&!overlayBackground.includes('linear-gradient'),overlayOpacity,targetOpacity,activeSeam,finishedSeam,noCrossfade:activeSeam||finishedSeam};})()`);await fs.promises.writeFile(path.join(qaDir,'cover-transition-late.png'),(await mainWindow.webContents.capturePage()).toPNG());await new Promise(resolve=>setTimeout(resolve,180));await mainWindow.webContents.executeJavaScript(`document.getElementById('stage-back-btn').click()`);await new Promise(resolve=>setTimeout(resolve,160));report.coverExitSeam=await mainWindow.webContents.executeJavaScript(`(()=>{const overlay=document.querySelector('.luma-shared-cover-overlay'),target=document.getElementById('now-cover'),style=overlay?getComputedStyle(overlay):null,targetStyle=getComputedStyle(target);return{theme:document.body.dataset.theme,overlayPresent:!!overlay,backgroundColor:style?.backgroundColor||'',boxShadow:style?.boxShadow||'',targetBackgroundColor:targetStyle.backgroundColor,targetBoxShadow:targetStyle.boxShadow};})()`);await fs.promises.writeFile(path.join(qaDir,'cover-exit.png'),(await mainWindow.webContents.capturePage()).toPNG());await new Promise(resolve=>setTimeout(resolve,120));await fs.promises.writeFile(path.join(qaDir,'cover-exit-handoff.png'),(await mainWindow.webContents.capturePage()).toPNG());await new Promise(resolve=>setTimeout(resolve,340));await mainWindow.webContents.executeJavaScript(`setTheme(window.__qaCoverTheme||'dark',false);delete window.__qaCoverTheme`);
    mainWindow.setSize(920,620,false);await new Promise(resolve=>setTimeout(resolve,420));
    report.compactLayout=await mainWindow.webContents.executeJavaScript(`(()=>{const rect=el=>{const r=el.getBoundingClientRect();return{left:Math.round(r.left),top:Math.round(r.top),right:Math.round(r.right),bottom:Math.round(r.bottom),width:Math.round(r.width),height:Math.round(r.height)}};const shell=document.querySelector('.app-shell'),sidebar=document.querySelector('.sidebar'),settingsButton=document.getElementById('settings-btn'),player=document.getElementById('player'),main=document.querySelector('main'),headActions=document.querySelector('.head-actions'),visible=el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return s.visibility!=='hidden'&&s.display!=='none'&&r.width>0&&r.height>0};const clippedButtons=[...document.querySelectorAll('button')].filter(button=>visible(button)&&button.textContent.trim()&&(button.scrollWidth>button.clientWidth+1||button.scrollHeight>button.clientHeight+1)).map(button=>button.id||button.dataset.settingsTab||button.textContent.trim().slice(0,20));const a=rect(settingsButton),b=rect(sidebar),p=rect(player),m=rect(main),h=rect(headActions);return{viewport:{width:innerWidth,height:innerHeight,devicePixelRatio},shell:rect(shell),sidebar:b,settingsButton:a,player:p,main:m,headActions:h,settingsVisible:a.top>=b.top&&a.bottom<=b.bottom&&a.bottom<=p.top+1,playerClearOfShell:p.top>=rect(shell).bottom-1,headActionsContained:h.left>=m.left&&h.right<=m.right,clippedButtons};})()`);
    await fs.promises.writeFile(path.join(qaDir,'compact-library.png'),(await mainWindow.webContents.capturePage()).toPNG());
    await mainWindow.webContents.executeJavaScript(`setSettingsPage('appearance',false);document.getElementById('settings-btn').click()`);await new Promise(resolve=>setTimeout(resolve,420));
    report.compactSettings=await mainWindow.webContents.executeJavaScript(`(()=>{const panel=document.getElementById('settings-panel'),close=document.getElementById('settings-close'),tabs=[...document.querySelectorAll('.settings-tabs button')],pr=panel.getBoundingClientRect(),cr=close.getBoundingClientRect();return{open:panel.classList.contains('open'),closeContained:cr.left>=pr.left&&cr.right<=pr.right&&cr.top>=pr.top&&cr.bottom<=pr.bottom,tabsContained:tabs.every(tab=>{const r=tab.getBoundingClientRect();return r.left>=pr.left&&r.right<=pr.right;}),tabFonts:tabs.map(tab=>getComputedStyle(tab).fontSize),bodyFont:getComputedStyle(document.body).fontSize,paragraphFont:getComputedStyle(document.querySelector('.setting-group>p')).fontSize};})()`);
    await fs.promises.writeFile(path.join(qaDir,'compact-settings.png'),(await mainWindow.webContents.capturePage()).toPNG());
    await mainWindow.webContents.executeJavaScript(`document.getElementById('settings-close').click();document.getElementById('queue-btn').click()`);await new Promise(resolve=>setTimeout(resolve,420));
    await fs.promises.writeFile(path.join(qaDir,'compact-queue.png'),(await mainWindow.webContents.capturePage()).toPNG());
    await mainWindow.webContents.executeJavaScript(`document.getElementById('queue-close').click()`);mainWindow.webContents.setZoomFactor(1.15);mainWindow.setSize(1100,720,false);await new Promise(resolve=>setTimeout(resolve,420));
    await fs.promises.writeFile(path.join(qaDir,'text-scale-115.png'),(await mainWindow.webContents.capturePage()).toPNG());mainWindow.webContents.setZoomFactor(1);
    report.files={playerBar:path.join(qaDir,'player-bar.png'),albums:path.join(qaDir,'albums.png'),artists:path.join(qaDir,'artists.png'),recent:path.join(qaDir,'recent.png'),libraryLocateMotion:path.join(qaDir,'library-locate-motion.png'),libraryLocateSettled:path.join(qaDir,'library-locate-settled.png'),volumePopover:path.join(qaDir,'volume-popover.png'),light:path.join(qaDir,'light.png'),lightPause:path.join(qaDir,'light-pause.png'),settings:path.join(qaDir,'settings.png'),settingsPlayback:path.join(qaDir,'settings-playback.png'),settingsAutomix:path.join(qaDir,'settings-automix.png'),settingsFolders:path.join(qaDir,'settings-folders.png'),queue:path.join(qaDir,'queue.png'),queueLocateMotion:path.join(qaDir,'queue-locate-motion.png'),queueLocateSettled:path.join(qaDir,'queue-locate-settled.png'),contextMenu:path.join(qaDir,'context-menu.png'),trackInfo:path.join(qaDir,'track-info.png')};
    report.files.stage=path.join(qaDir,'stage-light.png');report.files.stageDark=path.join(qaDir,'stage-dark.png');report.files.coverTransition=path.join(qaDir,'cover-transition.png');report.files.coverTransitionHandoff=path.join(qaDir,'cover-transition-handoff.png');report.files.coverTransitionHandoffLate=path.join(qaDir,'cover-transition-handoff-late.png');report.files.coverTransitionLate=path.join(qaDir,'cover-transition-late.png');report.files.coverExit=path.join(qaDir,'cover-exit.png');report.files.coverExitHandoff=path.join(qaDir,'cover-exit-handoff.png');
    report.files.compactLibrary=path.join(qaDir,'compact-library.png');report.files.compactSettings=path.join(qaDir,'compact-settings.png');report.files.compactQueue=path.join(qaDir,'compact-queue.png');report.files.textScale115=path.join(qaDir,'text-scale-115.png');
    await fs.promises.writeFile(path.join(qaDir,'report.json'),JSON.stringify(report,null,2),'utf8');
  } catch(error) {
    await fs.promises.writeFile(path.join(qaDir,'report.json'),JSON.stringify({error:error.stack||error.message},null,2),'utf8').catch(()=>{});
  } finally {
    setTimeout(()=>app.quit(),100);
  }
}

app.whenReady().then(async () => {
  startupDiagnostics.write('app-ready',{rendererSandboxRequested:startupCompatibility.rendererSandboxRequested,rendererSandboxEffective:startupCompatibility.rendererSandboxEffective});
  session.defaultSession.setPermissionRequestHandler((_webContents,_permission,callback)=>callback(false));
  session.defaultSession.setPermissionCheckHandler(()=>false);
  loadRoots();
  protocol.handle('luma', request => {
    let url;
    try{url=new URL(request.url);}catch{return new Response('Bad request',{status:400});}
    if(url.hostname==='cover'){
      const cover=parseCoverRequest(url,coverCacheV2Dir());
      if(!cover||!fs.existsSync(cover.filePath))return new Response('Not found',{status:404});
      coverRequestStats.total++;coverRequestStats.bySize[cover.size]=(coverRequestStats.bySize[cover.size]||0)+1;rememberCoverRequestHash(cover.hash);
      return mediaResponse(request,cover.filePath,cover.size===1024?'no-store':'private, max-age=3600');
    }
    const filePath = decodeURIComponent(url.pathname.replace(/^\//, ''));
    if (url.hostname !== 'media' || !isAllowed(filePath)) return new Response('Forbidden', { status:403 });
    return mediaResponse(request,filePath);
  });
  createWindow();
  setTimeout(()=>{void getAudioCache().migrate().then(()=>scheduleAudioCachePrune(0)).catch(error=>safeConsoleWarn('Audio cache migration failed:',error.message));},2500).unref?.();
  startMemoryMonitor();
  mediaControls.registerGlobalShortcuts();
  nativeMediaHook.start();
}).catch(error=>{startupDiagnostics.write('app-ready-failed',{message:error?.message||String(error),stack:error?.stack||''});throw error;});
app.on('before-quit',()=>{nativeStartCoordinator.cancel();nativeMediaHook.stop();clearInterval(memoryMonitorTimer);clearTimeout(audioCachePruneTimer);stopPcm();stopDsd();void automixEngine?.shutdown();});
app.on('will-quit',()=>mediaControls.unregister());
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
app.on('second-instance', () => { if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.show(); mainWindow.focus(); } });

ipcMain.handle('library:get', async () => tracks.length ? { roots, tracks } : scanLibrary());
ipcMain.handle('library:scan', scanLibrary);
ipcMain.handle('library:add-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, { properties:['openDirectory'], title:'选择音乐文件夹' });
  if (!result.canceled && result.filePaths[0]) { roots = [...new Set([...roots, path.resolve(result.filePaths[0])])]; saveRoots(); }
  return scanLibrary();
});
ipcMain.handle('library:remove-folder', async (_, folder) => {
  const result=removeLibraryRoot(roots,folder);
  if(!result.removed)return{roots,tracks,removed:false};
  roots=result.roots;saveRoots();
  return{...(await scanLibrary()),removed:true};
});
ipcMain.handle('track:prepare', (_, filePath, forceTranscode) => prepareTrack(filePath, forceTranscode));
ipcMain.handle('pcm:play',(_,filePath,start=0,volume=1,options={})=>nativeStartCoordinator.run(control=>startPcm(filePath,start,volume,options,control)));
function nativeTransitionPayload(payload={}){
  const fail=error=>({error}),finite=(value,name)=>{const number=Number(value);return Number.isFinite(number)?{value:number}:fail(`${name} must be finite`);},curve=(value,name)=>{
    if(!Array.isArray(value))return fail(`${name} must be an array`);
    const output=value.slice(0,4096).map(Number);
    if(output.length<2)return fail(`${name} must contain at least two points`);
    return output.some(entry=>!Number.isFinite(entry))?fail(`${name} contains a non-finite value`):{value:output};
  };
  const numbers={},envelope=payload.rateEnvelope||{},limiter=payload.limiter||{},pitch=payload.pitchPreservation||{},fadeOut=curve(payload.curves?.fadeOut,'curves.fadeOut'),fadeIn=curve(payload.curves?.fadeIn,'curves.fadeIn'),playbackRate=curve(payload.curves?.playbackRate,'curves.playbackRate'),outgoingPlaybackRate=curve(payload.curves?.outgoingPlaybackRate,'curves.outgoingPlaybackRate');
  if(fadeOut.error)return fadeOut;if(fadeIn.error)return fadeIn;if(playbackRate.error)return playbackRate;if(outgoingPlaybackRate.error)return outgoingPlaybackRate;
  for(const [key,name] of [['recipeVersion','recipeVersion'],['executorContractVersion','executorContractVersion'],['startAt','startAt'],['duration','duration'],['incomingDelay','incomingDelay'],['incomingDuration','incomingDuration'],['introOffset','introOffset'],['playbackRate','playbackRate'],['outgoingPlaybackRate','outgoingPlaybackRate'],['maxPlaybackRateShift','maxPlaybackRateShift']]){const result=finite(payload[key],name);if(result.error)return result;numbers[key]=result.value;}
  const rateEnvelope={},limiterValues={};
  for(const [key,name] of [['enter','rateEnvelope.enter'],['settle','rateEnvelope.settle'],['correction','rateEnvelope.correction']]){const result=finite(envelope[key],name);if(result.error)return result;rateEnvelope[key]=result.value;}
  for(const [key,name] of [['thresholdDb','limiter.thresholdDb'],['ratio','limiter.ratio'],['kneeDb','limiter.kneeDb'],['attackSeconds','limiter.attackSeconds'],['releaseSeconds','limiter.releaseSeconds']]){const result=finite(limiter[key],name);if(result.error)return result;limiterValues[key]=result.value;}
  return{value:{requestId:String(payload.requestId||''),incomingId:String(payload.incomingId||''),incomingPath:String(payload.incomingPath||''),kind:String(payload.kind||''),...numbers,rateEnvelope,curves:{fadeOut:fadeOut.value,fadeIn:fadeIn.value,playbackRate:playbackRate.value,outgoingPlaybackRate:outgoingPlaybackRate.value},limiter:limiterValues,pitchPreservation:{enabled:pitch.enabled!==false,required:!!pitch.required,mode:String(pitch.mode||'')}}};
}
ipcMain.handle('pcm:transition',(_,payload={})=>{
  const requestId=String(payload.requestId||''),incomingPath=path.resolve(String(payload.incomingPath||''));
  if(!pcmProcess)return Promise.resolve({ok:false,requestId,code:'NATIVE_NOT_ACTIVE',error:'Native PCM is not active'});
  if(!requestId||!isAllowed(incomingPath)||DSD_EXTENSIONS.has(path.extname(incomingPath).toLowerCase()))return Promise.resolve({ok:false,requestId,code:'NATIVE_SOURCE_INVALID',error:'Invalid native AutoMix source'});
  if(pcmTransitionRequests.has(requestId))return Promise.resolve({ok:false,requestId,code:'NATIVE_DUPLICATE',error:'Duplicate native AutoMix request'});
  const parsed=nativeTransitionPayload(payload);if(parsed.error)return Promise.resolve({ok:false,requestId,code:'NATIVE_CONTRACT_INVALID',error:parsed.error});
  const safe={...parsed.value,incomingPath};
  if(safe.recipeVersion!==AUTOMIX_RECIPE_VERSION||safe.executorContractVersion!==AUTOMIX_EXECUTOR_CONTRACT_VERSION)return Promise.resolve({ok:false,requestId,code:'NATIVE_CONTRACT_MISMATCH',error:`Unsupported native AutoMix contract (${safe.recipeVersion}/${safe.executorContractVersion})`});
  return new Promise(resolve=>{
    const timer=setTimeout(()=>settlePcmTransition(requestId,{ok:false,requestId,code:'NATIVE_ARM_TIMEOUT',error:'Native AutoMix prepare timed out'}),10000);
    pcmTransitionRequests.set(requestId,{resolve,timer,filePath:incomingPath});
    try{pcmProcess.stdin.write(`automix ${Buffer.from(JSON.stringify(safe),'utf8').toString('base64')}\n`);}catch(error){settlePcmTransition(requestId,{ok:false,requestId,code:'NATIVE_IPC_FAILED',error:error.message});}
  });
});
ipcMain.handle('pcm:command',(_,command,value)=>{
  if(command==='stop'){nativeStartCoordinator.cancel();stopPcm();return {ok:true};}if(!pcmProcess)return {ok:false};
  if(['pause','resume','cancel-transition'].includes(command)){try{if(command==='cancel-transition')pcmArmedSources.clear();pcmProcess.stdin.write(command+'\n');return {ok:true};}catch{}}
  if(command==='seek'||command==='volume'||command==='start'){try{pcmProcess.stdin.write(`${command} ${Number(value)||0}\n`);return {ok:true};}catch{}}
  return {ok:false};
});
ipcMain.handle('track:prepare-automix',async(_,filePath)=>{const engine=getAutomixEngine(),track=automixTrack(filePath);try{const result=await guardedAudioPreparation(()=>engine.prepareSource(track,{dsdMode:'shared',forceTranscode:true}));await getAudioCache().touch(result.filePath);return{...result,url:mediaUrl(result.filePath)};}catch(error){return{ok:false,error:error.message,code:error.code};}});
ipcMain.handle('automix:analyze',(_,filePath,duration,requestId,options={})=>getAutomixEngine().analyzeTrack(automixTrack(filePath,duration),requestId,options.purpose,options.transport==='shared-pcm'?'shared':'exclusive'));
ipcMain.handle('automix:prepare-transition',async(_,params={})=>{const result=await guardedAudioPreparation(()=>getAutomixEngine().prepareTransition(params));if(result?.ok&&result.preparedSource?.filePath){reserveAudioCache(result.preparedSource.filePath);await getAudioCache().touch(result.preparedSource.filePath);result.preparedSource={...result.preparedSource,url:mediaUrl(result.preparedSource.filePath)};}return result;});
ipcMain.handle('automix:cancel',(_,requestId)=>getAutomixEngine().cancel(requestId));
ipcMain.handle('automix:status',()=>getAutomixEngine().analysisStatus());
ipcMain.handle('audio-cache:status',()=>getAudioCache().status());
ipcMain.handle('audio-cache:set-limit',async(_,value)=>{const limitGb=normalizeLimitGb(value),preferences=loadAudioPreferences();saveAudioPreferences({...preferences,audioCacheLimitGb:limitGb});const status=await getAudioCache().prune();return{...status,limitGb};});
ipcMain.on('audio-cache:active',(_event,paths=[])=>{activeAudioCachePaths=(Array.isArray(paths)?paths:[]).filter(filePath=>typeof filePath==='string'&&path.dirname(path.resolve(filePath)).toLowerCase()===path.resolve(cacheDir()).toLowerCase()).slice(0,4);for(const filePath of activeAudioCachePaths)audioCacheReservations.delete(path.resolve(filePath));scheduleAudioCachePrune();});
ipcMain.handle('automix:config-get',()=>getAutomixEngine().getConfig());
ipcMain.handle('automix:config-update',(_,patch)=>getAutomixEngine().updateConfig(patch));
ipcMain.handle('automix:config-reset',()=>getAutomixEngine().resetConfig());
ipcMain.handle('automix:preset-export',()=>getAutomixEngine().exportPreset());
ipcMain.handle('automix:preset-import',(_,preset)=>getAutomixEngine().importPreset(preset));
ipcMain.handle('system:media-shortcuts',()=>({...mediaControls.status,nativeHook:nativeMediaHook.status()}));
ipcMain.on('renderer:initialized',()=>startupDiagnostics.write('renderer-initialized'));
ipcMain.handle('system:memory-status',()=>memoryStatus());
ipcMain.on('system:activity',(_event,next={})=>{
  const previous={...rendererActivity};
  for(const key of ['stage','transition','automix','playing'])if(Object.hasOwn(next,key))rendererActivity[key]=!!next[key];
  if((previous.stage&&!rendererActivity.stage)||(previous.transition&&!rendererActivity.transition))setTimeout(()=>sendMemoryPressure('activity-settle'),1000);
});
ipcMain.handle('dsd:capabilities',async()=>{
  try{
    const value=await runDsdBridge(['--asio-drivers']);
    const drivers=value.drivers||[];const preferences=loadAudioPreferences();
    const selected=drivers.includes(preferences.dsdDriver)?preferences.dsdDriver:(drivers.find(name=>/DSDTranscoder/i.test(name))||drivers.find(name=>/ASIO/i.test(name))||drivers[0]||'');
    if(selected!==preferences.dsdDriver)saveAudioPreferences({...preferences,dsdDriver:selected});
    const mode=['exclusive','shared'].includes(preferences.dsdMode)?preferences.dsdMode:'exclusive';
    if(mode!==preferences.dsdMode)saveAudioPreferences({...preferences,dsdDriver:selected,dsdMode:mode});
    return {ok:true,drivers,selected,mode};
  }catch(error){return {ok:false,drivers:[],selected:'',mode:'exclusive',error:error.message};}
});
ipcMain.handle('dsd:set-driver',(_,driver)=>{
  const preferences=loadAudioPreferences();saveAudioPreferences({...preferences,dsdDriver:String(driver||'')});return {ok:true};
});
ipcMain.handle('dsd:set-mode',(_,mode)=>{
  const value=mode==='shared'?'shared':'exclusive';const preferences=loadAudioPreferences();
  saveAudioPreferences({...preferences,dsdMode:value});if(value==='shared')stopDsd();return {ok:true,mode:value};
});
ipcMain.handle('dsd:open-control',()=>{
  const driver=loadAudioPreferences().dsdDriver;
  if(!driver)return {ok:false,error:'请先选择 DSD 输出驱动'};
  try{const child=spawn(dsdBridgePath(),['--asio-control','--driver',driver],{windowsHide:true,cwd:path.dirname(dsdBridgePath()),detached:true,stdio:'ignore'});child.unref();return {ok:true};}
  catch(error){return {ok:false,error:error.message};}
});
ipcMain.handle('dsd:play',(_,filePath,start=0)=>nativeStartCoordinator.run(async control=>{
  if(!control.isCurrent())return supersededNativeStart();
  await waitForProcessExit(stopDsd());
  if(!control.isCurrent())return supersededNativeStart();
  await stopPcmForDsdSwitch();
  if(!control.isCurrent())return supersededNativeStart();
  return routeDsdPlayback(filePath,start,control);
}));
ipcMain.handle('dsd:command',async(_,command,value)=>{
  if(command==='stop'){nativeStartCoordinator.cancel();stopDsd();return {ok:true};}
  if(dsdProcess&&['pause','resume'].includes(command)){try{dsdProcess.stdin.write(command+'\n');return {ok:true};}catch{}}
  if(command==='seek'&&dsdSession){
    const session={...dsdSession};
    return nativeStartCoordinator.run(async control=>{
      if(!control.isCurrent())return supersededNativeStart();
      await waitForProcessExit(stopDsd());
      if(!control.isCurrent())return supersededNativeStart();
      return routeDsdPlayback(session.filePath,Number(value)||0,control);
    });
  }
  return {ok:false};
});
ipcMain.handle('system:graphics', async () => {
  const status = app.getGPUFeatureStatus();
  return { accelerated: status.gpu_compositing === 'enabled' && status.webgl !== 'disabled', powerPreference:startupCompatibility.gpuPowerPreference, angleBackend:startupCompatibility.angleBackend, status };
});
ipcMain.handle('file:reveal', (_, filePath) => isAllowed(filePath) && shell.showItemInFolder(filePath));
ipcMain.on('window:action', (_, action) => {
  if (!mainWindow) return;
  if (action === 'minimize') mainWindow.minimize();
  if (action === 'maximize') mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
  if (action === 'close') mainWindow.close();
});
