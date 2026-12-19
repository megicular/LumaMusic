'use strict';

const automixHostScript=document.currentScript?.src||document.baseURI;
const automixWorkletUrl=new URL('../../../node_modules/@luma/automix-engine/dist/browser/transition-clock-worklet.js',automixHostScript).href;
const automixPlanner=window.LumaAutomix?.AutomixEngine?new window.LumaAutomix.AutomixEngine():null;
const automixPolicy=window.LumaAutomixPolicy;
const AUTOMIX_PREPARE_LEAD_SECONDS=120;
const AUTOMIX_NATIVE_ARM_LEAD_SECONDS=45;
const automix={serial:0,preparing:false,prewarming:false,starting:false,promoting:false,promotionPromise:null,planned:null,prepared:null,active:false,nativeActive:false,precisionTimer:0,outgoing:null,plan:null,protectionArmed:false,lastError:'',lastStatus:'',analysisCache:new Map(),analysisRequests:new Set(),idleHandle:0,visualIdleHandle:0,executor:null,timer:0,incomingTimer:0,clockNode:null,clockTimer:0,rateWriteCount:0,nativeRecoveryKey:'',nativeRecoveryCount:0,nativeRecoveryTimer:0,nativeCancellation:null,display:null};

function updateMixUi(label=''){
  if(!automix.active)clearDominantDisplay(true);
  const button=$('#mix-btn');if(!button)return;button.classList.toggle('active',state.mixEnabled);button.classList.toggle('is-mixing',automix.active);$('#player')?.classList.toggle('automix-transition',automix.active);button.setAttribute('aria-pressed',String(state.mixEnabled));button.title=label||`智能过渡：${state.mixEnabled?`开启 · 前后 ${state.mixWindow} 秒搜索`:'关闭'}`;
  window.liquidGlass?.setTransitionActive?.(automix.active);window.luma?.memory?.setActivity?.({transition:automix.active,automix:automix.active||automix.preparing||automix.prewarming});
  syncAudioCacheActivePaths();
  if(automix.active)startEnergy();
  window.handoffVisual?.setOutgoing(automix.active&&!automix.display?automix.prepared?.recipe:null,automix.prepared?.visualRhythm?.outgoing);
}
function visualTrackQuality(prepared){
  return prepared.prepared?.playbackQuality?`${prepared.track.quality} → ${prepared.prepared.playbackQuality}`:prepared.track.quality;
}
function clearDominantDisplay(restore=false){
  const display=automix.display;
  if(!display)return null;
  automix.display=null;
  if(restore){setNowPlaying(currentTrack(),display.previousQuality);updateProgress();}
  return display;
}
function presentDominantTrack(prepared,position,duration){
  if(!automix.active||!prepared||automix.prepared!==prepared||!Number.isFinite(position)||!Number.isFinite(duration)||duration<=0||position<0)return false;
  const prior=automix.display;
  if(prior&&prior.prepared!==prepared)return false;
  if(prior){
    prior.position=Math.max(prior.position,position);prior.duration=duration;prior.updatedAt=performance.now();
    updateProgress();return true;
  }
  automix.display={prepared,position,duration,updatedAt:performance.now(),
    previousQuality:prepared.displayQualityBefore||$('#quality-badge').textContent};
  const label=prepared.recipe.kind==='crossfade'?'淡入淡出':'智能过渡';
  setNowPlaying(prepared.track,`${visualTrackQuality(prepared)} · ${label}`,{recipe:prepared.recipe,position,rhythm:prepared.visualRhythm?.incoming,live:true});
  updateProgress();return true;
}
function updateWebDominantDisplay(){
  const prepared=automix.prepared,deck=automix.executor?.prepared;
  if(!automix.active||prepared?.native||!prepared||!deck?.incomingStarted||deck.incoming!==prepared.audio||deck.incoming.paused)return;
  const shown=automix.display;
  if(shown&&performance.now()-shown.updatedAt<90)return;
  const out=Number(deck.outGraph?.gain?.gain?.value),incoming=Number(deck.inGraph?.gain?.gain?.value);
  if(!shown&&(!Number.isFinite(out)||!(incoming>.02&&incoming>=out*1.06)))return;
  presentDominantTrack(prepared,deck.incoming.currentTime,deck.incoming.duration);
}
function automixNextIndex(){if(!state.queue.length||state.current<0)return-1;if(state.playMode==='single')return state.current;if(state.queue.length<2)return-1;return(state.current+1)%state.queue.length;}
function waitForAudio(media){return new Promise((resolve,reject)=>{let done=false;const timer=setTimeout(()=>finish(new Error('下一首加载超时')),12000),cleanup=()=>{clearTimeout(timer);media.removeEventListener('loadedmetadata',ready);media.removeEventListener('canplay',ready);media.removeEventListener('error',failed);},finish=error=>{if(done)return;done=true;cleanup();error?reject(error):resolve(media);},ready=()=>media.readyState>=1&&finish(),failed=()=>finish(new Error('下一首无法预载'));media.addEventListener('loadedmetadata',ready);media.addEventListener('canplay',ready);media.addEventListener('error',failed);if(media.readyState>=1)ready();});}
function disposeMixAudio(media){if(!media||media===audio)return;resetPlaybackRate(media);try{media.pause();media.removeAttribute('src');media.load();}catch{}const graph=audioGraphs.get(media);if(graph){try{graph.source.disconnect();graph.gain.disconnect();}catch{}audioGraphs.delete(media);}}
function resetPlaybackRate(media){if(window.LumaAutoMixWeb?.resetPlaybackRate)return window.LumaAutoMixWeb.resetPlaybackRate(media);if(!media)return;try{media.defaultPlaybackRate=1;media.playbackRate=1;for(const property of['preservesPitch','webkitPreservesPitch','mozPreservesPitch'])if(property in media)media[property]=true;}catch{}}
function resetGraphGainNow(graph){if(!graph?.gain||!audioContext)return;const param=graph.gain.gain,now=audioContext.currentTime;try{param.cancelScheduledValues(now);param.setValueAtTime(1,now);}catch{param.value=1;}}
function trackAudioFormat(track){return window.LumaAutoMixEngine?.trackFormat?.(track)||{sampleRate:Number(track?.sampleRate)||0,bitsPerSample:Number(track?.bitsPerSample)||0};}
function transitionFormatMismatch(current,next){return window.LumaAutoMixEngine?.detectFormatMismatch?.(current,next)||{mismatch:false,outgoing:trackAudioFormat(current),incoming:trackAudioFormat(next)};}
function syncExecutorDiagnostics(){const executor=automix.executor;automix.timer=executor?.timer||0;automix.incomingTimer=executor?.incomingTimer||0;automix.clockNode=executor?.clockNode||null;automix.clockTimer=executor?.clockTimer||0;automix.rateWriteCount=executor?.rateWriteCount||0;if(!automix.nativeActive)automix.active=!!executor?.active;}
function onExecutorEvent(event){syncExecutorDiagnostics();if(event.type==='transition-start'){automix.active=true;automix.lastStatus='active';updateMixUi(event.recipe?.description||event.recipe?.label);}else if(event.type==='transition-progress'){automix.rateWriteCount=automix.executor?.rateWriteCount||0;updateWebDominantDisplay();}else if(event.type==='cancelled'){automix.active=false;updateMixUi();}else if(event.type==='error'){automix.lastError=event.error?.message||String(event.error||'执行器错误');}}
function getAutomixExecutor(){
  if(automix.executor)return automix.executor;const Executor=window.LumaAutoMixWeb?.WebAudioTransitionExecutor;if(!Executor)throw new Error('Luma AutoMix Web Audio 执行器未加载');
  automix.executor=new Executor({getAudioContext:()=>audioContext,getMasterLimiter:()=>masterLimiter,ensureAudioGraph,workletUrl:automixWorkletUrl,onEvent:onExecutorEvent,disposeIncoming:disposeMixAudio,onHandoff:completeAutomixHandoff});return automix.executor;
}
function analysisCacheKey(track,purpose='transition'){return track?`${purpose}|${track.id}|${track.filePath}|${track.duration||0}`:'';}
function cacheAutomixAnalysis(key,result){if(automix.analysisCache.has(key))automix.analysisCache.delete(key);automix.analysisCache.set(key,result);while(automix.analysisCache.size>8)automix.analysisCache.delete(automix.analysisCache.keys().next().value);}
async function analyzeAutomixTrack(track,durationHint,requestId,purpose='transition'){
  if(!track||!window.luma?.automix)return null;const key=analysisCacheKey(track,purpose),cached=automix.analysisCache.get(key);if(cached){automix.analysisCache.delete(key);automix.analysisCache.set(key,cached);return cached;}
  automix.analysisRequests.add(requestId);try{const options={...(automixPolicy?.analysisOptions(track,state.dsdMode)||{allowDsd:track.isDsd&&state.dsdMode==='shared'}),purpose};const result=await luma.automix.analyze(track.filePath,durationHint||track.duration||0,requestId,options);if(result?.ok){if(purpose==='visual'){const map=cacheVisualBeatMap(track.id,result.map),compact={ok:true,map,cached:result.cached};cacheAutomixAnalysis(key,compact);return compact;}cacheAutomixAnalysis(key,result);return result;}return result;}finally{automix.analysisRequests.delete(requestId);}
}
function cancelAnalysisRequests(){for(const requestId of automix.analysisRequests)void luma?.automix?.cancel?.(requestId);automix.analysisRequests.clear();}
function cancelIdleAnalysis(){if(!automix.idleHandle)return;if('cancelIdleCallback'in window)cancelIdleCallback(automix.idleHandle);else clearTimeout(automix.idleHandle);automix.idleHandle=0;}
function cancelScheduledVisualAnalysis(){if(!automix.visualIdleHandle)return;clearTimeout(automix.visualIdleHandle);automix.visualIdleHandle=0;}
function scheduleVisualBeatAnalysis(track,token){cancelScheduledVisualAnalysis();if(!track)return;automix.visualIdleHandle=setTimeout(()=>{automix.visualIdleHandle=0;void analyzeVisualTrack(track,token);},2200);}
function ensureVisualBeatAnalysis(track,token){cancelScheduledVisualAnalysis();return analyzeVisualTrack(track,token);}
function scheduleAutomixPreanalysis(){
  cancelIdleAnalysis();if(!state.mixEnabled||!state.queue.length)return;const serial=automix.serial,candidates=[];
  const current=currentTrack();if(current&&(automixPolicy?.supportsTrack(current,state.dsdMode)??(!current.isDsd||state.dsdMode==='shared'))&&!automix.analysisCache.has(analysisCacheKey(current)))candidates.push(current);
  for(let offset=1;offset<=Math.min(3,state.queue.length);offset++){const track=state.queue[(state.current+offset)%state.queue.length];if(!track||candidates.some(item=>item.id===track.id)||!(automixPolicy?.supportsTrack(track,state.dsdMode)??(!track.isDsd||state.dsdMode==='shared'))||automix.analysisCache.has(analysisCacheKey(track)))continue;candidates.push(track);}
  const run=async()=>{automix.idleHandle=0;for(const track of candidates){if(serial!==automix.serial||!state.mixEnabled)break;await analyzeAutomixTrack(track,track.duration||0,`idle-${serial}-${track.id}`);}};automix.idleHandle='requestIdleCallback'in window?requestIdleCallback(()=>void run(),{timeout:1800}):setTimeout(()=>void run(),700);
}
function clearNativeCancellation(requestId=''){
  const pending=automix.nativeCancellation;if(!pending||(requestId&&pending.requestId!==requestId))return false;clearTimeout(pending.timer);automix.nativeCancellation=null;return true;
}
function rememberNativeCancellation(prepared,reason){
  if(!prepared?.native||!prepared.requestId)return;clearNativeCancellation();const pending={requestId:prepared.requestId,currentId:prepared.currentId,playRequest:state.playRequest,prepared,reason,timer:0};pending.timer=setTimeout(()=>{if(automix.nativeCancellation===pending)automix.nativeCancellation=null;},6000);automix.nativeCancellation=pending;
}
function cancelAutomix(reason='cancelled'){
  automix.serial++;if(automix.precisionTimer)clearInterval(automix.precisionTimer);automix.precisionTimer=0;if(automix.nativeRecoveryTimer)clearTimeout(automix.nativeRecoveryTimer);automix.nativeRecoveryTimer=0;cancelAnalysisRequests();cancelIdleAnalysis();cancelScheduledVisualAnalysis();const prepared=automix.prepared;if(state.pcmActive&&(prepared?.native||automix.nativeActive)){rememberNativeCancellation(prepared,reason);void luma?.pcm?.command?.('cancel-transition');}try{automix.executor?.cancel(reason);}catch{}if(prepared?.audio&&prepared.audio!==audio&&prepared.audio!==automix.executor?.prepared?.incoming)disposeMixAudio(prepared.audio);if(automix.outgoing)resetPlaybackRate(automix.outgoing);automix.preparing=false;automix.prewarming=false;automix.starting=false;automix.promoting=false;automix.promotionPromise=null;automix.planned=null;automix.prepared=null;automix.active=false;automix.nativeActive=false;automix.outgoing=null;automix.plan=null;automix.protectionArmed=false;if(state.pcmActive&&!prepared?.native)discardPrewarmedAutomixAudio();syncExecutorDiagnostics();updateMixUi();return reason;
}
function queueNativeAutomixRecovery(reason='missed-start'){
  const prepared=automix.prepared;if(!state.mixEnabled||!state.pcmActive||!prepared?.native||prepared.currentId!==currentTrack()?.id)return false;
  const key=`${prepared.currentId}>${prepared.track?.id||''}`;if(automix.nativeRecoveryKey!==key){automix.nativeRecoveryKey=key;automix.nativeRecoveryCount=0;}automix.nativeRecoveryCount++;
  const retry=automix.nativeRecoveryCount<=2;automix.serial++;cancelAnalysisRequests();cancelIdleAnalysis();automix.preparing=false;automix.prewarming=false;automix.planned=null;automix.prepared=null;automix.plan=null;automix.active=false;automix.nativeActive=false;automix.lastError=String(reason||'Native AutoMix start was missed');automix.lastStatus=retry?'recovering-native':'failed-native-recovery';void luma?.pcm?.command?.('cancel-transition');updateMixUi(retry?'智能过渡':'淡入淡出');
  if(automix.nativeRecoveryTimer)clearTimeout(automix.nativeRecoveryTimer);if(retry)automix.nativeRecoveryTimer=setTimeout(()=>{automix.nativeRecoveryTimer=0;void prepareAutomix();},120);return true;
}
function watchNativeAutomixStart(event){
  const prepared=automix.prepared,startAt=Number(prepared?.recipe?.startAt),position=Number(event?.position);if(event?.event!=='progress'||!prepared?.native||automix.nativeActive||prepared.currentId!==currentTrack()?.id||!Number.isFinite(startAt)||!Number.isFinite(position))return false;if(event.transitionActive===true||position<startAt+.35){prepared.missedStartSince=0;return false;}const now=performance.now();if(now-(Number(prepared.nativeArmedAt)||0)<900)return false;if(!prepared.missedStartSince){prepared.missedStartSince=now;return false;}if(now-prepared.missedStartSince<700)return false;
  return queueNativeAutomixRecovery(`Native transition did not start at ${startAt.toFixed(3)}s (position ${position.toFixed(3)}s)`);
}
function cacheTransitionResult(result,current,nextTrack){if(result.maps?.outgoing)cacheAutomixAnalysis(analysisCacheKey(current),{ok:true,map:result.maps.outgoing,profile:result.profiles?.outgoing,cached:result.cache?.outgoing});if(result.maps?.incoming)cacheAutomixAnalysis(analysisCacheKey(nextTrack),{ok:true,map:result.maps.incoming,profile:result.profiles?.incoming,cached:result.cache?.incoming});}
async function materializeAutomixPlan(planned=automix.planned){
  if(!planned||planned.currentId!==currentTrack()?.id||!state.mixEnabled)return null;const{serial,current,index,nextTrack,result}=planned,source=result.preparedSource||{},recipe=result.recipe;let incoming=null;
  try{incoming=new Audio();incoming.preload='auto';incoming.volume=audio.volume;incoming.muted=audio.muted;resetPlaybackRate(incoming);bindAudioEvents(incoming);incoming.src=source.url||nextTrack.url;incoming.load();await waitForAudio(incoming);if(serial!==automix.serial||currentTrack()?.id!==current.id||!state.mixEnabled){disposeMixAudio(incoming);return null;}const executorPrepared=await getAutomixExecutor().prepare({outgoing:audio,incoming,recipe});if(!executorPrepared||serial!==automix.serial||currentTrack()?.id!==current.id||!state.mixEnabled){automix.executor?.cancel('stale-prepare');disposeMixAudio(incoming);return null;}automix.prepared={currentId:current.id,index,track:nextTrack,audio:incoming,prepared:source,recipe,plan:recipe.plan,formatTransition:recipe.formatTransition,clockPreloaded:executorPrepared.clockPreloaded,decoderPrimed:executorPrepared.decoderPrimed,profiles:{current:result.profiles?.outgoing,next:result.profiles?.incoming},visualRhythm:window.LumaHandoffRhythm?.createTransitionRhythm(result,recipe)};automix.planned=null;automix.plan=recipe.plan;automix.lastStatus='prepared';syncExecutorDiagnostics();updateMixUi(recipe.description||recipe.label);return automix.prepared;}catch(error){if(incoming)disposeMixAudio(incoming);automix.lastError=error?.message||String(error);automix.lastStatus='failed';automix.planned=null;automix.executor?.cancel('prepare-failed');console.warn('AutoMix materialize failed',error);if(state.pcmActive)discardPrewarmedAutomixAudio();updateMixUi('淡入淡出');return null;}
}
async function armNativeAutomixPlan(planned=automix.planned){
  if(!planned||planned.currentId!==currentTrack()?.id||!state.pcmActive||!window.luma?.pcm?.transition)return null;
  clearNativeCancellation();
  const{serial,current,index,nextTrack,result,recipe}=planned,source=result.preparedSource||{};let requestId=`native-${serial}-${current.id}-${nextTrack.id}`,nativeSource=source;
  const prepared={native:true,requestId,currentId:current.id,index,track:nextTrack,prepared:nativeSource,recipe,plan:recipe.plan,formatTransition:recipe.formatTransition,profiles:{current:result.profiles?.outgoing,next:result.profiles?.incoming},visualRhythm:window.LumaHandoffRhythm?.createTransitionRhythm(result,recipe),nativeArmedAt:0,missedStartSince:0};
  automix.prepared=prepared;automix.planned=null;automix.plan=recipe.plan;automix.lastStatus='arming-native';updateMixUi(recipe.description||recipe.label);
  const arm=()=>luma.pcm.transition({requestId,recipeVersion:recipe.recipeVersion,executorContractVersion:recipe.executorContractVersion,incomingId:nextTrack.id,incomingPath:nativeSource.filePath||nextTrack.filePath,kind:recipe.kind,startAt:recipe.startAt,duration:recipe.duration,incomingDelay:recipe.incomingDelay,incomingDuration:recipe.incomingDuration,introOffset:recipe.introOffset,playbackRate:recipe.playbackRate,outgoingPlaybackRate:recipe.outgoingPlaybackRate,maxPlaybackRateShift:recipe.maxPlaybackRateShift,rateEnvelope:recipe.rateEnvelope,curves:recipe.curves,limiter:recipe.limiter,pitchPreservation:recipe.pitchPreservation});
  let reply=await arm();
  if(!reply?.ok&&(reply?.code==='NATIVE_SOURCE_INVALID'||reply?.code==='NATIVE_ARM_FAILED')&&prepared===automix.prepared&&serial===automix.serial&&currentTrack()?.id===current.id&&state.mixEnabled){const compatible=await luma.prepare(nextTrack.filePath,true);if(compatible?.ok){nativeSource=compatible;requestId+=`-compat`;prepared.requestId=requestId;prepared.prepared=compatible;automix.lastStatus='arming-native-compat';reply=await arm();}}
  if(serial!==automix.serial||prepared!==automix.prepared||currentTrack()?.id!==current.id||!state.mixEnabled){automix.lastStatus='stale-native-arm';automix.lastError=`Native arm became stale (serial ${serial}/${automix.serial}, prepared ${prepared===automix.prepared}, track ${currentTrack()?.id===current.id}, enabled ${state.mixEnabled}, reply ${reply?.ok})`;if(reply?.ok)void luma.pcm.command('cancel-transition');return null;}
  if(!reply?.ok){automix.prepared=null;automix.plan=null;automix.lastStatus='failed';automix.lastError=reply?.error||'Native AutoMix prepare failed';updateMixUi('淡入淡出');return null;}
  prepared.nativeArmedAt=performance.now();prepared.missedStartSince=0;automix.lastStatus='prepared-native';automix.lastError='';updateMixUi(recipe.description||recipe.label);return prepared;
}
async function prepareAutomix(){
  const current=currentTrack();if(!state.mixEnabled||state.pcmPromoting||state.pcmHandoffPending||automix.preparing||automix.prewarming||automix.prepared||automix.active||state.fallbackInFlight)return automix.planned||null;if(automix.planned)return automix.planned;const index=automixNextIndex(),nextTrack=state.queue[index],durationValue=state.pcmActive?Number(state.pcmDuration):Number(audio.duration),positionValue=state.pcmActive?estimatedPcmPosition():Number(audio.currentTime);if(index<0||!current||!nextTrack||state.dsdActive||!Number.isFinite(durationValue)||durationValue<12||(durationValue-positionValue>AUTOMIX_PREPARE_LEAD_SECONDS&&!window.__lumaForceWebAudioQa&&!window.__lumaForceAutomixWindowQa))return null;
  if(!(automixPolicy?.canPrepare({current,next:nextTrack,dsdMode:state.dsdMode,dsdActive:state.dsdActive,dsdShared:state.dsdShared})??true))return null;
  const serial=++automix.serial,requestId=`prepare-${serial}`;automix.preparing=true;automix.lastError='';automix.lastStatus='preparing';automix.analysisRequests.add(requestId);updateMixUi('智能过渡');
  try{
    const result=await luma.automix.prepareTransition({requestId,outgoing:{...current,duration:durationValue},incoming:nextTrack,dsdMode:state.dsdMode,dsdActive:state.dsdActive,dsdShared:state.dsdShared});if(serial!==automix.serial||currentTrack()?.id!==current.id||!state.mixEnabled)return null;if(!result?.ok)throw new Error(result?.error||result?.unsupported||'下一首智能过渡准备失败');cacheTransitionResult(result,current,nextTrack);const planned={serial,currentId:current.id,current,index,nextTrack,result,recipe:result.recipe,plan:result.recipe.plan};automix.planned=planned;automix.plan=result.recipe.plan;automix.lastStatus='planned';updateMixUi(result.recipe.description||result.recipe.label);scheduleAutomixPreanalysis();if(state.pcmActive){if(durationValue-positionValue<=AUTOMIX_NATIVE_ARM_LEAD_SECONDS)return await armNativeAutomixPlan(planned);return planned;}return await materializeAutomixPlan(planned);
  }catch(error){automix.lastError=error?.message||String(error);automix.lastStatus='failed';console.warn('AutoMix prepare failed',error);automix.executor?.cancel('prepare-failed');updateMixUi('淡入淡出');return null;}finally{automix.analysisRequests.delete(requestId);if(serial===automix.serial)automix.preparing=false;window.luma?.memory?.setActivity?.({automix:automix.active||automix.preparing||automix.prewarming});}
}
async function prewarmAutomixTransition(){
  const planned=automix.planned;if(!planned||automix.prewarming||automix.prepared||automix.active)return automix.prepared||planned;
  if(state.pcmActive){
    const remaining=(Number(state.pcmDuration)||0)-estimatedPcmPosition();
    if(!Number.isFinite(remaining)||remaining>AUTOMIX_NATIVE_ARM_LEAD_SECONDS)return planned;
    automix.prewarming=true;try{return await armNativeAutomixPlan(planned);}finally{automix.prewarming=false;window.luma?.memory?.setActivity?.({automix:automix.active||automix.preparing});}
  }
  automix.prewarming=true;const serial=automix.serial;
  try{if(!await prewarmNativePcmForAutomix())return null;if(serial!==automix.serial||planned!==automix.planned||!state.mixEnabled){discardPrewarmedAutomixAudio();return null;}return await materializeAutomixPlan(planned);}finally{automix.prewarming=false;}
}
async function startAutomix(prepared=automix.prepared){
  if(!prepared||automix.active||automix.starting||prepared.currentId!==currentTrack()?.id)return false;automix.starting=true;automix.outgoing=audio;automix.plan=prepared.plan;try{if(automix.promotionPromise&&!await automix.promotionPromise)return false;if(state.pcmActive&&!await activatePrewarmedAutomixAudio())return false;const started=await getAutomixExecutor().start();syncExecutorDiagnostics();if(!started||!automix.executor?.active)return false;automix.active=true;const label=prepared.recipe.kind==='crossfade'?'淡入淡出':'智能过渡';$('#quality-badge').textContent=`${currentTrack()?.quality||'音频'} · ${label}`;updateMixUi(prepared.recipe.description||label);window.liquidGlass?.burst(1);return true;}catch(error){console.warn('AutoMix start failed',error);cancelAutomix('start-failed');return false;}finally{automix.starting=false;}
}
function completeAutomixHandoff(executorPrepared){
  const prepared=automix.prepared;if(!prepared||prepared.audio!==executorPrepared.incoming)return false;const continued=clearDominantDisplay()?.prepared===prepared;if(automix.precisionTimer)clearInterval(automix.precisionTimer);automix.precisionTimer=0;const outgoing=executorPrepared.outgoing,incoming=executorPrepared.incoming,outGraph=audioGraphs.get(outgoing),continuationPosition=window.LumaPlaybackContinuity?.resolveContinuationPosition(incoming.currentTime,prepared.recipe?.introOffset)??Math.max(Number(incoming.currentTime)||0,Number(prepared.recipe?.introOffset)||0);resetPlaybackRate(outgoing);try{outgoing.pause();outgoing.removeAttribute('src');outgoing.load();if(outGraph){outGraph.source.disconnect();outGraph.gain.disconnect();audioGraphs.delete(outgoing);}}catch{}resetPlaybackRate(incoming);audio=incoming;state.current=prepared.index;state.selectedId=prepared.track.id;state.currentConverted=!!prepared.prepared.converted;state.fallbackInFlight=false;state.dsdActive=false;state.dsdShared=!!(prepared.track.isDsd&&state.dsdMode==='shared');state.pcmActive=false;state.pcmPaused=false;state.pcmHandoffPending=true;state.pcmSourcePath=prepared.prepared.filePath||prepared.track.filePath;state.pcmSourceUrl=prepared.prepared.url||prepared.track.url;automix.active=false;automix.prepared=null;automix.outgoing=null;automix.plan=null;automix.protectionArmed=false;syncExecutorDiagnostics();const quality=prepared.prepared.playbackQuality?`${prepared.track.quality} → ${prepared.prepared.playbackQuality}`:prepared.track.quality;visualAnalysisToken++;currentVisualBeatMap=getVisualBeatMap(prepared.track.id);syncVisualBeatCursor(continuationPosition);setNowPlaying(prepared.track,quality,{recipe:prepared.recipe,position:continuationPosition,rhythm:prepared.visualRhythm?.incoming,continued});updateMediaMetadata(prepared.track);render();renderQueue();updateProgress();setPlayIcon(!audio.paused);startEnergy();updateMixUi();scheduleAutomixPreanalysis();setTimeout(async()=>{try{await demoteWebAudioToNative('automix',continuationPosition);}finally{state.pcmHandoffPending=false;const durationValue=state.pcmActive?Number(state.pcmDuration):Number(audio.duration),positionValue=state.pcmActive?estimatedPcmPosition():Number(audio.currentTime);if(state.mixEnabled&&Number.isFinite(durationValue)&&durationValue-positionValue<=72)void prepareAutomix();}},700);return true;
}
function completeNativeAutomixHandoff(event,preparedOverride=null){
  const prepared=preparedOverride||automix.prepared;if(!prepared?.native||prepared.requestId!==event.requestId)return false;const continued=clearDominantDisplay()?.prepared===prepared;clearNativeCancellation(prepared.requestId);
  if(automix.precisionTimer)clearInterval(automix.precisionTimer);automix.precisionTimer=0;
  const queueIndex=state.queue.findIndex(track=>track.id===prepared.track.id);state.current=queueIndex>=0?queueIndex:prepared.index;state.selectedId=prepared.track.id;state.currentConverted=!!prepared.prepared.converted;state.fallbackInFlight=false;state.dsdActive=false;state.dsdShared=!!(prepared.track.isDsd&&state.dsdMode==='shared');state.pcmActive=true;state.pcmPaused=false;state.pcmPosition=Math.max(0,Number(event.position)||Number(prepared.recipe?.introOffset)||0);state.pcmDuration=Math.max(state.pcmPosition,Number(event.duration)||Number(prepared.track.duration)||0);state.pcmProgressAt=performance.now();state.pcmSourcePath=prepared.prepared.filePath||prepared.track.filePath;state.pcmSourceUrl=prepared.prepared.url||prepared.track.url;state.pcmHandoffPending=false;
  automix.active=false;automix.nativeActive=false;automix.prepared=null;automix.planned=null;automix.outgoing=null;automix.plan=null;automix.protectionArmed=false;automix.lastStatus='handoff-native';syncExecutorDiagnostics();
  const quality=prepared.prepared.playbackQuality?`${prepared.track.quality} → ${prepared.prepared.playbackQuality}`:prepared.track.quality;visualAnalysisToken++;currentVisualBeatMap=getVisualBeatMap(prepared.track.id);syncVisualBeatCursor(state.pcmPosition);setNowPlaying(prepared.track,quality,{recipe:prepared.recipe,position:state.pcmPosition,rhythm:prepared.visualRhythm?.incoming,continued});updateMediaMetadata(prepared.track);render();renderQueue();updateProgress();setPlayIcon(true);startEnergy();updateMixUi();scheduleAutomixPreanalysis();
  if(state.mixEnabled&&state.pcmDuration-state.pcmPosition<=72)setTimeout(()=>void prepareAutomix(),120);return true;
}
function handleNativeAutomixEvent(event){
  if(!event)return false;const prepared=automix.prepared;
  if(event.event==='transition-start'&&prepared?.native&&prepared.requestId===event.requestId){automix.nativeRecoveryKey='';automix.nativeRecoveryCount=0;automix.nativeActive=true;automix.active=true;automix.lastStatus='active-native';prepared.displayQualityBefore=$('#quality-badge').textContent;const label=prepared.recipe.kind==='crossfade'?'淡入淡出':'智能过渡';$('#quality-badge').textContent=`${currentTrack()?.quality||'音频'} · ${label}`;updateMixUi(prepared.recipe.description||label);window.liquidGlass?.burst(1);return true;}
  if(event.event==='transition-display'){
    if(prepared?.native&&prepared.requestId===event.requestId&&automix.nativeActive)presentDominantTrack(prepared,Number(event.position),Number(event.duration));
    return true;
  }
  if(event.event==='handoff'){
    if(prepared?.native)return completeNativeAutomixHandoff(event);
    const pending=automix.nativeCancellation;
    if(pending&&pending.requestId===event.requestId&&pending.playRequest===state.playRequest&&currentTrack()?.id===pending.currentId&&pending.prepared?.track?.id===event.incomingId)return completeNativeAutomixHandoff(event,pending.prepared);
    return false;
  }
  if(event.event==='transition-error'&&prepared?.native&&(!event.requestId||prepared.requestId===event.requestId)){automix.lastError=event.message||'Native AutoMix failed';if(event.phase==='arm'&&String(automix.lastStatus).startsWith('arming-native'))return true;return queueNativeAutomixRecovery(`${event.phase||'runtime'}: ${automix.lastError}`);}
  if(event.event==='transition-cancelled'){clearNativeCancellation(event.requestId);if(automix.nativeActive){automix.active=false;automix.nativeActive=false;automix.prepared=null;automix.plan=null;updateMixUi();return true;}}
  return false;
}
function finishAutomix(){const result=automix.executor?.finish()||false;syncExecutorDiagnostics();return result;}
function maybeAutomix(){
  if(!state.mixEnabled||state.pcmPromoting||state.pcmHandoffPending||automix.active||state.dsdActive||state.dsdShared&&state.dsdMode!=='shared'||audio.paused||!Number.isFinite(audio.duration)||audio.duration<=0)return;const remaining=audio.duration-audio.currentTime;if(remaining<=72&&!automix.planned&&!automix.prepared&&!automix.preparing)void prepareAutomix();const prepared=automix.prepared,recipe=prepared?.recipe,precisionThreshold=Math.max(24,(Number(recipe?.duration)||0)+1);if(prepared&&prepared.currentId===currentTrack()?.id&&!automix.protectionArmed&&audio.currentTime>=recipe.startAt-.35&&audio.currentTime<recipe.startAt){automix.executor?.armProtection();automix.protectionArmed=true;}if(prepared&&prepared.currentId===currentTrack()?.id&&state.pcmActive&&!automix.promoting&&audio.currentTime>=recipe.startAt-.2&&audio.currentTime<recipe.startAt){automix.promoting=true;automix.promotionPromise=activatePrewarmedAutomixAudio().finally(()=>{automix.promoting=false;});}if(prepared&&prepared.currentId===currentTrack()?.id&&audio.currentTime>=recipe.startAt&&remaining>.12)void startAutomix(prepared);if(remaining<=precisionThreshold&&!automix.precisionTimer)automix.precisionTimer=setInterval(maybeAutomix,50);if(remaining>precisionThreshold&&automix.precisionTimer){clearInterval(automix.precisionTimer);automix.precisionTimer=0;}
}
