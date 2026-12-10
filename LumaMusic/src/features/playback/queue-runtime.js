'use strict';

let queueDragIndex=-1,queueLastDragAt=0,queueLocateSerial=0,contextTrackId='',trackInfoReturnFocus=null;

function scheduleQueueAutomix(){
  clearTimeout(settingsAutomixTimer);if(state.mixEnabled&&currentTrack())settingsAutomixTimer=setTimeout(()=>void prepareAutomix(),320);
}
function commitQueueMutation(nextQueue,currentId,reason){
  cancelAutomix(reason);state.queue=nextQueue.slice();state.current=state.queue.findIndex(track=>track.id===currentId);if(state.current<0&&state.queue.length)state.current=0;state.queueSource=state.queue.slice();renderQueue(true);scheduleQueueAutomix();
}
function clearQueuePlayback(){
  cancelAutomix('queue-empty');state.playRequest++;audio.pause();audio.removeAttribute('src');audio.load();resetPlaybackRate(audio);luma?.pcm?.command('stop');luma?.dsd?.command('stop');state.queue=[];state.queueSource=[];state.current=-1;state.selectedId='';state.pcmActive=false;state.pcmPaused=false;state.pcmPosition=0;state.pcmDuration=0;state.dsdActive=false;state.dsdShared=false;state.dsdPaused=false;state.dsdPosition=0;state.dsdDuration=0;currentVisualBeatMap=null;setBitstreamMode(false);setNowPlaying(null,'—');setPlayIcon(false);render();renderQueue();updateProgress();updateMixUi();
  try{if('mediaSession'in navigator)navigator.mediaSession.metadata=null;}catch{}
  releaseMediaSessionAnchor();
}
async function removeQueueIndex(index){
  index=Number(index);if(!Number.isInteger(index)||index<0||index>=state.queue.length)return;const removed=state.queue[index],current=currentTrack();
  if(state.queue.length===1){clearQueuePlayback();toast(`已从队列移除：${removed.title}`);return;}
  const nextQueue=window.LumaQueueOperations.remove(state.queue,index);
  if(index===state.current){cancelAutomix('queue-remove-current');const replacement=state.queue[(index+1)%state.queue.length];state.queue=nextQueue;state.queueSource=nextQueue.slice();state.current=nextQueue.findIndex(track=>track.id===replacement.id);renderQueue(true);await playTrack(replacement);}
  else commitQueueMutation(nextQueue,current.id,'queue-remove');
  toast(`已从队列移除：${removed.title}`);
}
function queueTrackNext(track){
  const current=currentTrack();if(!track)return;if(!current){void playTrack(track,[track]);toast(`开始播放：${track.title}`);return;}
  const result=window.LumaQueueOperations.insertNext(state.queue,state.current,track);if(result.alreadyCurrent){toast('这首歌正在播放');return;}
  commitQueueMutation(result.queue,current.id,'queue-insert-next');toast(`下一首播放：${track.title}`);
}
async function locateCurrentQueueTrack(){
  const serial=++queueLocateSerial;
  const panel=$('#queue-panel'),list=$('#queue-list'),head=$('.queue-head'),nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  if(state.current<0||!state.queue.length)return;
  renderQueue(false);await nextFrame();
  if(serial!==queueLocateSerial)return;
  const panelRect=panel.getBoundingClientRect(),headRect=head?.getBoundingClientRect(),visibleTop=(headRect?.bottom||panelRect.top)-panelRect.top,visibleHeight=Math.max(1,panel.clientHeight-visibleTop);
  const existing=$(`#queue-list [data-queue-index="${state.current}"]`),itemRect=existing?.getBoundingClientRect();
  const target=itemRect
    ?panel.scrollTop+(itemRect.top+itemRect.height/2)-(panelRect.top+visibleTop+visibleHeight/2)
    :(list.offsetTop||0)+state.current*QUEUE_ROW_HEIGHT+QUEUE_ROW_HEIGHT/2-(visibleTop+visibleHeight/2);
  const maximum=Math.max(0,panel.scrollHeight-panel.clientHeight),bounded=Math.max(0,Math.min(maximum,target));
  const completed=window.LumaMotion?.springScroll?await window.LumaMotion.springScroll(panel,bounded,{response:.46}):(panel.scrollTop=bounded,true);
  if(!completed||serial!==queueLocateSerial)return;
  for(let pass=0;pass<2;pass++){
    renderQueue(true);await nextFrame();await nextFrame();
    if(serial!==queueLocateSerial)return;
    const item=$(`#queue-list [data-queue-index="${state.current}"]`);if(!item)return;
    const finalPanelRect=panel.getBoundingClientRect(),finalHeadRect=head?.getBoundingClientRect(),finalVisibleTop=(finalHeadRect?.bottom||finalPanelRect.top)-finalPanelRect.top,finalVisibleHeight=Math.max(1,panel.clientHeight-finalVisibleTop),finalItemRect=item.getBoundingClientRect();
    const correction=panel.scrollTop+(finalItemRect.top+finalItemRect.height/2)-(finalPanelRect.top+finalVisibleTop+finalVisibleHeight/2);
    if(Math.abs(correction-panel.scrollTop)<=.75)break;
    const corrected=window.LumaMotion?.springScroll?await window.LumaMotion.springScroll(panel,correction,{response:.28}):(panel.scrollTop=correction,true);
    if(!corrected||serial!==queueLocateSerial)return;
  }
  const located=$(`#queue-list [data-queue-index="${state.current}"]`);if(!located)return;
  located.classList.remove('queue-located');void located.offsetWidth;located.classList.add('queue-located');setTimeout(()=>located.classList.remove('queue-located'),1150);
}
function clearQueueDropIndicators(){$$('#queue-list .drop-before,#queue-list .drop-after').forEach(item=>item.classList.remove('drop-before','drop-after'));}

