'use strict';

const readline=require('readline');
const path=require('path');
const {createEngineService}=require('../node/engine-service.cjs');
const {PROTOCOL_VERSION}=require('../constants.cjs');

let service=null,closing=false;
const write=value=>process.stdout.write(`${JSON.stringify(value)}\n`);
function rpcError(id,code,message,engineCode='',data={}){return{jsonrpc:'2.0',id:id??null,error:{code,message,data:{...data,engineCode}}};}
function defaultFfmpeg(){if(process.env.LUMA_AUTOMIX_FFMPEG)return process.env.LUMA_AUTOMIX_FFMPEG;try{return require('ffmpeg-static');}catch{return path.join(path.dirname(process.execPath),'ffmpeg.exe');}}
async function dispatch(method,params={}){
  if(method==='engine.hello'){
    if(Number(params.protocolVersion)!==PROTOCOL_VERSION)throw Object.assign(new Error(`不支持的协议版本：${params.protocolVersion}`),{code:'PROTOCOL_MISMATCH',rpcCode:-32010,data:{supported:PROTOCOL_VERSION}});
    if(service)await service.shutdown();
    service=createEngineService({clientId:params.clientId,allowedRoots:params.allowedRoots||[],initialConfig:params.config||params.initialConfig,configRevision:params.configRevision,cacheDir:params.cacheDir,ffmpegPath:defaultFfmpeg()});await service.initialize();return service.hello();
  }
  if(!service)throw Object.assign(new Error('必须先调用 engine.hello'),{code:'NOT_INITIALIZED',rpcCode:-32011});
  switch(method){
    case'config.get':return service.getConfig();case'config.update':return service.updateConfig(params.patch||{});case'config.reset':return service.resetConfig();
    case'preset.export':return service.exportPreset();case'preset.import':return service.importPreset(params.preset);
    case'track.analyze':return service.analyzeTrack(params.track,params.requestId,params.purpose,params.dsdMode);
    case'analysis.cancel':return service.cancel(params.requestId);case'analysis.status':return service.analysisStatus();
    case'source.prepare':return service.prepareSource(params.track,{dsdMode:params.dsdMode,forceTranscode:params.forceTranscode});
    case'transition.prepare':return service.prepareTransition(params);
    case'transition.renderCurves':return service.renderCurves(params.plan,params.points);
    case'engine.shutdown':closing=true;await service.shutdown();return{ok:true};
    default:throw Object.assign(new Error(`未知方法：${method}`),{code:'METHOD_NOT_FOUND',rpcCode:-32601});
  }
}
async function handle(line){
  let request;try{request=JSON.parse(line);}catch{write(rpcError(null,-32700,'JSON 解析失败','PARSE_ERROR'));return;}
  if(request?.jsonrpc!=='2.0'||typeof request.method!=='string'){write(rpcError(request?.id,-32600,'无效的 JSON-RPC 请求','INVALID_REQUEST'));return;}
  try{const result=await dispatch(request.method,request.params||{});if(request.id!==undefined)write({jsonrpc:'2.0',id:request.id,result});if(closing)setImmediate(()=>process.exit(0));}
  catch(error){if(request.id!==undefined)write(rpcError(request.id,Number(error.rpcCode)||-32000,error.message||'引擎错误',error.code||'ENGINE_ERROR',error.data||{}));}
}
let commandChain=Promise.resolve();
readline.createInterface({input:process.stdin,crlfDelay:Infinity,terminal:false}).on('line',line=>{if(line.trim())commandChain=commandChain.then(()=>handle(line));}).on('close',()=>{commandChain=commandChain.then(async()=>{try{await service?.shutdown();}catch{}if(!closing)process.exit(0);});});
process.on('uncaughtException',error=>process.stderr.write(`[LumaAutoMix] ${error.stack||error}\n`));
process.on('unhandledRejection',error=>process.stderr.write(`[LumaAutoMix] ${error?.stack||error}\n`));
