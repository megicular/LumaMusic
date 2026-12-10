'use strict';

const TRACK_ROW_HEIGHT=72;
const QUEUE_ROW_HEIGHT=71;
let queueVirtualStart=-1,queueVirtualEnd=-1,queueRenderSignature='';

function setLoading(on, label='正在读取本地音乐…') {
  state.loading=on;
  $('#library-summary').textContent=on ? label : state.view==='albums'&&state.tracks.length ? `${$('#album-view').dataset.count||0} 张专辑` : `${state.tracks.length} 首歌曲 · ${state.roots.length} 个音乐目录${state.enriching?' · 正在后台整理标签':''}`;
  $('#rescan-btn').disabled=on;$('#add-folder-btn').disabled=on;$$('#folder-list [data-remove-folder]').forEach(button=>button.disabled=on);$('#rescan-btn').classList.toggle('is-spinning',on);syncHomeShuffleButton();
}
async function loadLibrary(action='library') {
  if(!window.luma){setLoading(false);render();return;}
  const labels={add:'正在扫描新音乐目录…',scan:'正在重新读取音乐标签…',library:'正在读取本地音乐…'};
  setLoading(true,labels[action]||labels.library);
  try{
    const data=action==='add'?await luma.addFolder():action==='scan'?await luma.rescan():await luma.library();
    state.tracks=data.tracks||[];state.roots=data.roots||[];state.enriching=!!data.scanning;render();renderFolders();
  }catch(error){console.error(error);toast('读取曲库失败，请检查目录权限','error');}
  finally{setLoading(false);}
}
function filteredTracks(){
  let list=state.tracks.slice();
  if(state.view==='albumDetail')list=list.filter(track=>track.album===state.albumFilter&&(state.albumArtistFilter===null||track.artist===state.albumArtistFilter));
  if(state.view==='artistDetail')list=list.filter(track=>track.artist===state.artistFilter);
  if(state.view==='recent')list.sort((a,b)=>b.addedAt-a.addedAt);
  const query=state.search.trim().toLocaleLowerCase();
  if(query)list=list.filter(track=>`${track.title} ${track.artist} ${track.album} ${track.format} ${track.quality}`.toLocaleLowerCase().includes(query));
  return list;
}
function render(){
  const empty=!state.tracks.length,showingAlbums=state.view==='albums',showingArtists=state.view==='artists';
  syncHomeShuffleButton();
  $('#empty-state').classList.toggle('hidden',!empty);$('#library-view').classList.toggle('hidden',empty||showingAlbums||showingArtists);$('#album-view').classList.toggle('hidden',empty||!showingAlbums);$('#album-toolbar').classList.toggle('hidden',empty||!showingAlbums);$('#artist-view').classList.toggle('hidden',empty||!showingArtists);$('#back-btn').classList.toggle('hidden',!['albumDetail','artistDetail'].includes(state.view));
  if(!showingAlbums)releaseCoverReferences($('#album-view'));if(!showingArtists)releaseCoverReferences($('#artist-view'));if(empty){releaseCoverReferences($('#track-list'),true);releaseCoverReferences($('#album-view'),true);releaseCoverReferences($('#artist-view'),true);$('#track-list').innerHTML='';$('#album-view').innerHTML='';$('#artist-view').innerHTML='';return;}
  if(!showingAlbums&&!state.loading)$('#library-summary').textContent=`${state.tracks.length} 首歌曲 · ${state.roots.length} 个音乐目录${state.enriching?' · 正在后台整理标签':''}`;
  state.visible=filteredTracks();if(showingAlbums)renderAlbums();else if(showingArtists)renderArtists();else renderTracks();
}
function renderTracks(force=true){
  const now=currentTrack(),list=$('#track-list'),rowHeight=TRACK_ROW_HEIGHT;
  const count=Math.max(14,Math.ceil((list.clientHeight||610)/rowHeight)+16),start=Math.max(0,Math.floor(list.scrollTop/rowHeight)-8),end=Math.min(state.visible.length,start+count);
  if(!force&&start===state.virtualStart&&end===state.virtualEnd)return;
  state.virtualStart=start;state.virtualEnd=end;
  const rows=state.visible.slice(start,end).map((track,offset)=>{
    const index=start+offset,playing=now?.id===track.id,selected=state.selectedId===track.id,preparing=playing&&state.fallbackInFlight;
    const indexContent=playing?'<span class="row-number row-signal" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 12v7m5-14v14m6-10v10m5-6v6"/></svg></span>':`<span class="row-number">${String(index+1).padStart(2,'0')}</span><span class="row-play"><svg viewBox="0 0 24 24"><path d="m8 5 11 7-11 7z"/></svg></span>`;
    return `<div class="track-row ${playing?'playing':''} ${selected?'selected':''} ${preparing?'is-preparing':''}" data-track-id="${track.id}" tabindex="0" role="button" aria-label="播放 ${esc(track.title)}">
      <span class="track-index">${indexContent}</span>
      <div class="track-main"><div class="cover" ${coverLazyAttrs(track,96)}>${coverInner(track)}</div><div class="track-text"><div class="track-title">${esc(track.title)}</div><div class="track-artist">${esc(track.artist)}</div></div></div>
      <div class="track-album">${esc(track.album)}</div><span class="quality" title="${esc(track.quality||'')}">${esc(track.quality||'—')}</span><span class="track-duration">${duration(track.duration)}</span>
      <button class="more" data-reveal="${track.id}" title="在文件夹中显示" aria-label="在文件夹中显示"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg></button></div>`;
  }).join('');
  releaseCoverReferences(list,true);list.innerHTML=state.visible.length?`<div class="virtual-spacer" style="height:${start*rowHeight}px"></div>${rows}<div class="virtual-spacer" style="height:${Math.max(0,(state.visible.length-end)*rowHeight)}px"></div>`:'<div class="empty-state"><p>没有找到符合条件的歌曲。</p></div>';observeLazyCovers(list);
}
function albumGroups(){
  const map=new Map();
  for(const track of state.visible){
    const key=`${track.album}\0${track.artist}`,added=Number(track.addedAt)||0,group=map.get(key);
    if(group){
      group.count++;
      group.added=Math.max(group.added,added);
      if(!group.cover&&track.cover)group.cover=track.cover;
    }else map.set(key,{name:track.album,artist:track.artist,cover:track.cover,count:1,added});
  }
  const order=$('#album-sort').value,byTitle=(a,b)=>a.name.localeCompare(b.name,'zh-CN');
  return [...map.values()].sort(order==='recent'?(a,b)=>b.added-a.added||byTitle(a,b):byTitle);
}
function renderAlbums(){
  const view=$('#album-view'),now=currentTrack(),albums=albumGroups();
  view.dataset.count=String(albums.length);$('#library-summary').textContent=`${albums.length} 张专辑`;
  releaseCoverReferences(view,true);
  view.innerHTML=albums.length?albums.map(album=>{
    const playing=now?.album===album.name&&now?.artist===album.artist;
    return `<article class="album-card${playing?' is-playing':''}" data-album="${esc(album.name)}" data-album-artist="${esc(album.artist)}" tabindex="0" role="button" ${playing?'aria-current="true" ':''}aria-label="打开专辑 ${esc(album.name)}"><div class="album-art" ${coverLazyAttrs(album,384)}>${coverInner(album)}<span class="album-open" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m9 5 8 7-8 7z"/></svg></span></div><strong>${esc(album.name)}</strong><span>${esc(album.artist)} · ${album.count} 首</span></article>`;
  }).join(''):'<div class="empty-state"><p>没有找到符合条件的专辑。</p></div>';
  observeLazyCovers(view);
}
function artistGroups(){
  const map=new Map();
  filteredTracks().forEach(track=>{const name=track.artist||'未知歌手';if(!map.has(name))map.set(name,{name,cover:track.cover,tracks:[],albums:new Set()});const group=map.get(name);group.tracks.push(track);if(track.album)group.albums.add(track.album);if(!group.cover&&track.cover)group.cover=track.cover;});
  return[...map.values()].sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'));
}
function renderArtists(){
  const view=$('#artist-view');releaseCoverReferences(view,true);view.innerHTML=artistGroups().map(artist=>`<article class="artist-card" data-artist="${esc(artist.name)}" tabindex="0" role="button" aria-label="打开歌手 ${esc(artist.name)}"><div class="artist-art" ${coverLazyAttrs(artist,384)}>${coverInner(artist)}</div><div class="artist-copy"><strong>${esc(artist.name)}</strong><span>${artist.albums.size} 张专辑 · ${artist.tracks.length} 首</span></div></article>`).join('');observeLazyCovers(view);
}
function renderFolders(){
  $('#folder-list').innerHTML=state.roots.length?state.roots.map(root=>`<div class="folder-item"><span title="${esc(root)}">${esc(root)}</span><button class="folder-remove-button" type="button" data-remove-folder="${esc(root)}" title="仅从曲库移除，不删除本地文件" aria-label="从曲库移除 ${esc(root)}，不会删除本地文件"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/></svg><span>移除</span></button></div>`).join(''):'<div class="folder-item folder-item-empty"><span>尚未添加音乐目录</span></div>';
}
function renderQueue(force=false){
  const label=$('#queue-order-label');if(label)label.textContent=state.playMode==='shuffle'?'随机顺序 · 已锁定':state.playMode==='single'?'当前队列 · 单曲循环':'CURRENT ORDER';
  const locate=$('#queue-locate-current');if(locate)locate.disabled=state.current<0||!state.queue.length;
  const list=$('#queue-list'),panel=$('#queue-panel');
  if(!panel.classList.contains('open')){
    if(queueVirtualStart!==-1||list.childElementCount){releaseCoverReferences(list,true);list.innerHTML='';}
    queueVirtualStart=-1;queueVirtualEnd=-1;queueRenderSignature='';return;
  }
  if(!state.queue.length){releaseCoverReferences(list,true);list.innerHTML='<div class="folder-item"><span>队列为空</span></div>';queueVirtualStart=0;queueVirtualEnd=0;queueRenderSignature='empty';return;}
  const count=Math.max(10,Math.ceil((panel.clientHeight||620)/QUEUE_ROW_HEIGHT)+8),listOffset=Math.max(0,list.offsetTop||0),requestedStart=Math.max(0,Math.floor(Math.max(0,panel.scrollTop-listOffset)/QUEUE_ROW_HEIGHT)-4),maxStart=Math.max(0,state.queue.length-count),start=Math.min(requestedStart,maxStart),end=Math.min(state.queue.length,start+count),visible=state.queue.slice(start,end),signature=`${start}|${end}|${state.current}|${state.queue.length}|${visible.map(track=>track.id).join('|')}`;
  if(!force&&start===queueVirtualStart&&end===queueVirtualEnd&&signature===queueRenderSignature)return;
  queueVirtualStart=start;queueVirtualEnd=end;queueRenderSignature=signature;
  const rows=visible.map((track,offset)=>{const index=start+offset;return`<div class="queue-item ${index===state.current?'playing':''}" data-queue-index="${index}" draggable="true" tabindex="0" aria-label="${esc(track.title)}，队列第 ${index+1} 首"><span class="queue-drag-handle" title="拖动改变顺序"><svg viewBox="0 0 12 18"><circle cx="3" cy="4" r="1.2"/><circle cx="9" cy="4" r="1.2"/><circle cx="3" cy="9" r="1.2"/><circle cx="9" cy="9" r="1.2"/><circle cx="3" cy="14" r="1.2"/><circle cx="9" cy="14" r="1.2"/></svg></span><em class="queue-position">${String(index+1).padStart(2,'0')}</em><div class="cover" ${coverLazyAttrs(track,96)}>${coverInner(track)}</div><div><strong>${esc(track.title)}</strong><span>${esc(track.artist)}</span></div><small>${duration(track.duration)}</small><button class="queue-remove" type="button" data-queue-remove="${index}" title="从当前队列移除" aria-label="从当前队列移除 ${esc(track.title)}">×</button></div>`;}).join('');
  releaseCoverReferences(list,true);list.innerHTML=`<div class="virtual-spacer" style="height:${start*QUEUE_ROW_HEIGHT}px"></div>${rows}<div class="virtual-spacer" style="height:${Math.max(0,(state.queue.length-end)*QUEUE_ROW_HEIGHT)}px"></div>`;observeLazyCovers(list);
}