const queueList=$('#queue-list');
queueList.addEventListener('dragstart',event=>{
  if(event.target.closest('button')){event.preventDefault();return;}const item=event.target.closest('[data-queue-index]');if(!item)return;queueDragIndex=Number(item.dataset.queueIndex);item.classList.add('dragging');event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',String(queueDragIndex));
});
queueList.addEventListener('dragover',event=>{
  const target=event.target.closest('[data-queue-index]');if(queueDragIndex<0||!target)return;event.preventDefault();event.dataTransfer.dropEffect='move';clearQueueDropIndicators();const after=event.clientY>target.getBoundingClientRect().top+target.offsetHeight/2;target.classList.add(after?'drop-after':'drop-before');const panel=$('#queue-panel'),rect=panel.getBoundingClientRect();if(event.clientY<rect.top+75)panel.scrollTop-=15;else if(event.clientY>rect.bottom-75)panel.scrollTop+=15;
});
queueList.addEventListener('drop',event=>{
  const target=event.target.closest('[data-queue-index]');if(queueDragIndex<0||!target)return;event.preventDefault();const targetIndex=Number(target.dataset.queueIndex),after=event.clientY>target.getBoundingClientRect().top+target.offsetHeight/2;let toIndex=targetIndex+(after?1:0);if(queueDragIndex<toIndex)toIndex--;toIndex=Math.max(0,Math.min(state.queue.length-1,toIndex));const currentId=currentTrack()?.id,nextQueue=window.LumaQueueOperations.move(state.queue,queueDragIndex,toIndex);clearQueueDropIndicators();queueLastDragAt=Date.now();queueDragIndex=-1;if(currentId&&nextQueue.some((track,index)=>track.id!==state.queue[index]?.id))commitQueueMutation(nextQueue,currentId,'queue-reorder');
});
queueList.addEventListener('dragend',event=>{event.target.closest('[data-queue-index]')?.classList.remove('dragging');clearQueueDropIndicators();queueDragIndex=-1;queueLastDragAt=Date.now();});
queueList.addEventListener('click',event=>{
  const remove=event.target.closest('[data-queue-remove]');if(remove){event.stopPropagation();void removeQueueIndex(remove.dataset.queueRemove);return;}if(Date.now()-queueLastDragAt<260)return;const item=event.target.closest('[data-queue-index]');if(item)void playTrack(state.queue[Number(item.dataset.queueIndex)]);
});
queueList.addEventListener('keydown',event=>{if(!['Enter',' '].includes(event.key)||event.target.closest('button'))return;const item=event.target.closest('[data-queue-index]');if(item){event.preventDefault();void playTrack(state.queue[Number(item.dataset.queueIndex)]);}});
$('#queue-locate-current').addEventListener('click',locateCurrentQueueTrack);
$('#queue-panel').addEventListener('scroll',()=>requestAnimationFrame(()=>renderQueue(false)),{passive:true});

