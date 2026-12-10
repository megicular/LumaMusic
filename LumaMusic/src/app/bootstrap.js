const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
window.addEventListener('unhandledrejection',event=>{if(/Failed to construct ['"]URL['"]|Invalid URL/i.test(String(event.reason?.message||event.reason||'')))event.preventDefault();});
const state = {
  tracks:[], roots:[], visible:[], queue:[], queueSource:[], current:-1, view:'all', albumFilter:'', albumArtistFilter:null, artistFilter:'',
  search:'', loading:false, selectedId:'', playRequest:0, currentConverted:false, fallbackInFlight:false,
  virtualStart:-1, virtualEnd:-1, enriching:false, dsdActive:false, dsdPaused:false,
  dsdPosition:0, dsdDuration:0, dsdSeekPreview:null, dsdTransport:'', dsdDriver:'', dsdMode:'exclusive', dsdShared:false,
  audioSeekPreview:null, pcmActive:false,pcmPaused:false,pcmPosition:0,pcmDuration:0,pcmProgressAt:0,pcmPromoting:false,pcmHandoffPending:false,pcmSourceUrl:'',pcmSourcePath:'',pcmPromotionProbe:null,pcmHandoffProbe:null,
  libraryView:'all', playMode:'loop', mixEnabled:true, mixWindow:20, mixRateLimit:.15, mixConfig:{beatmatchConfidencePercent:62,phraseBlendConfidencePercent:38,maxTempoGapPercent:32,fallbackDurationSeconds:8,vocalProtectionPercent:100,formatMismatchHeadroomPercent:82,analysisCacheLimitMb:512}, stageDamping:.68, controlsAutoHide:true,
};
let audio = new Audio();
audio.preload = 'metadata';
let toastTimer, settingsAutomixTimer, settingsAutomixPersistTimer, automixPendingPatch={}, progressDragging=false, audioContext, analyser, beatAnalyser, analyserData, analyserTimeData, beatData, beatTimeData, silentBeatGain, masterLimiter, energyRaf=0, energyTimer=0, stageControlsTimer=0, lastEnergyFrame=0, locateRequestSerial=0, panelReturnFocus=null;
let mediaSessionAnchor=null,mediaSessionAnchorUrl='';
const audioGraphs=new WeakMap();
const beatEngine=window.TheAudioBeatEngine?.BeatEngine?new window.TheAudioBeatEngine.BeatEngine():null;
const visualBeatMaps=new Map();
let currentVisualBeatMap=null,visualBeatCursor=0,visualAnalysisToken=0;
let stageCoverPreload=null,stageCoverPending='',stageCoverAspect=1,stageReturnSnapshot=null;
function createSilentWavUrl(){
  const sampleRate=8000,sampleCount=sampleRate,dataSize=sampleCount*2,buffer=new ArrayBuffer(44+dataSize),view=new DataView(buffer),text=(offset,value)=>{for(let index=0;index<value.length;index++)view.setUint8(offset+index,value.charCodeAt(index));};
  text(0,'RIFF');view.setUint32(4,36+dataSize,true);text(8,'WAVE');text(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,sampleRate,true);view.setUint32(28,sampleRate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);text(36,'data');view.setUint32(40,dataSize,true);
  return URL.createObjectURL(new Blob([buffer],{type:'audio/wav'}));
}
async function ensureMediaSessionAnchor(){
  if(!('mediaSession'in navigator))return false;
  if(!mediaSessionAnchor){
    mediaSessionAnchorUrl=createSilentWavUrl();mediaSessionAnchor=new Audio(mediaSessionAnchorUrl);mediaSessionAnchor.loop=true;mediaSessionAnchor.preload='auto';mediaSessionAnchor.setAttribute('playsinline','');
  }
  if(mediaSessionAnchor.paused){try{await mediaSessionAnchor.play();}catch(error){console.warn('Media session anchor unavailable',error);return false;}}
  return !mediaSessionAnchor.paused;
}
function releaseMediaSessionAnchor(){
  if(!mediaSessionAnchor)return;
  try{mediaSessionAnchor.pause();mediaSessionAnchor.removeAttribute('src');mediaSessionAnchor.load();}catch{}
  mediaSessionAnchor=null;if(mediaSessionAnchorUrl){URL.revokeObjectURL(mediaSessionAnchorUrl);mediaSessionAnchorUrl='';}
}
function esc(value) { return String(value ?? '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c])); }
function duration(seconds) { const n=Math.max(0,Number(seconds)||0); return `${Math.floor(n/60)}:${String(Math.floor(n%60)).padStart(2,'0')}`; }
function toast(message, tone='') { const el=$('#toast'); el.textContent=message; el.dataset.tone=tone; el.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('show'),2100); }
function coverUrl(track,size=384) {
  const value=String(track?.cover||'');if(!value)return '';
  if(/^luma:\/\/cover\/[a-f0-9]{64}(?:\?|$)/i.test(value))return `${value.split('?')[0]}?size=${[96,384,1024].includes(Number(size))?Number(size):384}`;
  return value;
}
function coverStyle(track,size=384) { const value=coverUrl(track,size);return value ? `style="background-image:url('${value.replace(/'/g,'%27')}')"` : ''; }
function coverLazyAttrs(track,size=96){const value=coverUrl(track,size);return value?`data-cover-url="${esc(value)}"`:'';}
function coverInner(track) { return track?.cover ? '' : '<svg viewBox="0 0 24 24"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>'; }
function preloadStageCover(value=stageCoverPending){
  if(!value){stageCoverPreload=null;stageCoverAspect=1;return null;}
  if(stageCoverPreload?._lumaSource===value)return stageCoverPreload;
  const preload=new Image();preload.decoding='async';preload._lumaSource=value;
  preload.addEventListener('load',()=>{if(stageCoverPending!==value||!preload.naturalWidth||!preload.naturalHeight)return;
    stageCoverAspect=preload.naturalWidth/preload.naturalHeight;
    // Sample once, only when requested. A tainted image keeps the neutral fallback.
    const swatch=document.createElement('canvas');swatch.width=swatch.height=8;
    try{
      const ctx=swatch.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(preload,0,0,8,8);const pixels=ctx.getImageData(0,0,8,8).data;
      const totals=[0,0,0];let weight=0;
      for(let i=0;i<pixels.length;i+=4){
        const w=(pixels[i+3]/255)*(.3+(Math.max(pixels[i],pixels[i+1],pixels[i+2])-Math.min(pixels[i],pixels[i+1],pixels[i+2]))/255);
        for(let j=0;j<3;j++)totals[j]+=pixels[i+j]*w;
        weight+=w;
      }
      if(weight)$('#visual-stage').style.setProperty('--stage-tint',totals.map(n=>Math.round(n/weight)).join(','));
    }catch{}finally{swatch.width=swatch.height=0;}},{once:true});
  preload.addEventListener('error',()=>{if(stageCoverPending===value)stageCoverAspect=1;},{once:true});
  preload.src=value;preload.decode?.().catch(()=>{});stageCoverPreload=preload;return preload;
}
const lazyCoverObserver='IntersectionObserver'in window?new IntersectionObserver(entries=>{
  for(const entry of entries){const el=entry.target,url=el.dataset.coverUrl;if(!url)continue;if(entry.isIntersecting){clearTimeout(el._coverReleaseTimer);if(el.dataset.coverLoaded!==url){el.style.backgroundImage=`url("${url.replace(/"/g,'%22')}")`;el.dataset.coverLoaded=url;}}else{clearTimeout(el._coverReleaseTimer);el._coverReleaseTimer=setTimeout(()=>{if(!el.isConnected||!el.matches(':hover')){el.style.backgroundImage='';delete el.dataset.coverLoaded;}},350);}}
},{root:null,rootMargin:'35% 0px',threshold:0}):null;
function observeLazyCovers(root=document){root.querySelectorAll?.('[data-cover-url]').forEach(el=>{if(lazyCoverObserver)lazyCoverObserver.observe(el);else{el.style.backgroundImage=`url("${el.dataset.coverUrl}")`;el.dataset.coverLoaded=el.dataset.coverUrl;}});}
function releaseCoverReferences(root,forget=false){root?.querySelectorAll?.('[data-cover-url]').forEach(el=>{clearTimeout(el._coverReleaseTimer);el.style.backgroundImage='';delete el.dataset.coverLoaded;if(forget)lazyCoverObserver?.unobserve(el);});}
function currentTrack() { return state.queue[state.current] || null; }
let lastActiveAudioCachePaths='';
function syncAudioCacheActivePaths(){
  const paths=[state.pcmSourcePath,automix?.prepared?.prepared?.filePath,automix?.planned?.result?.preparedSource?.filePath].filter(Boolean),signature=JSON.stringify(paths);
  if(signature===lastActiveAudioCachePaths)return;
  lastActiveAudioCachePaths=signature;window.luma?.audioCache?.setActivePaths?.(paths);
}
function installPlaybackQueue(track,queue){
  if(Array.isArray(queue)){
    state.queueSource=queue.slice();
    state.queue=state.playMode==='shuffle'&&window.LumaShuffleOrder?window.LumaShuffleOrder.create(state.queueSource,track?.id):state.queueSource.slice();
  }
  state.current=state.queue.findIndex(item=>item.id===track?.id);
  if(state.current<0){state.queue=[track];state.queueSource=[track];state.current=0;}
}
function rebuildQueueForMode(mode,previous){
  const track=currentTrack();if(!track||mode===previous)return;
  if(mode==='shuffle'){
    if(!state.queueSource.length)state.queueSource=state.queue.slice();
    state.queue=window.LumaShuffleOrder?window.LumaShuffleOrder.create(state.queueSource,track.id):[track,...state.queueSource.filter(item=>item.id!==track.id)];state.current=0;
  }else if(previous==='shuffle'&&state.queueSource.length){
    state.queue=state.queueSource.slice();state.current=state.queue.findIndex(item=>item.id===track.id);if(state.current<0){state.queue.unshift(track);state.current=0;}
  }
  renderQueue();
}
function updateMediaMetadata(track){
  if(!track||!('mediaSession'in navigator))return;
  try{navigator.mediaSession.metadata=new MediaMetadata({title:track.title,artist:track.artist,album:track.album});}catch(error){console.warn('Media metadata unavailable',error);}
}
function updateMediaPlaybackState(playing){if(!('mediaSession'in navigator))return;try{navigator.mediaSession.playbackState=playing?'playing':'paused';}catch{}}
function setPlayIcon(playing) {
  $('#play-icon').innerHTML=playing?'<path d="M8 6h3v12H8zM14 6h3v12h-3z"/>':'<path d="m8 5 11 7-11 7z"/>';
  $('#play').setAttribute('aria-label',playing?'暂停':'播放');
  updateMediaPlaybackState(playing);
  if(playing)void ensureMediaSessionAnchor();
  window.liquidGlass?.setPlaybackActive?.(!!playing);window.luma?.memory?.setActivity?.({playing:!!playing});
  syncAudioCacheActivePaths();
}
function setNowPlaying(track, quality=track?.quality||'—') {
  $('#now-title').textContent=track?.title||'尚未播放'; $('#now-artist').textContent=track?.artist||'从音乐库选择一首歌'; $('#quality-badge').textContent=quality;
  const playerCover=coverUrl(track,96),stageCover=coverUrl(track,1024);
  $('#now-cover').style.backgroundImage=playerCover?`url("${playerCover}")`:''; $('#now-cover').innerHTML=coverInner(track);
  if(stageCoverPending!==stageCover){
    stageCoverPending=stageCover;stageCoverPreload=null;stageCoverAspect=1;
    $('#visual-stage').style.removeProperty('--stage-tint');
  }
  if(stageCover&&document.body.classList.contains('stage-active'))preloadStageCover(stageCover);
  document.documentElement.style.setProperty('--cover-image',playerCover?`url("${playerCover}")`:'linear-gradient(115deg,rgba(var(--accent-rgb),.18),rgba(95,117,255,.09))');
  $('#locate-current-btn').disabled=!track;
  $('#now-cover').disabled=!track;
  const stageEmpty=$('#stage-empty'),stageBackdrop=$('#stage-backdrop');stageEmpty.classList.toggle('hidden',!!track?.cover);
  stageBackdrop.style.backgroundImage=document.body.classList.contains('stage-active')&&stageCover?`url("${stageCover}")`:'';window.stageVisual?.setCover(stageCover);
}
async function ensureAudioGraph(media=audio) {
  try {
    const Ctx=window.AudioContext||window.webkitAudioContext; if(!Ctx)return null;
    if(!audioContext){
      audioContext=new Ctx({latencyHint:'playback'});
      analyser=audioContext.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=.58;
      beatAnalyser=audioContext.createAnalyser();beatAnalyser.fftSize=2048;beatAnalyser.smoothingTimeConstant=.10;
      analyserData=new Uint8Array(analyser.frequencyBinCount);analyserTimeData=new Uint8Array(analyser.fftSize);beatData=new Uint8Array(beatAnalyser.frequencyBinCount);beatTimeData=new Uint8Array(beatAnalyser.fftSize);
      masterLimiter=audioContext.createDynamicsCompressor();masterLimiter.threshold.value=0;masterLimiter.knee.value=0;masterLimiter.ratio.value=1;masterLimiter.attack.value=.002;masterLimiter.release.value=.12;
      analyser.connect(masterLimiter);masterLimiter.connect(audioContext.destination);silentBeatGain=audioContext.createGain();silentBeatGain.gain.value=0;beatAnalyser.connect(silentBeatGain);silentBeatGain.connect(audioContext.destination);
    }
    if(audioContext.state==='suspended')await audioContext.resume();
    if(!audioGraphs.has(media)){const source=audioContext.createMediaElementSource(media),gain=audioContext.createGain();source.connect(gain);gain.connect(analyser);gain.connect(beatAnalyser);audioGraphs.set(media,{source,gain});}
    return audioGraphs.get(media);
  } catch(error){console.warn('Audio visual analyser unavailable',error);}
  return null;
}
function compactVisualBeatMap(map){if(!map?.pulseBeats?.length)return null;return{pulseBeats:map.pulseBeats.map(beat=>({time:Number(beat?.time)||0,strength:Math.max(0,Math.min(1,Number(beat?.strength??beat?.confidence??beat?.salience??.82)))}))};}
function cacheVisualBeatMap(trackId,map){map=compactVisualBeatMap(map);if(!trackId||!map)return null;if(visualBeatMaps.has(trackId))visualBeatMaps.delete(trackId);visualBeatMaps.set(trackId,map);while(visualBeatMaps.size>4)visualBeatMaps.delete(visualBeatMaps.keys().next().value);return map;}
function getVisualBeatMap(trackId){const value=visualBeatMaps.get(trackId);if(value){visualBeatMaps.delete(trackId);visualBeatMaps.set(trackId,value);}return value||null;}
function installVisualBeatMap(trackId,map){map=cacheVisualBeatMap(trackId,map);if(!trackId||!map)return;if(currentTrack()?.id===trackId){currentVisualBeatMap=map;syncVisualBeatCursor(state.pcmActive?state.pcmPosition:(audio.currentTime||0));}}
function syncVisualBeatCursor(time=0){
  const beats=currentVisualBeatMap?.pulseBeats||[];let lo=0,hi=beats.length;while(lo<hi){const mid=(lo+hi)>>1;if(Number(beats[mid]?.time)<time-.08)lo=mid+1;else hi=mid;}visualBeatCursor=lo;beatEngine?.reset(time);
}
function takeScheduledVisualBeat(time){
  const beats=currentVisualBeatMap?.pulseBeats||[];while(visualBeatCursor<beats.length&&Number(beats[visualBeatCursor]?.time)<time-.12)visualBeatCursor++;
  const beat=beats[visualBeatCursor];if(beat&&Number(beat.time)<=time+.035){visualBeatCursor++;return beat;}return null;
}
async function analyzeVisualTrack(track,token=visualAnalysisToken){
  if(!track||track.isDsd&&state.dsdMode!=='shared'||!window.luma?.automix)return null;const cached=getVisualBeatMap(track.id);if(cached){installVisualBeatMap(track.id,cached);return cached;}
  try{const result=await analyzeAutomixTrack(track,track.duration||audio.duration||0,`visual-${token}-${track.id}`,'visual');if(result?.map){const map=cacheVisualBeatMap(track.id,result.map);if(token===visualAnalysisToken&&currentTrack()?.id===track.id)installVisualBeatMap(track.id,map);return map;}}catch(error){console.warn('Beat-map analysis unavailable',error);}return null;
}
function pumpEnergy(now=performance.now()){
  energyRaf=0;let frame={energy:state.dsdActive?.18:((audio.paused&&!state.pcmActive)?.03:.12),bass:state.dsdActive?.16:.03,mid:.02,treble:.02,beat:0,onset:false};
  const dt=Math.max(.001,Math.min(.08,lastEnergyFrame?(now-lastEnergyFrame)/1000:.016));lastEnergyFrame=now;
  if(analyser&&beatAnalyser&&analyserData&&!audio.paused){
    analyser.getByteFrequencyData(analyserData);analyser.getByteTimeDomainData(analyserTimeData);beatAnalyser.getByteFrequencyData(beatData);beatAnalyser.getByteTimeDomainData(beatTimeData);
    const scheduledBeat=takeScheduledVisualBeat(audio.currentTime||0);
    frame=beatEngine?.process({frequencyData:beatData,timeData:beatTimeData,mainFrequencyData:analyserData,mainTimeData:analyserTimeData,sampleRate:audioContext.sampleRate,fftSize:beatAnalyser.fftSize,time:audio.currentTime||0,dt,scheduledBeat})||frame;
  }else if(state.pcmActive&&!state.pcmPaused){
    const scheduledBeat=takeScheduledVisualBeat(state.pcmPosition||0),strength=Math.max(0,Math.min(1,Number(scheduledBeat?.strength??scheduledBeat?.confidence??scheduledBeat?.salience??.82)));
    frame={energy:scheduledBeat?.18+strength*.34:.115,bass:scheduledBeat?.16+strength*.48:.035,mid:scheduledBeat?.08+strength*.18:.022,treble:scheduledBeat?.05+strength*.10:.018,beat:scheduledBeat?strength:0,onset:!!scheduledBeat};
  }
  window.liquidGlass?.setEnergy(frame.energy);if(window.stageVisual?.setAudioFrame)window.stageVisual.setAudioFrame(frame);else window.stageVisual?.setEnergy(frame.energy);scheduleEnergyFrame();
}
function energyFrameRate(){if(automix?.active)return 60;return 24;}
function scheduleEnergyFrame(immediate=false){clearTimeout(energyTimer);energyTimer=0;if(audio.paused&&!state.dsdActive&&!state.pcmActive)return;const fps=energyFrameRate();if(!fps)return;energyTimer=setTimeout(()=>{energyTimer=0;if(!energyRaf)energyRaf=requestAnimationFrame(pumpEnergy);},immediate?0:Math.max(0,1000/fps-2));}
function startEnergy(){scheduleEnergyFrame(true);}

async function playTrack(track,queue=null,options={}) {
  if(!track||state.loading)return false;
  cancelAutomix('track-change');
  resetGraphGainNow(audioGraphs.get(audio));
  const request=++state.playRequest;
  let playbackStep='初始化';
  installPlaybackQueue(track,queue);
  state.selectedId=track.id; state.fallbackInFlight=track.isDsd||!!options.forceTranscode; state.currentConverted=false;state.audioSeekPreview=null;state.dsdSeekPreview=null;
  void ensureMediaSessionAnchor();
  const visualToken=++visualAnalysisToken;currentVisualBeatMap=getVisualBeatMap(track.id);syncVisualBeatCursor(Number(options.resumeAt)||0);
  setNowPlaying(track,options.forceTranscode?'兼容解码中…':track.quality);updateMediaMetadata(track);render(); renderQueue(); window.liquidGlass?.burst(.85);
  try {
    if(track.isDsd){
      audio.pause();audio.removeAttribute('src');audio.load();
      await luma?.pcm?.command?.('stop');
      if(request!==state.playRequest)return false;
      state.pcmActive=false;state.pcmPaused=false;state.pcmPosition=0;state.pcmDuration=0;state.pcmProgressAt=0;state.pcmHandoffPending=false;state.pcmSourceUrl='';state.pcmSourcePath='';
      const exclusive=state.dsdMode==='exclusive';
      state.dsdActive=false;state.dsdShared=false;state.dsdPosition=0;state.dsdDuration=track.duration||0;setBitstreamMode(exclusive);
      $('#quality-badge').textContent=exclusive?'正在建立 DSD 位流…':'正在准备共享兼容播放…';
      playbackStep='DSD 输出';const result=await luma?.dsd?.play(track.filePath,Number(options.resumeAt)||0);
      if(request!==state.playRequest)return false;
      if(!result?.ok)throw new Error(result?.error||'无法建立 DSD 位流');
      if(result.shared){
        state.fallbackInFlight=false;state.currentConverted=!!result.converted;state.dsdShared=true;state.dsdActive=false;setBitstreamMode(false);
        state.pcmSourcePath=result.filePath||'';state.pcmSourceUrl=result.url||'';syncAudioCacheActivePaths();
        $('#quality-badge').textContent=`${track.quality} → ${result.playbackQuality||'PCM'} · 共享`;
        if(result.fallbackFromExclusive)toast(result.fallbackReason==='no-asio-driver'?'未检测到 ASIO 驱动，已改用共享兼容播放':'DSD 位流输出不可用，已改用共享兼容播放');
        audio.src=result.url;const resumeAt=Math.max(0,Number(options.resumeAt)||0);if(resumeAt)audio.addEventListener('loadedmetadata',()=>{try{audio.currentTime=Math.min(resumeAt,audio.duration||resumeAt);}catch{}},{once:true});
        playbackStep='共享 DSD 加载';audio.load();playbackStep='共享 DSD 播放';await audio.play();if(request!==state.playRequest){audio.pause();return false;}
        updateMediaMetadata(track);scheduleVisualBeatAnalysis(track,visualToken);
        render();if(state.mixEnabled)scheduleAutomixPreanalysis();return true;
      }
      state.fallbackInFlight=false;state.dsdActive=true;state.dsdPaused=false;state.dsdTransport=result.transport||'DSD 位流';
      state.dsdDuration=Number(result.duration)||track.duration||0;state.dsdPosition=Number(result.position)||0;
      $('#quality-badge').textContent=`${track.quality} · ${state.dsdTransport}`;setPlayIcon(true);render();updateProgress();
      updateMediaMetadata(track);
      return true;
    }
    if(state.dsdActive||currentTrack()?.isDsd)await luma?.dsd?.command('stop');
    state.dsdActive=false;state.dsdShared=false;state.dsdPaused=false;state.pcmActive=false;state.pcmPaused=false;setBitstreamMode(false);
    let prepared={ok:true,url:track.url,converted:false,playbackQuality:null};
    if(window.luma&&(track.needsTranscode||options.forceTranscode)){
      const message=options.forceTranscode?'正在切换兼容解码…':'正在准备无损播放…';
      $('#quality-badge').textContent=message; toast(message);playbackStep='兼容解码';prepared=await luma.prepare(track.filePath,!!options.forceTranscode);
    }
    if(request!==state.playRequest)return false;
    if(!prepared?.ok)throw new Error(prepared?.error||'无法播放此文件');
    state.currentConverted=!!prepared.converted; state.fallbackInFlight=true;
    $('#quality-badge').textContent=prepared.playbackQuality?`${track.quality} → ${prepared.playbackQuality}`:track.quality;
    if(window.luma?.pcm&&!options.forceWebAudio&&!window.__lumaForceWebAudioQa){
      audio.pause();audio.removeAttribute('src');audio.load();let native=await luma.pcm.play(prepared.filePath||track.filePath,Number(options.resumeAt)||0,audio.muted?0:audio.volume);
      if(request!==state.playRequest)return false;
      if(!native?.ok&&!prepared.converted){const compatible=await luma.prepare(track.filePath,true);if(compatible?.ok){prepared=compatible;state.currentConverted=true;$('#quality-badge').textContent=`${track.quality} → ${compatible.playbackQuality||'FLAC · 24-bit'}`;native=await luma.pcm.play(compatible.filePath,Number(options.resumeAt)||0,audio.muted?0:audio.volume);}}
      if(request!==state.playRequest)return false;
      if(native?.ok){state.fallbackInFlight=false;state.pcmActive=true;state.pcmPaused=false;state.pcmPosition=Number(native.position)||Number(options.resumeAt)||0;state.pcmDuration=Number(native.duration)||track.duration||0;state.pcmProgressAt=performance.now();state.pcmSourceUrl=prepared.url||track.url;state.pcmSourcePath=prepared.filePath||track.filePath;if(audioContext&&!document.body.classList.contains('stage-active')&&!automix.active&&!automix.prepared)await releaseWebAudioRuntime();setPlayIcon(true);updateProgress();updateMediaMetadata(track);scheduleVisualBeatAnalysis(track,visualToken);render();startEnergy();if(state.mixEnabled)scheduleAutomixPreanalysis();return true;}
      console.warn('Native PCM unavailable, using Chromium audio:',native?.error||'unknown error');
    }
    state.pcmActive=false;state.pcmPaused=false;await luma?.pcm?.command?.('stop');
    state.pcmSourcePath=prepared.filePath||track.filePath;state.pcmSourceUrl=prepared.url||track.url;syncAudioCacheActivePaths();
    audio.pause();resetPlaybackRate(audio);audio.removeAttribute('src');audio.load();playbackStep='设置媒体地址';audio.src=prepared.url;
    if(options.resumeAt){const resumeAt=Math.max(0,Number(options.resumeAt)||0);audio.addEventListener('loadedmetadata',()=>{try{audio.currentTime=Math.min(resumeAt,audio.duration||resumeAt);}catch{}},{once:true});}
    playbackStep='加载媒体';audio.load();
    if(state.mixEnabled)await ensureAudioGraph(audio);
    playbackStep='开始播放';await audio.play();state.fallbackInFlight=false;
    if(request!==state.playRequest){audio.pause();return false;}
    updateMediaMetadata(track);scheduleVisualBeatAnalysis(track,visualToken);
    render();if(state.mixEnabled)scheduleAutomixPreanalysis();return true;
  }catch(error){
    if(request!==state.playRequest)return false;
    if(error?.name==='AbortError'){state.fallbackInFlight=false;return false;}
    console.error(`${playbackStep}: ${error?.stack||error}`); state.fallbackInFlight=false;
    if(track.isDsd){state.dsdActive=false;state.dsdShared=false;state.dsdPaused=false;setBitstreamMode(false);luma?.dsd?.command('stop');}
    setPlayIcon(false); render(); toast(error.message||'播放失败','error'); return false;
  }
}
async function promoteNativePcm(reason='automix'){
  if(!state.pcmActive||state.pcmPromoting)return !state.pcmActive;const track=currentTrack();if(!track)return false;state.pcmPromoting=true;
  const requestedPosition=state.pcmPosition,targetVolume=audio.volume,wasMuted=audio.muted,source=state.pcmSourceUrl||track.url;
  try{
    audio.pause();audio.removeAttribute('src');audio.load();audio.preload='auto';audio.volume=0;audio.muted=false;audio.src=source;audio.load();await waitForAudio(audio);let loadedPosition=Math.max(requestedPosition,state.pcmPosition);await seekMediaPosition(audio,loadedPosition);if(reason==='stage'||reason.startsWith('automix'))await ensureAudioGraph(audio);await audio.play();loadedPosition=Math.max(loadedPosition,state.pcmPosition);if(loadedPosition-audio.currentTime>.05)await seekMediaPosition(audio,loadedPosition);for(let step=1;step<=5;step++){const blend=step/5;audio.volume=wasMuted?0:targetVolume*blend;await luma?.pcm?.command?.('volume',wasMuted?0:targetVolume*(1-blend));await new Promise(resolve=>setTimeout(resolve,12));}await luma?.pcm?.command?.('stop');state.pcmActive=false;state.pcmPaused=false;state.pcmPosition=0;state.pcmDuration=0;audio.volume=targetVolume;audio.muted=wasMuted;
    setPlayIcon(true);syncVisualBeatCursor(audio.currentTime||0);updateProgress();if(reason.startsWith('automix'))void prepareAutomix();return true;
  }catch(error){console.warn('Native PCM handoff failed',error);try{audio.pause();audio.removeAttribute('src');audio.load();}catch{}audio.volume=targetVolume;audio.muted=wasMuted;await luma?.pcm?.command?.('volume',wasMuted?0:targetVolume);return false;}finally{state.pcmPromoting=false;}
}
function estimatedPcmPosition(){if(!state.pcmActive)return Number(state.pcmPosition)||0;const elapsed=state.pcmPaused?0:Math.max(0,(performance.now()-(Number(state.pcmProgressAt)||performance.now()))/1000);return Math.min(Number(state.pcmDuration)||Infinity,(Number(state.pcmPosition)||0)+elapsed);}
async function prewarmNativePcmForAutomix(){
  if(!state.pcmActive||state.pcmPromoting||!currentTrack())return false;state.pcmPromoting=true;const source=state.pcmSourceUrl||currentTrack().url;
  try{audio.pause();audio.removeAttribute('src');audio.load();audio.preload='auto';audio.src=source;audio.load();await waitForAudio(audio);await seekMediaPosition(audio,estimatedPcmPosition());const graph=await ensureAudioGraph(audio);if(!graph){discardPrewarmedAutomixAudio();return false;}resetGraphGainNow(graph);graph.gain.gain.value=0;await audio.play();const latest=estimatedPcmPosition();if(Math.abs(audio.currentTime-latest)>.04)await seekMediaPosition(audio,latest);return true;}catch(error){console.warn('AutoMix silent prewarm failed',error);discardPrewarmedAutomixAudio();return false;}finally{state.pcmPromoting=false;}
}
async function activatePrewarmedAutomixAudio(){
  if(!state.pcmActive)return true;if(state.pcmPromoting||!audio.src||audio.paused)return false;state.pcmPromoting=true;const graph=audioGraphs.get(audio),targetVolume=audio.volume,muted=audio.muted;
  try{if(!graph)return false;const startedAt=performance.now(),beforeNative=estimatedPcmPosition(),beforeWeb=Number(audio.currentTime)||0;let sought=false;if(Math.abs(beforeWeb-beforeNative)>.04){sought=true;await seekMediaPosition(audio,estimatedPcmPosition());}const alignedNative=estimatedPcmPosition(),alignedWeb=Number(audio.currentTime)||0;state.pcmPromotionProbe={beforeNative,beforeWeb,sought,alignmentDrift:alignedWeb-alignedNative,alignmentMs:performance.now()-startedAt,overlap:false};for(let step=2;step>=0;step--){await luma?.pcm?.command?.('volume',muted?0:targetVolume*(step/2));if(step)await new Promise(resolve=>setTimeout(resolve,1));}await luma?.pcm?.command?.('stop');const gain=graph.gain.gain,now=audioContext?.currentTime||0;try{gain.cancelScheduledValues(now);gain.setValueAtTime(0,now);gain.linearRampToValueAtTime(1,now+.006);}catch{gain.value=1;}await new Promise(resolve=>setTimeout(resolve,7));state.pcmActive=false;state.pcmPaused=false;state.pcmPosition=0;state.pcmDuration=0;state.pcmProgressAt=0;graph.gain.gain.value=1;setPlayIcon(true);syncVisualBeatCursor(audio.currentTime||0);updateProgress();return true;}catch(error){console.warn('AutoMix live handoff failed',error);try{if(graph?.gain?.gain)graph.gain.gain.value=0;}catch{}await luma?.pcm?.command?.('volume',muted?0:targetVolume);return false;}finally{state.pcmPromoting=false;}
}
function discardPrewarmedAutomixAudio(){
  if(!state.pcmActive||!audio.src)return;const previous=audio,graph=audioGraphs.get(previous);try{previous.pause();previous.removeAttribute('src');previous.load();graph?.source?.disconnect();graph?.gain?.disconnect();audioGraphs.delete(previous);}catch{}const replacement=new Audio();replacement.preload='metadata';replacement.volume=previous.volume;replacement.muted=previous.muted;bindAudioEvents(replacement);audio=replacement;
}
function seekMediaPosition(media,position,timeout=1800){
  const target=Math.min(Math.max(0,Number(position)||0),Math.max(0,(media.duration||position)-.02));if(Math.abs((Number(media.currentTime)||0)-target)<.04)return Promise.resolve(target);
  return new Promise(resolve=>{let settled=false;const finish=()=>{if(settled)return;settled=true;clearTimeout(timer);media.removeEventListener('seeked',finish);resolve(Number(media.currentTime)||target);},timer=setTimeout(finish,timeout);media.addEventListener('seeked',finish,{once:true});try{media.currentTime=target;}catch{finish();}});
}
function waitForPcmPosition(position,tolerance=.3,timeout=1800){
  const target=Math.max(0,Number(position)||0);return new Promise(resolve=>{let settled=false,off=()=>{};const finish=value=>{if(settled)return;settled=true;clearTimeout(timer);off();resolve(value);},timer=setTimeout(()=>finish(null),timeout);off=window.luma?.pcm?.onEvent?.(event=>{if(event?.event!=='progress')return;const actual=Number(event.position);if(event.clock==='wasapi-device'&&Number.isFinite(actual)&&actual>=target-tolerance&&actual<=target+2)finish({...event,position:actual});})||off;});
}
async function releaseWebAudioRuntime(){
  if(typeof automix!=='undefined'&&(automix.active||automix.starting||automix.preparing||automix.prewarming||automix.promoting||automix.executor?.active||automix.executor?.prepared||automix.prepared&&!automix.prepared.native))return false;
  const previous=audio,graph=audioGraphs.get(previous),context=audioContext;try{if(graph){graph.source.disconnect();graph.gain.disconnect();audioGraphs.delete(previous);}analyser?.disconnect();beatAnalyser?.disconnect();silentBeatGain?.disconnect();masterLimiter?.disconnect();}catch{}
  try{automix.executor?.cancel?.('native-idle');}catch{}automix.executor=null;syncExecutorDiagnostics();try{previous.pause();previous.removeAttribute('src');previous.load();}catch{}
  if(context)try{await context.close();}catch{}audioContext=null;analyser=null;beatAnalyser=null;analyserData=null;analyserTimeData=null;beatData=null;beatTimeData=null;silentBeatGain=null;masterLimiter=null;lastEnergyFrame=0;
  const replacement=new Audio();replacement.preload='metadata';replacement.volume=previous.volume;replacement.muted=previous.muted;bindAudioEvents(replacement);audio=replacement;
  return true;
}
async function demoteWebAudioToNative(reason='idle',minimumPosition=0){
  const webAudioTransition=!!(automix.executor?.active||automix.executor?.prepared||automix.prepared&&!automix.prepared.native);
  if((state.mixEnabled&&reason!=='automix')||state.pcmActive||state.pcmPromoting||state.dsdActive||automix.active||automix.starting||automix.preparing||automix.prewarming||automix.promoting||webAudioTransition||document.body.classList.contains('stage-active')||!audio.src||audio.paused)return false;
  const track=currentTrack();if(!track||track.isDsd||!window.luma?.pcm)return false;const continuity=window.LumaPlaybackContinuity,position=continuity?.resolveContinuationPosition(audio.currentTime,minimumPosition)??Math.max(Number(audio.currentTime)||0,Number(minimumPosition)||0),durationValue=Number(audio.duration)||track.duration||0;if(reason==='automix'&&durationValue-position<=80)return false;
  state.pcmPromoting=true;const activeMedia=audio,activeTrackId=track.id,targetVolume=audio.volume,muted=audio.muted,sourcePath=state.pcmSourcePath||track.filePath,sourceUrl=state.pcmSourceUrl||audio.src,graph=audioGraphs.get(audio);
  try{
    let outputLead=Number.isFinite(state.pcmOutputLead)?state.pcmOutputLead:.18,native=null,confirmed=null,nativePosition=NaN,livePosition=NaN,drift=NaN,startPosition=position;const attempts=[];
    for(let attempt=0;attempt<3;attempt++){
      native=await luma.pcm.play(sourcePath,Number(audio.currentTime)||position,0,{deferred:true});if(!native?.ok||native.seekBeforeInit!==true)return false;
      if(audio!==activeMedia||currentTrack()?.id!==activeTrackId||audio.paused){await luma.pcm.command('stop');return false;}
      const liveStart=continuity?.resolveContinuationPosition(audio.currentTime,minimumPosition)??Math.max(Number(audio.currentTime)||0,Number(minimumPosition)||0);startPosition=liveStart+outputLead;const progress=waitForPcmPosition(startPosition,.3,1800);await luma.pcm.command('start',startPosition);confirmed=await progress;nativePosition=Number(confirmed?.position);livePosition=Number(audio.currentTime)||position;drift=nativePosition-livePosition;attempts.push({outputLead,startPosition,nativePosition,livePosition,drift,seekBeforeInit:true});
      const correctedLead=Math.max(0,Math.min(.5,outputLead-drift));if(confirmed&&Math.abs(drift)<=.018){state.pcmOutputLead=correctedLead;break;}if(attempt<2&&confirmed){state.pcmOutputLead=correctedLead;outputLead=correctedLead;await luma.pcm.command('stop');continue;}break;
    }
    const safeStart=!!confirmed&&Math.abs(drift)<=.03;state.pcmHandoffProbe={reason,clock:confirmed?.clock,clockFrequency:confirmed?.clockFrequency,outputLead,startPosition,nativePosition,livePosition,drift,attempts,safeStart,overlap:false,seekBeforeInit:true};if(!safeStart){console.warn('Native handoff rejected unsafe device-clock position',state.pcmHandoffProbe);await luma.pcm.command('stop');return false;}
    const gain=graph?.gain?.gain,now=audioContext?.currentTime||0;if(gain)try{gain.cancelScheduledValues(now);gain.setValueAtTime(gain.value,now);gain.linearRampToValueAtTime(0,now+.006);}catch{gain.value=0;}await new Promise(resolve=>setTimeout(resolve,7));for(let step=1;step<=2;step++){await luma.pcm.command('volume',muted?0:targetVolume*(step/2));await new Promise(resolve=>setTimeout(resolve,1));}
    if(automix.active||automix.starting||automix.preparing||automix.prewarming||automix.promoting||automix.executor?.active||automix.executor?.prepared||automix.prepared&&!automix.prepared.native){if(gain)try{gain.value=1;}catch{}await luma.pcm.command('stop');return false;}state.pcmActive=true;state.pcmPaused=false;state.pcmPosition=nativePosition;state.pcmDuration=Number(native.duration)||durationValue;state.pcmProgressAt=performance.now();state.pcmSourcePath=sourcePath;state.pcmSourceUrl=sourceUrl;const released=await releaseWebAudioRuntime();if(!released){state.pcmActive=false;await luma.pcm.command('stop');if(gain)try{gain.value=1;}catch{}return false;}await luma.pcm.command('volume',muted?0:targetVolume);setPlayIcon(true);updateProgress();startEnergy();return true;
  }catch(error){console.warn('Native idle handoff failed',error);try{if(graph?.gain?.gain)graph.gain.gain.value=1;}catch{}await luma?.pcm?.command?.('stop');return false;}finally{state.pcmPromoting=false;}
}
function handlePcmEvent(event){
  if(!event)return;if(typeof handleNativeAutomixEvent==='function'&&handleNativeAutomixEvent(event))return;if(event.event==='progress'&&state.pcmActive){state.pcmPosition=Number(event.position)||0;state.pcmDuration=Number(event.duration)||state.pcmDuration;state.pcmProgressAt=performance.now();updateProgress();const remaining=state.pcmDuration-state.pcmPosition,recovering=typeof watchNativeAutomixStart==='function'&&watchNativeAutomixStart(event);if(!recovering&&!automix.nativeRecoveryTimer&&state.mixEnabled&&remaining<=120){if(!automix.planned&&!automix.prepared&&!automix.preparing)void prepareAutomix();else if(automix.planned&&!automix.prepared&&remaining<=45)void prewarmAutomixTransition();}}
  else if(event.event==='seeked'&&state.pcmActive){state.pcmPosition=Math.max(0,Number(event.position)||0);state.pcmDuration=Number(event.duration)||state.pcmDuration;state.pcmProgressAt=performance.now();syncVisualBeatCursor(state.pcmPosition);updateProgress();if(state.mixEnabled&&state.pcmDuration-state.pcmPosition<=120)setTimeout(async()=>{await prepareAutomix();void prewarmAutomixTransition();},80);}
  else if(event.event==='ended'&&state.pcmActive){state.pcmActive=false;state.pcmPaused=false;setPlayIcon(false);advanceAfterEnd();}
  else if((event.event==='error'||event.event==='playback-stopped')&&state.pcmActive){state.pcmActive=false;state.pcmPaused=false;state.fallbackInFlight=false;setPlayIcon(false);toast(event.message||'原生播放已停止','error');}
}
function next(delta=1){if(!state.queue.length)return;const index=(state.current+delta+state.queue.length)%state.queue.length;playTrack(state.queue[index]);}
function previousOrRestart(){
  if(!state.queue.length)return;const position=state.dsdActive?state.dsdPosition:state.pcmActive?state.pcmPosition:(Number(audio.currentTime)||0);
  if(position<=3){next(-1);return;}
  if(automix.active||automix.prepared||automix.planned||automix.prewarming)cancelAutomix('restart-current');state.audioSeekPreview=null;state.dsdSeekPreview=null;
  if(state.dsdActive){const track=currentTrack();state.dsdActive=false;state.dsdPaused=false;setBitstreamMode(false);if(track)void playTrack(track,null,{resumeAt:0});}
  else if(state.pcmActive){state.pcmPosition=0;luma?.pcm?.command('seek',0);updateProgress();}
  else{try{audio.currentTime=0;}catch(error){console.warn('Restart failed',error);}syncVisualBeatCursor(0);updateProgress();}
  if(state.mixEnabled)setTimeout(()=>void prepareAutomix(),450);
}
function advanceAfterEnd(){if(state.playMode==='single'){playTrack(currentTrack());return;}next(1);}
function seekFromPointer(event,commit=false){
  const total=state.dsdActive?state.dsdDuration:state.pcmActive?state.pcmDuration:audio.duration;if(!total)return;
  const rect=$('#progress').getBoundingClientRect(),pointer=event?.clientX;
  const position=Number.isFinite(pointer)&&rect.width>0?((pointer-rect.left)/rect.width)*total:(state.dsdActive?state.dsdSeekPreview:state.audioSeekPreview);
  if(Number.isFinite(position))seekToPosition(position,commit);
}
function seekToPosition(value,commit=false){
  const total=state.dsdActive?state.dsdDuration:state.pcmActive?state.pcmDuration:audio.duration;
  if(!Number.isFinite(total)||total<=0)return;
  const position=Math.max(0,Math.min(Math.max(0,total-.01),value));
  if(state.dsdActive){state.dsdSeekPreview=position;if(commit){const track=currentTrack();state.dsdPosition=position;state.dsdSeekPreview=null;state.dsdActive=false;state.dsdPaused=false;setBitstreamMode(false);if(track)void playTrack(track,null,{resumeAt:position});}}
  else if(state.pcmActive){state.audioSeekPreview=position;if(commit){state.pcmPosition=position;state.pcmProgressAt=performance.now();state.audioSeekPreview=null;syncVisualBeatCursor(position);luma?.pcm?.command('seek',position);}}
  else{state.audioSeekPreview=position;if(commit){try{audio.currentTime=Math.min(Math.max(0,position),Math.max(0,total-.01));}catch(error){console.warn('Seek failed',error);} }}updateProgress();
}
function updateProgress(){
  const isDsd=state.dsdActive,isPcm=state.pcmActive,total=isDsd?state.dsdDuration:isPcm?state.pcmDuration:audio.duration,current=isDsd?(state.dsdSeekPreview??state.dsdPosition):isPcm?(state.audioSeekPreview??state.pcmPosition):(state.audioSeekPreview??audio.currentTime);
  const enabled=Number.isFinite(total)&&total>0,ratio=enabled?Math.max(0,Math.min(1,(Number(current)||0)/total)):0;
  const pct=`${ratio*100}%`,time=`${duration(current)} / ${duration(total)}`,progress=$('#progress');
  $('#progress-fill').style.width=pct;$('#progress-knob').style.left=pct;
  if($('#time').textContent!==time){
    $('#time').textContent=time;progress.setAttribute('aria-valuetext',time);
  }
  progress.tabIndex=enabled?0:-1;progress.setAttribute('aria-disabled',String(!enabled));
  progress.setAttribute('aria-valuenow',String(Math.round(ratio*100)));
}

function setView(view,animate=true){
  if(view==='stage'){
    if(state.view!=='stage')state.libraryView=state.view==='albumDetail'?'albums':state.view==='artistDetail'?'artists':state.view;
    state.view='stage';syncHomeShuffleButton();const stageBackdrop=$('#stage-backdrop'),stageBackdropCover=coverUrl(currentTrack(),1024);stageBackdrop.style.backgroundImage=stageBackdropCover?`url("${stageBackdropCover}")`:'';$('#visual-stage').setAttribute('aria-hidden','false');document.body.classList.add('stage-active');$('#now-cover').title='退出封面视觉舞台';$('#now-cover').setAttribute('aria-label','退出封面视觉舞台');$$('.nav-item[data-view]').forEach(btn=>btn.classList.remove('active'));window.liquidGlass?.setActive(false);window.stageVisual?.setActive(true);window.luma?.memory?.setActivity?.({stage:true});openPanel();wakeStageControls();return;
  }
  const leavingStage=state.view==='stage',saved=leavingStage?stageReturnSnapshot:null;document.body.classList.remove('stage-active','stage-controls-awake');$('#visual-stage').setAttribute('aria-hidden','true');$('#now-cover').title='打开封面视觉舞台';$('#now-cover').setAttribute('aria-label','打开封面视觉舞台');window.stageVisual?.setActive(false);window.liquidGlass?.setActive(true);window.luma?.memory?.setActivity?.({stage:false});setTimeout(()=>{if(!document.body.classList.contains('stage-active'))void demoteWebAudioToNative('stage');},120);setTimeout(()=>{if(!document.body.classList.contains('stage-active')){$('#stage-backdrop').style.backgroundImage='';stageCoverPreload=null;}},300);
  const updateLibraryView=()=>{
    state.view=view;state.albumFilter=saved?.albumFilter||'';state.albumArtistFilter=saved?.albumArtistFilter??null;state.artistFilter=saved?.artistFilter||'';state.search=saved?.search||'';state.virtualStart=-1;
    $('#search').value=state.search;$('#track-list').scrollTop=Math.max(0,Number(saved?.scroll?.tracks)||0);$('#album-view').scrollTop=Math.max(0,Number(saved?.scroll?.albums)||0);$('#artist-view').scrollTop=Math.max(0,Number(saved?.scroll?.artists)||0);
    $$('.nav-item[data-view]').forEach(btn=>btn.classList.toggle('active',btn.dataset.view===view));state.libraryView=saved?.libraryView||view;$('#page-title').textContent=saved?.pageTitle||(view==='albums'?'专辑':view==='artists'?'歌手':view==='recent'?'最近添加':'音乐库');
    render();syncHomeShuffleButton();
    if(saved){stageReturnSnapshot=null;requestAnimationFrame(()=>{if(state.view!==view||document.body.classList.contains('stage-active'))return;state.virtualStart=-1;$('#track-list').scrollTop=Math.max(0,Number(saved.scroll?.tracks)||0);$('#album-view').scrollTop=Math.max(0,Number(saved.scroll?.albums)||0);$('#artist-view').scrollTop=Math.max(0,Number(saved.scroll?.artists)||0);renderTracks(true);});}
  };
  if(leavingStage||!animate){updateLibraryView();return null;}if(window.LumaMotion)return window.LumaMotion.transition('view',updateLibraryView);updateLibraryView();return null;
}
function enterVisualStage(){
  if(document.body.classList.contains('stage-active')||state.view==='stage')return leaveVisualStage();
  if(!currentTrack()){toast('请先播放一首音乐');return;}
  stageReturnSnapshot={view:state.view,libraryView:state.libraryView,albumFilter:state.albumFilter,artistFilter:state.artistFilter,search:state.search,pageTitle:$('#page-title').textContent,albumArtistFilter:state.albumArtistFilter,scroll:{tracks:$('#track-list').scrollTop,albums:$('#album-view').scrollTop,artists:$('#artist-view').scrollTop}};
  const targetPreload=preloadStageCover();
  const update=()=>setView('stage',false),source=$('#now-cover'),target=$('#stage-backdrop');
  if(window.LumaMotion?.sharedElement)return window.LumaMotion.sharedElement(source,target,update,{name:'luma-cover',kind:'cover',aspectRatio:stageCoverAspect,response:.42,damping:1,targetPreload});
  return update();
}
function leaveVisualStage(){
  const update=()=>setView(stageReturnSnapshot?.view||state.libraryView||'all',false),source=$('#stage-backdrop'),target=$('#now-cover');
  if(window.LumaMotion?.sharedElement)return window.LumaMotion.sharedElement(source,target,update,{name:'luma-cover',kind:'cover',aspectRatio:stageCoverAspect,response:.34,damping:1});
  return update();
}
function toggleVisualStage(){return document.body.classList.contains('stage-active')||state.view==='stage'?leaveVisualStage():enterVisualStage();}
function openAlbum(name,artist=null){const updateAlbumView=()=>{state.view='albumDetail';state.albumFilter=name;state.albumArtistFilter=artist;state.virtualStart=-1;$('#track-list').scrollTop=0;$('#page-title').textContent=name;$$('.nav-item[data-view]').forEach(btn=>btn.classList.remove('active'));render();syncHomeShuffleButton();};if(window.LumaMotion)window.LumaMotion.transition('view',updateAlbumView);else updateAlbumView();}
function openArtist(name){const updateArtistView=()=>{state.view='artistDetail';state.artistFilter=name;state.virtualStart=-1;$('#track-list').scrollTop=0;$('#page-title').textContent=name;$$('.nav-item[data-view]').forEach(btn=>btn.classList.remove('active'));render();syncHomeShuffleButton();};if(window.LumaMotion)window.LumaMotion.transition('view',updateArtistView);else updateArtistView();}
function openPanel(kind){
  const settings=kind==='settings',queue=kind==='queue',modal=settings||queue,previous=document.body.dataset.panel;
  const settingsPanel=$('#settings-panel'),queuePanel=$('#queue-panel');
  if(modal&&!previous)panelReturnFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;
  for(const [panel,isOpen] of [[settingsPanel,settings],[queuePanel,queue]]){
    panel.classList.toggle('open',isOpen);panel.setAttribute('aria-hidden',String(!isOpen));panel.inert=!isOpen;
  }
  $('#scrim').classList.toggle('visible',modal);
  if(modal)document.body.dataset.panel=kind;else delete document.body.dataset.panel;
  for(const selector of ['.app-shell','#player','#visual-stage','#player-recall'])$(selector).inert=modal;
  if(queue)observeLazyCovers($('#queue-list'));else renderQueue();
  if(modal)requestAnimationFrame(()=>{if(document.body.dataset.panel===kind)$(settings?'#settings-close':'#queue-close').focus({preventScroll:true});});
  else if(previous){
    const target=panelReturnFocus;panelReturnFocus=null;
    requestAnimationFrame(()=>{if(!document.body.dataset.panel&&target?.isConnected)target.focus({preventScroll:true});});
  }
}
function setSettingsPage(page,animate=true){
  const available=['appearance','playback','automix','library'],safe=available.includes(page)?page:'appearance';
  const apply=()=>{$$('[data-settings-tab]').forEach(button=>{const active=button.dataset.settingsTab===safe;button.classList.toggle('active',active);button.setAttribute('aria-selected',String(active));});$$('[data-settings-page]').forEach(panel=>{const active=panel.dataset.settingsPage===safe;panel.classList.toggle('active',active);panel.hidden=!active;});localStorage.setItem('luma-settings-page',safe);if(safe==='automix'){void refreshAutomixCacheInfo();void refreshAudioCacheInfo();}};
  apply();return null;
}
function initializePlayerBarMaterial(){document.body.dataset.barStyle='light-glass';localStorage.removeItem('luma-bar-style');}
function scheduleAutomixConfigUpdate(patch){automixPendingPatch={...automixPendingPatch,...patch};clearTimeout(settingsAutomixPersistTimer);settingsAutomixPersistTimer=setTimeout(async()=>{const pending=automixPendingPatch;automixPendingPatch={};try{const record=await luma?.automix?.updateConfig?.(pending);if(record?.values)applyAutomixEngineConfig(record.values,false);void refreshAutomixCacheInfo();}catch(error){toast(error?.message||'智能过渡设置保存失败','error');try{const record=await luma?.automix?.getConfig?.();if(record?.values)applyAutomixEngineConfig(record.values,false);}catch{}}},140);}
function scheduleAutomixReprepare(changed,reason){if(changed&&(automix.prepared||automix.planned||automix.prewarming)&&!automix.active)cancelAutomix(reason);clearTimeout(settingsAutomixTimer);if(changed&&state.mixEnabled&&!automix.active)settingsAutomixTimer=setTimeout(()=>void prepareAutomix(),450);}
function setAutomixWindow(value,announce=false,persist=true){const safe=Math.round(Math.max(5,Math.min(60,Number(value)||20))),changed=safe!==state.mixWindow;state.mixWindow=safe;$('#automix-window').value=String(safe);$('#automix-window-value').textContent=`前后 ${safe} 秒`;if(state.mixConfig.fallbackDurationSeconds>safe)setAutomixExpert('fallbackDurationSeconds',safe,false,persist);if(persist)scheduleAutomixConfigUpdate({matchWindowSeconds:safe});scheduleAutomixReprepare(changed,'window-change');if(announce)toast(`智能过渡搜索范围：前后 ${safe} 秒`);}
function setAutomixRateLimit(value,announce=false,persist=true){const percent=Math.round(Math.max(5,Math.min(40,Number(value)||15))),safe=percent/100,changed=Math.abs(safe-state.mixRateLimit)>.0001;state.mixRateLimit=safe;$('#automix-rate-limit').value=String(percent);$('#automix-rate-limit-value').textContent=`±${percent}%`;if(persist)scheduleAutomixConfigUpdate({maxRateShiftPercent:percent});scheduleAutomixReprepare(changed,'rate-limit-change');if(announce)toast(`智能过渡最大调速：±${percent}%`);}
function formatCacheBytes(value){const bytes=Math.max(0,Number(value)||0);if(bytes<1024)return`${Math.round(bytes)} B`;if(bytes<1024*1024)return`${(bytes/1024).toFixed(bytes<10240?1:0)} KB`;if(bytes<1024*1024*1024)return`${(bytes/1024/1024).toFixed(bytes<10*1024*1024?1:0)} MB`;return`${(bytes/1024/1024/1024).toFixed(2)} GB`;}
async function refreshAutomixCacheInfo(){const usage=$('#automix-cache-usage'),directory=$('#automix-cache-directory');if(!usage||!directory)return;try{const status=await luma?.automix?.status?.(),cache=status?.cache;if(!cache?.directory)throw new Error('cache unavailable');directory.textContent=cache.directory;directory.title=cache.directory;usage.textContent=`${formatCacheBytes(cache.sizeBytes)} / ${formatCacheBytes(cache.maxBytes)} · ${Number(cache.fileCount)||0} 个文件`;}catch{usage.textContent='暂时无法读取';directory.textContent='缓存目录不可用';directory.title='';}}
async function refreshAudioCacheInfo(){const usage=$('#audio-cache-usage'),directory=$('#audio-cache-directory'),input=$('#audio-cache-limit'),output=$('#audio-cache-limit-value');if(!usage||!directory)return;try{const cache=await luma?.audioCache?.status?.();if(!cache?.directory)throw new Error('cache unavailable');const limitGb=Math.max(1,Math.min(20,Math.round(cache.maxBytes/1024**3)));input.value=String(limitGb);output.textContent=`${limitGb} GB`;directory.textContent=cache.directory;directory.title=cache.directory;usage.textContent=`${formatCacheBytes(cache.sizeBytes)} / ${formatCacheBytes(cache.maxBytes)} · ${Number(cache.fileCount)||0} 个文件${cache.overLimit?' · 活跃音源暂时保留':''}`;}catch{usage.textContent='暂时无法读取';directory.textContent='缓存目录不可用';directory.title='';}}
async function setAudioCacheLimit(value){const limitGb=Math.max(1,Math.min(20,Math.round(Number(value)||8)));$('#audio-cache-limit').value=String(limitGb);$('#audio-cache-limit-value').textContent=`${limitGb} GB`;try{const cache=await luma?.audioCache?.setLimit?.(limitGb);if(!cache)throw new Error('cache unavailable');await refreshAudioCacheInfo();toast(`转码音频缓存上限：${limitGb} GB`);}catch(error){toast(error?.message||'转码音频缓存设置失败','error');await refreshAudioCacheInfo();}}
function setAutomixCacheLimit(value,announce=false,persist=true){const safe=Math.max(64,Math.min(4096,Math.round((Number(value)||512)/64)*64));state.mixConfig.analysisCacheLimitMb=safe;$('#automix-cache-limit').value=String(safe);$('#automix-cache-limit-value').textContent=`${safe} MB`;if(persist)scheduleAutomixConfigUpdate({analysisCacheLimitMb:safe});if(announce)toast(`识别缓存上限：${safe} MB`);}
const automixExpertControls={beatmatchConfidencePercent:['#automix-beat-confidence','#automix-beat-confidence-value',50,85,'%'],phraseBlendConfidencePercent:['#automix-phrase-confidence','#automix-phrase-confidence-value',25,60,'%'],maxTempoGapPercent:['#automix-tempo-gap','#automix-tempo-gap-value',4,40,'%'],fallbackDurationSeconds:['#automix-fallback-duration','#automix-fallback-duration-value',2,20,' 秒'],vocalProtectionPercent:['#automix-vocal-protection','#automix-vocal-protection-value',0,150,'%'],formatMismatchHeadroomPercent:['#automix-format-headroom','#automix-format-headroom-value',65,90,'%']};
function setAutomixExpert(key,value,announce=false,persist=true){const definition=automixExpertControls[key];if(!definition)return;let safe=Math.round(Math.max(definition[2],Math.min(definition[3],Number(value)||0)));if(key==='phraseBlendConfidencePercent')safe=Math.min(safe,state.mixConfig.beatmatchConfidencePercent-1);if(key==='beatmatchConfidencePercent')safe=Math.max(safe,state.mixConfig.phraseBlendConfidencePercent+1);if(key==='fallbackDurationSeconds')safe=Math.min(safe,state.mixWindow);const changed=safe!==state.mixConfig[key];state.mixConfig[key]=safe;$(definition[0]).value=String(safe);$(definition[1]).textContent=`${safe}${definition[4]}`;if(persist)scheduleAutomixConfigUpdate({[key]:safe});scheduleAutomixReprepare(changed,`expert-${key}`);if(announce)toast(`智能过渡专家设置已更新`);}
function applyAutomixEngineConfig(values,announce=false){if(!values)return;state.mixEnabled=values.enabled!==false;setAutomixWindow(values.matchWindowSeconds,announce,false);setAutomixRateLimit(values.maxRateShiftPercent,announce,false);for(const key of Object.keys(automixExpertControls))setAutomixExpert(key,values[key],false,false);setAutomixCacheLimit(values.analysisCacheLimitMb,false,false);updateMixUi();}
async function resetAutomixDefaults(){clearTimeout(settingsAutomixPersistTimer);automixPendingPatch={};try{const record=await luma?.automix?.resetConfig?.();if(!record?.values)throw new Error('恢复默认失败');if((automix.prepared||automix.planned||automix.prewarming)&&!automix.active)cancelAutomix('settings-reset');applyAutomixEngineConfig(record.values,false);void refreshAutomixCacheInfo();toast('AutoMix 设置已恢复默认');}catch(error){toast(error?.message||'恢复 AutoMix 默认设置失败','error');}}
async function initializeAutomixEngineConfig(){try{localStorage.removeItem('luma-automix-loudness');let record;if(localStorage.getItem('luma-automix-engine-migrated')!=='1'){const windowSeconds=Math.round(Math.max(5,Math.min(60,Number(localStorage.getItem('luma-automix-window')??20)))),patch={enabled:localStorage.getItem('luma-automix')!=='0',matchWindowSeconds:windowSeconds,maxRateShiftPercent:Math.round(Math.max(5,Math.min(40,Number(localStorage.getItem('luma-automix-rate-limit')??15)))),fallbackDurationSeconds:Math.min(8,windowSeconds)};record=await luma?.automix?.updateConfig?.(patch);localStorage.setItem('luma-automix-engine-migrated','1');}else record=await luma?.automix?.getConfig?.();if(record?.values)applyAutomixEngineConfig(record.values);}catch(error){console.warn('AutoMix engine configuration unavailable',error);applyAutomixEngineConfig(window.LumaAutoMixSettings?.DEFAULT_CONFIG||{});}}
function setStageDamping(value,announce=false){
  const safe=Math.max(0,Math.min(1,Number(value)));state.stageDamping=Number.isFinite(safe)?safe:.68;localStorage.setItem('luma-stage-damping',String(state.stageDamping));window.stageVisual?.setDamping?.(state.stageDamping);if(announce)toast('视觉舞台已改为静态高清封面');
}
function setPlayMode(mode,announce=true){
  const labels={loop:'顺序播放',shuffle:'随机播放',single:'单曲循环'},previous=state.playMode;state.playMode=labels[mode]?mode:'loop';localStorage.setItem('luma-play-mode',state.playMode);
  if(previous!==state.playMode&&(automix.prepared||automix.planned||automix.prewarming||automix.active))cancelAutomix('mode-change');rebuildQueueForMode(state.playMode,previous);
  const icons={
    loop:'<svg viewBox="0 0 24 24"><path d="M4 7h12M4 12h12M4 17h12M18 5l3 2-3 2"/></svg>',
    shuffle:'<svg viewBox="0 0 24 24"><path d="M4 7h2c5 0 7 10 12 10h2M17 14l3 3-3 3M4 17h2c2 0 3.4-1.6 4.7-3.5M14 7.8c1.1-.5 2.3-.8 4-.8h2M17 4l3 3-3 3"/></svg>',
    single:'<svg viewBox="0 0 24 24"><path d="M17 6H7a4 4 0 0 0-4 4v1M7 18h10a4 4 0 0 0 4-4v-1M17 3l3 3-3 3M7 21l-3-3 3-3"/><path d="M12 9v6"/></svg>',
  };
  const button=$('#play-mode-btn');button.dataset.mode=state.playMode;button.innerHTML=icons[state.playMode];button.title=labels[state.playMode];button.setAttribute('aria-label',labels[state.playMode]);
  if(previous!==state.playMode&&state.mixEnabled)setTimeout(()=>void prepareAutomix(),350);
  if(announce)toast(labels[state.playMode]);
}
function cyclePlayMode(){const modes=['loop','shuffle','single'];setPlayMode(modes[(modes.indexOf(state.playMode)+1)%modes.length]);}
function syncHomeShuffleButton(){
  const button=$('#home-shuffle-btn');if(!button)return;
  button.classList.toggle('hidden',state.view!=='all');
  button.disabled=state.loading||!state.tracks.length;
}
async function playRandomFromLibrary(){
  const track=window.LumaShuffleOrder?.pickStart?.(state.tracks,currentTrack()?.id);
  if(!track){syncHomeShuffleButton();return;}
  setPlayMode('shuffle');
  await playTrack(track,state.tracks);
}
function wakeStageControls(){
  if(!state.controlsAutoHide||!document.body.classList.contains('stage-active'))return;document.body.classList.add('stage-controls-awake');clearTimeout(stageControlsTimer);stageControlsTimer=setTimeout(()=>{
    if($('#player').matches(':hover, :focus-within')||document.body.dataset.panel){wakeStageControls();return;}
    document.body.classList.remove('stage-controls-awake');
  },2600);
}
function setTheme(theme,animate=true){
  const safe=theme==='light'?'light':'dark',applyTheme=()=>{document.body.dataset.theme=safe;document.documentElement.style.colorScheme=safe;localStorage.setItem('luma-theme',safe);$$('.theme-options [data-theme]').forEach(btn=>{const active=btn.dataset.theme===safe;btn.classList.toggle('active',active);btn.setAttribute('aria-pressed',String(active));});const toggle=$('#theme-toggle');toggle.title=safe==='light'?'切换深色主题':'切换亮色主题';toggle.setAttribute('aria-label',toggle.title);};
  if(animate&&window.LumaMotion)window.LumaMotion.transition('theme',applyTheme);else applyTheme();
}
async function locateCurrentTrack(){
  const track=currentTrack();if(!track){toast('当前没有正在播放的歌曲');return;}
  const serial=++locateRequestSerial,list=$('#track-list'),startScroll=list.scrollTop;
  state.search='';$('#search').value='';setView('all',false);
  const index=state.visible.findIndex(item=>item.id===track.id);if(index<0){toast('当前歌曲不在已加载的音乐库','error');return;}
  const maximum=Math.max(0,state.visible.length*TRACK_ROW_HEIGHT-list.clientHeight),target=Math.max(0,Math.min(maximum,index*TRACK_ROW_HEIGHT-(list.clientHeight-TRACK_ROW_HEIGHT)/2));
  list.scrollTop=Math.max(0,Math.min(maximum,startScroll));state.virtualStart=-1;renderTracks(true);
  const completed=window.LumaMotion?.springScroll?await window.LumaMotion.springScroll(list,target,{response:.4}):(list.scrollTop=target,true);
  if(!completed||serial!==locateRequestSerial)return;
  state.virtualStart=-1;renderTracks(true);
  requestAnimationFrame(()=>{const row=$$('.track-row').find(item=>item.dataset.trackId===track.id);if(!row)return;row.classList.remove('locate-pulse');requestAnimationFrame(()=>row.classList.add('locate-pulse'));setTimeout(()=>row.classList.remove('locate-pulse'),900);row.focus({preventScroll:true});});
  toast('已定位到当前歌曲');
}
function setAccent(hex){
  const safe=/^#[0-9a-f]{6}$/i.test(hex)?hex:'#9fe6d5';const rgb=[1,3,5].map(i=>parseInt(safe.slice(i,i+2),16));document.documentElement.style.setProperty('--accent',safe);document.documentElement.style.setProperty('--accent-rgb',rgb.join(','));$('#accent').value=safe;$('#accent-value').textContent=safe.toUpperCase();localStorage.setItem('luma-accent',safe);window.liquidGlass?.setAccent(rgb);
}
function softTrimMemory(){
  if(!$('#queue-panel').classList.contains('open'))releaseCoverReferences($('#queue-list'));
  if($('#album-view').classList.contains('hidden'))releaseCoverReferences($('#album-view'));
  if($('#artist-view').classList.contains('hidden'))releaseCoverReferences($('#artist-view'));
  const currentId=currentTrack()?.id;for(const key of [...visualBeatMaps.keys()])if(key!==currentId)visualBeatMaps.delete(key);
  if(typeof automix!=='undefined'&&automix.analysisCache)while(automix.analysisCache.size>2)automix.analysisCache.delete(automix.analysisCache.keys().next().value);
  if(!document.body.classList.contains('stage-active')){stageCoverPending='';stageCoverPreload=null;$('#stage-backdrop').style.backgroundImage='';window.stageVisual?.setCover('');}
  if(state.pcmActive&&audioContext&&typeof releaseWebAudioRuntime==='function')void releaseWebAudioRuntime();
  window.stageVisual?.releaseDormant?.();window.liquidGlass?.releaseDormant?.();
}
function applyLibraryUpdate(data){
  const activeId=currentTrack()?.id,quality=$('#quality-badge').textContent;state.tracks=data.tracks||[];state.roots=data.roots||[];state.enriching=!!data.scanning;
  const byId=new Map(state.tracks.map(track=>[track.id,track]));state.queue=state.queue.map(track=>byId.get(track.id)||track);state.queueSource=state.queueSource.map(track=>byId.get(track.id)||track);state.current=activeId?state.queue.findIndex(track=>track.id===activeId):state.current;
  state.virtualStart=-1;render();renderFolders();if($('#queue-panel').classList.contains('open'))renderQueue();if(activeId&&currentTrack())setNowPlaying(currentTrack(),quality);setLoading(false);
  if(data.reason==='metadata')toast('曲库标签整理完成');
}

$$('[data-window]').forEach(btn=>btn.addEventListener('click',()=>window.luma?.window(btn.dataset.window)));
window.luma?.onWindowState?.(windowState=>document.body.classList.toggle('window-maximized',!!windowState.maximized));
window.luma?.dsd?.onEvent?.(handleDsdEvent);
window.luma?.pcm?.onEvent?.(handlePcmEvent);
window.luma?.onLibraryUpdated?.(applyLibraryUpdate);window.luma?.memory?.onPressure?.(softTrimMemory);
$$('.nav-item[data-view]').forEach(btn=>btn.addEventListener('click',()=>setView(btn.dataset.view)));
$('#back-btn').addEventListener('click',()=>setView(state.view==='artistDetail'?'artists':'albums'));
$('#stage-back-btn').addEventListener('click',leaveVisualStage);
$('#now-cover').addEventListener('click',toggleVisualStage);
$('#search').addEventListener('input',event=>{state.search=event.target.value;state.virtualStart=-1;$('#track-list').scrollTop=0;render();});
$('#add-folder-btn').addEventListener('click',()=>loadLibrary('add'));$$('[data-add-folder]').forEach(btn=>btn.addEventListener('click',()=>loadLibrary('add')));$('#rescan-btn').addEventListener('click',()=>loadLibrary('scan'));
$('#track-list').addEventListener('click',event=>{const reveal=event.target.closest('[data-reveal]');if(reveal){event.stopPropagation();const track=state.tracks.find(item=>item.id===reveal.dataset.reveal);if(track)window.luma?.reveal(track.filePath);return;}const row=event.target.closest('.track-row');if(!row)return;const track=state.visible.find(item=>item.id===row.dataset.trackId);if(track)playTrack(track,state.visible);});
$('#track-list').addEventListener('keydown',event=>{if(!['Enter',' '].includes(event.key))return;const row=event.target.closest('.track-row');if(!row)return;event.preventDefault();const track=state.visible.find(item=>item.id===row.dataset.trackId);if(track)playTrack(track,state.visible);});
$('#track-list').addEventListener('scroll',()=>requestAnimationFrame(()=>renderTracks(false)),{passive:true});
$('#album-view').addEventListener('click',event=>{const card=event.target.closest('.album-card');if(card)openAlbum(card.dataset.album,card.dataset.albumArtist);});
$('#album-view').addEventListener('keydown',event=>{if(!['Enter',' '].includes(event.key))return;const card=event.target.closest('.album-card');if(card){event.preventDefault();openAlbum(card.dataset.album,card.dataset.albumArtist);}});
$('#artist-view').addEventListener('click',event=>{const card=event.target.closest('.artist-card');if(card)openArtist(card.dataset.artist);});
$('#artist-view').addEventListener('keydown',event=>{if(!['Enter',' '].includes(event.key))return;const card=event.target.closest('.artist-card');if(card){event.preventDefault();openArtist(card.dataset.artist);}});
$('#settings-btn').addEventListener('click',()=>{const opening=!$('#settings-panel').classList.contains('open');openPanel(opening?'settings':'');if(opening){void refreshAutomixCacheInfo();void refreshAudioCacheInfo();}});$('#settings-close').addEventListener('click',()=>openPanel());$('#queue-btn').addEventListener('click',()=>{const opening=!$('#queue-panel').classList.contains('open');openPanel(opening?'queue':'');if(opening)renderQueue();});$('#queue-close').addEventListener('click',()=>openPanel());$('#scrim').addEventListener('click',()=>openPanel());
$$('[data-settings-tab]').forEach(button=>button.addEventListener('click',()=>setSettingsPage(button.dataset.settingsTab)));
$('#accent').addEventListener('input',event=>setAccent(event.target.value));$('#accent-reset').addEventListener('click',()=>setAccent('#9dd8f7'));
$$('.theme-options [data-theme]').forEach(btn=>btn.addEventListener('click',()=>setTheme(btn.dataset.theme)));$('#theme-toggle').addEventListener('click',()=>setTheme(document.body.dataset.theme==='light'?'dark':'light'));$('#home-shuffle-btn').addEventListener('click',playRandomFromLibrary);$('#locate-current-btn').addEventListener('click',locateCurrentTrack);
$('#automix-window').addEventListener('input',event=>setAutomixWindow(event.target.value));$('#automix-window').addEventListener('change',event=>setAutomixWindow(event.target.value,true));$('#automix-rate-limit').addEventListener('input',event=>setAutomixRateLimit(event.target.value));$('#automix-rate-limit').addEventListener('change',event=>setAutomixRateLimit(event.target.value,true));$('#automix-cache-limit').addEventListener('input',event=>setAutomixCacheLimit(event.target.value));$('#automix-cache-limit').addEventListener('change',event=>setAutomixCacheLimit(event.target.value,true));
$('#audio-cache-limit').addEventListener('input',event=>{$('#audio-cache-limit-value').textContent=`${event.target.value} GB`;});$('#audio-cache-limit').addEventListener('change',event=>void setAudioCacheLimit(event.target.value));
$('#automix-reset-defaults').addEventListener('click',()=>void resetAutomixDefaults());
for(const[key,definition]of Object.entries(automixExpertControls)){const input=$(definition[0]);input.addEventListener('input',event=>setAutomixExpert(key,event.target.value));input.addEventListener('change',event=>setAutomixExpert(key,event.target.value,true));}
$('#dsd-driver').addEventListener('change',async event=>{state.dsdDriver=event.target.value;await luma?.dsd?.setDriver(state.dsdDriver);updateDsdModeUi();});
$$('[data-dsd-mode]').forEach(btn=>btn.addEventListener('click',async()=>{if(btn.dataset.dsdMode===state.dsdMode)return;const track=currentTrack(),resumeAt=state.dsdActive?state.dsdPosition:(state.dsdShared?audio.currentTime:0);state.dsdMode=btn.dataset.dsdMode;await luma?.dsd?.setMode(state.dsdMode);updateDsdModeUi();if(track?.isDsd&&(state.dsdActive||state.dsdShared||audio.src)){audio.pause();await luma?.dsd?.command('stop');state.dsdActive=false;state.dsdShared=false;playTrack(track,null,{resumeAt});}else toast(state.dsdMode==='exclusive'?'已切换到 DSD 位流独占':'已切换到共享兼容');}));
$('#dsd-control').addEventListener('click',async()=>{const result=await luma?.dsd?.openControl();if(!result?.ok)toast(result?.error||'无法打开驱动设置','error');});
$('#folder-list').addEventListener('click',async event=>{const btn=event.target.closest('[data-remove-folder]');if(!btn||!window.luma)return;setLoading(true,'正在更新音乐目录…');try{const data=await luma.removeFolder(btn.dataset.removeFolder);state.tracks=data.tracks||[];state.roots=data.roots||[];render();renderFolders();toast(data.removed===false?'这个目录已不在曲库中':'已从曲库移除目录 · 本地文件未删除');}catch(error){toast('移除目录失败','error');}finally{setLoading(false);}});
$('#play-mode-btn').addEventListener('click',cyclePlayMode);$('#mix-btn').addEventListener('click',()=>{state.mixEnabled=!state.mixEnabled;scheduleAutomixConfigUpdate({enabled:state.mixEnabled});if(!state.mixEnabled){cancelAutomix('disabled');setTimeout(()=>void demoteWebAudioToNative('automix-disabled'),160);}updateMixUi();toast(state.mixEnabled?'智能过渡已开启 · 正在预分析下一首':'智能过渡已关闭');if(state.mixEnabled){if(state.pcmActive)void prepareAutomix();else void ensureAudioGraph(audio).then(()=>prepareAutomix());}});
$('#controls-hide-btn').addEventListener('click',()=>{state.controlsAutoHide=!state.controlsAutoHide;localStorage.setItem('luma-stage-auto-hide',state.controlsAutoHide?'1':'0');$('#controls-hide-btn').classList.toggle('active',state.controlsAutoHide);$('#controls-hide-btn').setAttribute('aria-pressed',String(state.controlsAutoHide));document.body.classList.toggle('stage-controls-auto-hide',state.controlsAutoHide);if(state.controlsAutoHide)wakeStageControls();else document.body.classList.remove('stage-controls-awake');toast(state.controlsAutoHide?'舞台控制栏自动隐藏 · 底部把手可随时唤回':'舞台控制栏保持显示');});
$('#play').addEventListener('click',async()=>{const track=currentTrack();if(track?.isDsd&&state.dsdActive){const command=state.dsdPaused?'resume':'pause';const result=await luma?.dsd?.command(command);if(result?.ok){state.dsdPaused=!state.dsdPaused;setPlayIcon(!state.dsdPaused);}return;}if(state.pcmActive){const command=state.pcmPaused?'resume':'pause',result=await luma?.pcm?.command(command);if(result?.ok){state.pcmPaused=!state.pcmPaused;state.pcmProgressAt=performance.now();if(state.pcmPaused&&audio.src)audio.pause();else if(!state.pcmPaused&&automix.prepared&&audio.src){await seekMediaPosition(audio,estimatedPcmPosition());await audio.play().catch(()=>{});}setPlayIcon(!state.pcmPaused);}return;}if(track?.isDsd&&!state.dsdShared){if(state.fallbackInFlight)return;await playTrack(track);return;}if(!audio.src){if(state.visible[0])await playTrack(state.visible[0],state.visible);return;}if(automix.active)cancelAutomix('transport');if(audio.paused)audio.play().catch(()=>{});else{audio.pause();setPlayIcon(false);}});$('#prev').addEventListener('click',previousOrRestart);$('#next').addEventListener('click',()=>next(1));
$('#album-sort').addEventListener('change',()=>{
  $('#album-view').scrollTop=0;renderAlbums();
});
$('#progress').addEventListener('keydown',event=>{
  if(event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
  const delta={ArrowLeft:-5,ArrowDown:-5,ArrowRight:5,ArrowUp:5,PageDown:-15,PageUp:15};
  if(!Object.hasOwn(delta,event.key)&&event.key!=='Home'&&event.key!=='End')return;
  if(event.currentTarget.getAttribute('aria-disabled')==='true')return;
  event.preventDefault();
  if(automix.active||automix.prepared||automix.planned||automix.prewarming)cancelAutomix('seek');
  const current=state.dsdActive?state.dsdPosition:state.pcmActive?state.pcmPosition:audio.currentTime;
  seekToPosition(event.key==='Home'?0:event.key==='End'?Number.MAX_SAFE_INTEGER:current+delta[event.key],true);
  if(state.mixEnabled)setTimeout(()=>void prepareAutomix(),450);
});
$('#progress').addEventListener('pointerdown',event=>{if(event.button!==0||event.currentTarget.getAttribute('aria-disabled')==='true')return;if(automix.active||automix.prepared||automix.planned||automix.prewarming)cancelAutomix('seek');progressDragging=true;$('#progress').classList.add('dragging');$('#progress').setPointerCapture(event.pointerId);seekFromPointer(event);});$('#progress').addEventListener('pointermove',event=>{if(progressDragging)seekFromPointer(event);});$('#progress').addEventListener('pointerup',event=>{if(!progressDragging)return;seekFromPointer(event,true);progressDragging=false;$('#progress').classList.remove('dragging');try{$('#progress').releasePointerCapture(event.pointerId);}catch{}if(state.mixEnabled)setTimeout(()=>void prepareAutomix(),450);});$('#progress').addEventListener('pointercancel',()=>{progressDragging=false;state.audioSeekPreview=null;state.dsdSeekPreview=null;$('#progress').classList.remove('dragging');updateProgress();});
$('#volume').addEventListener('input',event=>{if(state.dsdActive)return;const value=Number(event.target.value);audio.volume=value;audio.muted=false;if(state.pcmActive)luma?.pcm?.command('volume',value);if(automix.prepared?.audio){automix.prepared.audio.volume=value;automix.prepared.audio.muted=false;}$('#volume-value').textContent=`${Math.round(value*100)}%`;localStorage.setItem('luma-volume',String(value));syncVolumeButton();});$('#volume-btn').addEventListener('click',()=>{if(state.dsdActive){toast('DSD 位流播放时请用 DAC 控制音量');return;}audio.muted=!audio.muted;if(state.pcmActive)luma?.pcm?.command('volume',audio.muted?0:audio.volume);if(automix.prepared?.audio)automix.prepared.audio.muted=audio.muted;$('#volume-value').textContent=audio.muted?'静音':`${Math.round(audio.volume*100)}%`;syncVolumeButton();toast(audio.muted?'已静音':'已恢复音量');});
const volumeControl=$('.console-volume');let volumePopoverCloseTimer=0;
function setVolumePopoverOpen(open,delay=0){clearTimeout(volumePopoverCloseTimer);volumePopoverCloseTimer=0;if(open){volumeControl.classList.add('is-open');return;}volumePopoverCloseTimer=setTimeout(()=>{if(!volumeControl.matches(':hover')&&!volumeControl.contains(document.activeElement))volumeControl.classList.remove('is-open');},delay);}
volumeControl.addEventListener('pointerenter',()=>setVolumePopoverOpen(true));volumeControl.addEventListener('pointerleave',()=>setVolumePopoverOpen(false,420));volumeControl.addEventListener('focusin',()=>setVolumePopoverOpen(true));volumeControl.addEventListener('focusout',()=>setVolumePopoverOpen(false,180));
$('#visual-stage').addEventListener('pointermove',wakeStageControls,{passive:true});$('#player').addEventListener('pointerenter',wakeStageControls);$('#player-recall').addEventListener('pointerenter',wakeStageControls);$('#player-recall').addEventListener('click',wakeStageControls);
document.addEventListener('keydown',event=>{if(event.defaultPrevented)return;if(event.key==='Escape'){if($('#track-info-overlay').classList.contains('open')||$('#track-context-menu').classList.contains('open'))return;if(document.body.dataset.panel)openPanel();else if(document.body.classList.contains('stage-active'))leaveVisualStage();return;}if(document.body.dataset.panel||event.target.matches('input,select,textarea,[contenteditable]'))return;if(event.code==='Space'){if(event.target.closest('button,[role=button],a[href],[role=slider]'))return;event.preventDefault();$('#play').click();}else if(event.code==='ArrowRight'&&event.ctrlKey)next(1);else if(event.code==='ArrowLeft'&&event.ctrlKey)previousOrRestart();else if(event.code==='ArrowUp'||event.code==='ArrowDown'){event.preventDefault();const value=Math.max(0,Math.min(1,audio.volume+(event.code==='ArrowUp'?.05:-.05)));audio.volume=value;audio.muted=false;if(state.pcmActive)luma?.pcm?.command('volume',value);if(automix.prepared?.audio){automix.prepared.audio.volume=value;automix.prepared.audio.muted=false;}$('#volume').value=value;$('#volume-value').textContent=`${Math.round(value*100)}%`;localStorage.setItem('luma-volume',String(value));syncVolumeButton();}});
function bindAudioEvents(media){
  if(media._lumaEventsBound)return;media._lumaEventsBound=true;
  media.addEventListener('play',()=>{if(media!==audio)return;setPlayIcon(true);startEnergy();});
  media.addEventListener('pause',()=>{if(media!==audio)return;setPlayIcon(false);setTimeout(()=>{if(media===audio&&media.paused)updateMediaPlaybackState(false);},120);clearTimeout(energyTimer);energyTimer=0;if(energyRaf){cancelAnimationFrame(energyRaf);energyRaf=0;}window.liquidGlass?.setEnergy(.04);window.stageVisual?.setEnergy(.04);});
  media.addEventListener('timeupdate',()=>{if(media!==audio)return;updateProgress();maybeAutomix();});
  media.addEventListener('durationchange',()=>{if(media!==audio)return;updateProgress();maybeAutomix();});
  media.addEventListener('seeked',()=>{if(media!==audio)return;state.audioSeekPreview=null;updateProgress();syncVisualBeatCursor(media.currentTime||0);});
  media.addEventListener('ratechange',()=>{if(media===audio&&!automix.active&&Math.abs(media.playbackRate-1)>.0001)resetPlaybackRate(media);});
  media.addEventListener('ended',()=>{if(media!==audio)return;if(automix.active)finishAutomix();else advanceAfterEnd();});
  media.addEventListener('error',()=>{if(media!==audio)return;const track=currentTrack();if(!track||track.isDsd||state.currentConverted||state.fallbackInFlight||!window.luma)return;state.fallbackInFlight=true;playTrack(track,null,{forceTranscode:true,resumeAt:media.currentTime||0});});
}
bindAudioEvents(audio);

audio.volume=Math.max(0,Math.min(1,Number(localStorage.getItem('luma-volume')??.8)));$('#volume').value=audio.volume;$('#volume-value').textContent=`${Math.round(audio.volume*100)}%`;syncVolumeButton();state.playMode=['loop','shuffle','single'].includes(localStorage.getItem('luma-play-mode'))?localStorage.getItem('luma-play-mode'):'loop';setPlayMode(state.playMode,false);applyAutomixEngineConfig(window.LumaAutoMixSettings?.DEFAULT_CONFIG||{enabled:true,matchWindowSeconds:20,maxRateShiftPercent:15,beatmatchConfidencePercent:62,phraseBlendConfidencePercent:38,maxTempoGapPercent:32,fallbackDurationSeconds:8,vocalProtectionPercent:100,formatMismatchHeadroomPercent:82,analysisCacheLimitMb:512});void initializeAutomixEngineConfig();void refreshAutomixCacheInfo();setStageDamping(Number(localStorage.getItem('luma-stage-damping')??.68));state.controlsAutoHide=localStorage.getItem('luma-stage-auto-hide')!=='0';document.body.classList.toggle('stage-controls-auto-hide',state.controlsAutoHide);$('#controls-hide-btn').classList.toggle('active',state.controlsAutoHide);$('#controls-hide-btn').setAttribute('aria-pressed',String(state.controlsAutoHide));
void refreshAudioCacheInfo();
setSettingsPage(localStorage.getItem('luma-settings-page')||'appearance',false);const storedAccent=localStorage.getItem('luma-accent'),initialAccent=!storedAccent||['#1a63d9','#5973f8'].includes(storedAccent.toLowerCase())?'#9dd8f7':storedAccent;setAccent(initialAccent);setTheme(localStorage.getItem('luma-theme')||'dark',false);initializePlayerBarMaterial();loadDsdCapabilities();loadLibrary();
