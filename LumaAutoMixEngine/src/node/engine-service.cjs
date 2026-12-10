'use strict';

const path=require('path');
const os=require('os');
const {createConfigSession}=require('../config/session.cjs');
const {createAutomixAnalysisService}=require('../analysis/analysis-service.cjs');
const {createSourcePreparer,DSD_EXTENSIONS}=require('./source-preparer.cjs');
const {createTransitionRecipe,renderCurves}=require('../core/recipe.cjs');
const {executorCapabilities,describeExecutorContract}=require('../core/executor-contract.cjs');
const policy=require('../core/policy.js');
const {ENGINE_VERSION,PROTOCOL_VERSION,CONFIG_SCHEMA_VERSION,ANALYSIS_CACHE_VERSION}=require('../constants.cjs');
const {VERSION:ALGORITHM_VERSION}=require('../core/planner.js');

function normalizePath(value){const raw=String(value||'').trim();if(!raw)return'';const resolved=path.resolve(raw);return process.platform==='win32'?resolved.toLowerCase():resolved;}
function createPathPolicy(initialRoots=[]){
  let roots=[];function setRoots(values){roots=[...new Set((values||[]).map(normalizePath).filter(Boolean))];return getRoots();}function getRoots(){return roots.slice();}function isAllowed(filePath){const value=normalizePath(filePath);return roots.some(root=>value===root||value.startsWith(root.endsWith(path.sep)?root:root+path.sep));}setRoots(initialRoots);return{setRoots,getRoots,isAllowed};
}
function normalizeTrack(track){
  if(!track||typeof track!=='object')throw Object.assign(new Error('歌曲描述不能为空'),{code:'INVALID_TRACK'});const requested=String(track.filePath||'').trim();if(!requested)throw Object.assign(new Error('歌曲缺少 filePath'),{code:'INVALID_TRACK'});const filePath=path.resolve(requested),format=track.format||{};return{...track,id:String(track.id||filePath),filePath,duration:Math.max(0,Number(track.duration)||0),sampleRate:Number(format.sampleRate||track.sampleRate)||0,bitsPerSample:Number(format.bitsPerSample||track.bitsPerSample)||0,codec:String(format.codec||track.codec||''),isDsd:!!(format.isDsd??track.isDsd)};
}
function createEngineService(options={}){
  const cacheRoot=path.resolve(options.cacheDir||path.join(process.env.LOCALAPPDATA||path.join(os.homedir(),'.cache'),'LumaAutoMixEngine','cache')),pathPolicy=createPathPolicy(options.allowedRoots||[]),configSession=createConfigSession({clientId:options.clientId,initialConfig:options.initialConfig,revision:options.configRevision,onChange:options.onConfigChange}),ffmpegPath=options.ffmpegPath;
  const analysis=createAutomixAnalysisService({ffmpegPath,isAllowed:pathPolicy.isAllowed,isDsdFile:filePath=>DSD_EXTENSIONS.has(path.extname(filePath).toLowerCase()),cacheDir:()=>path.join(cacheRoot,'analysis'),maxCacheBytes:()=>Number(configSession.get().values.analysisCacheLimitMb)*1024*1024});
  const sourcePreparer=createSourcePreparer({ffmpegPath,isAllowed:pathPolicy.isAllowed,cacheDir:()=>path.join(cacheRoot,'audio')});
  let initialized=false;
  async function initialize(){if(!initialized){await configSession.load();initialized=true;await analysis.pruneCache();}return hello();}
  function hello(){return{engineVersion:ENGINE_VERSION,algorithmVersion:ALGORITHM_VERSION,protocolVersion:PROTOCOL_VERSION,configSchemaVersion:CONFIG_SCHEMA_VERSION,analysisCacheVersion:ANALYSIS_CACHE_VERSION,clientId:configSession.clientId,configPersistence:'host',allowedRoots:pathPolicy.getRoots(),capabilities:{analysis:true,planning:true,sourcePreparation:true,dsdShared:true,dsdExclusiveMixing:false,settingsSchema:true,hostManagedConfig:true,...executorCapabilities()},executorContract:describeExecutorContract()};}
  async function getConfig(){await initialize();return configSession.get();}
  async function updateConfig(patch){await initialize();const record=await configSession.update(patch||{});if(Object.hasOwn(patch||{},'analysisCacheLimitMb'))await analysis.pruneCache();return record;}
  async function replaceConfig(values,revision){await initialize();const record=await configSession.replace(values,revision);await analysis.pruneCache();return record;}
  async function resetConfig(){await initialize();const record=await configSession.reset();await analysis.pruneCache();return record;}
  async function exportPreset(){await initialize();return configSession.exportPreset();}
  async function importPreset(preset){await initialize();const record=await configSession.importPreset(preset);await analysis.pruneCache();return record;}
  async function analysisStatus(){await initialize();return{...analysis.status(),cache:await analysis.cacheInfo()};}
  async function analyzeTrack(track,requestId='',purpose='transition',dsdMode='exclusive'){
    await initialize();const value=normalizeTrack(track);if(!pathPolicy.isAllowed(value.filePath))return{ok:false,error:'文件不在允许访问的音乐目录中',code:'FILE_NOT_ALLOWED'};return analysis.analyze(value.filePath,value.duration,requestId,{allowDsd:value.isDsd&&dsdMode==='shared',transport:value.isDsd?'shared-pcm':'native-file',purpose});
  }
  async function prepareSource(track,prepareOptions={}){await initialize();return sourcePreparer.prepare(normalizeTrack(track),prepareOptions);}
  async function prepareTransition(params={}){
    await initialize();const outgoing=normalizeTrack(params.outgoing),incoming=normalizeTrack(params.incoming),dsdMode=params.dsdMode==='shared'?'shared':'exclusive',configRecord=configSession.get(),config=configRecord.values;
    if(!config.enabled)return{ok:false,unsupported:'disabled',code:'AUTOMIX_DISABLED'};
    const dsdActive=!!params.dsdActive,dsdShared=!!params.dsdShared||outgoing.isDsd&&dsdMode==='shared';if(!policy.canPrepare({current:outgoing,next:incoming,dsdMode,dsdActive,dsdShared}))return{ok:false,unsupported:outgoing.isDsd||incoming.isDsd?'dsd-exclusive':'unsupported-transition',code:outgoing.isDsd||incoming.isDsd?'UNSUPPORTED_DSD_EXCLUSIVE':'UNSUPPORTED_TRANSITION'};
    const requestId=String(params.requestId||`transition-${Date.now()}`),outRequest=`${requestId}:outgoing`,inRequest=`${requestId}:incoming`;
    const[preparedSource,outgoingAnalysis,incomingAnalysis]=await Promise.all([sourcePreparer.prepare(incoming,{dsdMode,forceTranscode:!!incoming.needsTranscode||incoming.isDsd}),analysis.analyze(outgoing.filePath,outgoing.duration,outRequest,{allowDsd:outgoing.isDsd&&dsdMode==='shared',transport:outgoing.isDsd?'shared-pcm':'native-file',purpose:'transition'}),analysis.analyze(incoming.filePath,incoming.duration,inRequest,{allowDsd:incoming.isDsd&&dsdMode==='shared',transport:incoming.isDsd?'shared-pcm':'native-file',purpose:'transition'})]);
    if(!outgoingAnalysis?.ok||!incomingAnalysis?.ok)return{ok:false,code:'ANALYSIS_FAILED',error:outgoingAnalysis?.error||incomingAnalysis?.error||'智能过渡分析失败',analyses:{outgoing:outgoingAnalysis,incoming:incomingAnalysis}};
    const recipe=createTransitionRecipe({outgoingTrack:outgoing,incomingTrack:incoming,outgoingAnalysis,incomingAnalysis,config,configRevision:configRecord.revision});
    return{ok:true,recipe,preparedSource,profiles:{outgoing:outgoingAnalysis.profile,incoming:incomingAnalysis.profile},maps:{outgoing:outgoingAnalysis.map,incoming:incomingAnalysis.map},cache:{outgoing:!!outgoingAnalysis.cached,incoming:!!incomingAnalysis.cached}};
  }
  function cancel(requestId){const id=String(requestId||'');const results=[analysis.cancel(id),analysis.cancel(`${id}:outgoing`),analysis.cancel(`${id}:incoming`)];return{ok:true,cancelled:results.reduce((sum,item)=>sum+(Number(item.cancelled)||0),0)};}
  async function shutdown(){analysis.cancelAll();return{ok:true};}
  return{initialize,hello,getConfig,updateConfig,replaceConfig,resetConfig,exportPreset,importPreset,analyzeTrack,prepareSource,prepareTransition,renderCurves,cancel,analysisStatus,setAllowedRoots:pathPolicy.setRoots,getAllowedRoots:pathPolicy.getRoots,shutdown,paths:{cacheRoot}};
}

module.exports={createEngineService,createPathPolicy,normalizeTrack};