function closeTrackContextMenu(){const menu=$('#track-context-menu');menu.classList.remove('open');menu.setAttribute('aria-hidden','true');contextTrackId='';}
function openTrackContextMenu(event,track){
  const menu=$('#track-context-menu');contextTrackId=track.id;menu.classList.remove('open');const margin=8,width=menu.offsetWidth,height=menu.offsetHeight,left=Math.max(margin,Math.min(event.clientX,window.innerWidth-width-margin)),top=Math.max(50,Math.min(event.clientY,window.innerHeight-height-margin));menu.style.left=`${left}px`;menu.style.top=`${top}px`;menu.style.setProperty('--menu-origin-x',`${Math.max(8,Math.min(width-8,event.clientX-left))}px`);menu.style.setProperty('--menu-origin-y',`${Math.max(8,Math.min(height-8,event.clientY-top))}px`);menu.setAttribute('aria-hidden','false');requestAnimationFrame(()=>{menu.classList.add('open');menu.querySelector('button')?.focus({preventScroll:true});});
}
function showTrackInfo(track){
  trackInfoReturnFocus=document.activeElement;$('#track-info-name').textContent=track.title;$('#track-info-artist').textContent=track.artist;const cover=$('#track-info-cover'),coverSource=coverUrl(track,384);cover.style.backgroundImage=coverSource?`url("${coverSource}")`:'';cover.innerHTML=coverInner(track);
  const rate=Number(track.sampleRate)||0,bits=Number(track.bitsPerSample)||0,added=Number(track.addedAt)||0,fields=[['专辑',track.album],['格式',track.format||'未知'],['音质',track.quality||'未知'],['时长',duration(track.duration)],['采样率',rate?`${Number((rate/1000).toFixed(1))} kHz`:'未知'],['位深',bits?`${bits}-bit`:'未知'],['音频类型',track.isDsd?'DSD':track.needsTranscode?'兼容解码':'本地音频'],['加入时间',added?new Date(added).toLocaleDateString('zh-CN'):'未知']];
  $('#track-info-grid').innerHTML=fields.map(([label,value])=>`<div class="track-info-field"><span>${esc(label)}</span><strong title="${esc(value)}">${esc(value)}</strong></div>`).join('');$('#track-info-path').textContent=track.filePath||'';const overlay=$('#track-info-overlay');overlay.classList.add('open');overlay.setAttribute('aria-hidden','false');$('#track-info-close').focus({preventScroll:true});
}
function closeTrackInfo(){const overlay=$('#track-info-overlay');overlay.classList.remove('open');overlay.setAttribute('aria-hidden','true');$('#track-info-cover').style.backgroundImage='';trackInfoReturnFocus?.focus?.({preventScroll:true});trackInfoReturnFocus=null;}

$('#track-list').addEventListener('contextmenu',event=>{const row=event.target.closest('.track-row');if(!row)return;const track=state.tracks.find(item=>item.id===row.dataset.trackId);if(!track)return;event.preventDefault();openTrackContextMenu(event,track);});
$('#track-context-menu').addEventListener('click',event=>{const action=event.target.closest('[data-track-action]')?.dataset.trackAction,track=state.tracks.find(item=>item.id===contextTrackId);closeTrackContextMenu();if(!track)return;if(action==='play-next')queueTrackNext(track);else if(action==='show-info')showTrackInfo(track);});
document.addEventListener('pointerdown',event=>{if(!event.target.closest('#track-context-menu'))closeTrackContextMenu();});
$('#track-list').addEventListener('scroll',closeTrackContextMenu,{passive:true});window.addEventListener('blur',closeTrackContextMenu);
$('#track-info-close').addEventListener('click',closeTrackInfo);$('#track-info-overlay').addEventListener('click',event=>{if(event.target.id==='track-info-overlay')closeTrackInfo();});
document.addEventListener('keydown',event=>{if(event.key!=='Escape')return;if($('#track-info-overlay').classList.contains('open'))closeTrackInfo();else closeTrackContextMenu();});
window.luma?.startupReady?.();
