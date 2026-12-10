'use strict';

// DSD renderer boundary: capability discovery, bitstream state and DSD events.
function setBitstreamMode(on) {
  document.body.classList.toggle('bitstream-active',on);
  $('#volume').disabled=on;$('#volume-btn').disabled=on;
  $('#volume-btn').title=on?'DSD 位流播放时由 DAC 控制音量':'静音';
}
function syncVolumeButton(){
  const button=$('#volume-btn'),muted=audio.muted||audio.volume<=.001;
  button.classList.toggle('muted',muted);button.setAttribute('aria-label',muted?'取消静音':'静音');
  button.title=state.dsdActive?'DSD 位流播放时由 DAC 控制音量':muted?'取消静音':'音量 / 静音';
}
async function loadDsdCapabilities() {
  const select=$('#dsd-driver'),status=$('#dsd-status');
  if(!window.luma?.dsd){select.innerHTML='<option value="">当前版本不支持</option>';status.textContent='位流引擎不可用';return;}
  const info=await luma.dsd.capabilities();
  const drivers=info.drivers||[];state.dsdDriver=info.selected||'';state.dsdMode=info.mode==='shared'?'shared':'exclusive';
  select.innerHTML=drivers.length?drivers.map(name=>`<option value="${esc(name)}" ${name===state.dsdDriver?'selected':''}>${esc(name)}</option>`).join(''):'<option value="">未发现兼容驱动</option>';
  select.disabled=!drivers.length;
  updateDsdModeUi(info.error);
}
function updateDsdModeUi(error=''){
  $$('[data-dsd-mode]').forEach(btn=>{const active=btn.dataset.dsdMode===state.dsdMode;btn.classList.toggle('active',active);btn.setAttribute('aria-pressed',String(active));});
  const status=$('#dsd-status'),shared=state.dsdMode==='shared';
  status.classList.toggle('ok',shared||!!state.dsdDriver);
  status.textContent=shared?'共享兼容 · PCM 24-bit / 176.4 kHz':state.dsdDriver?/DSDTranscoder/i.test(state.dsdDriver)?`${state.dsdDriver} · Native / DoP 位流`:`${state.dsdDriver} · DSD 位流`:(error?`${error} · 播放时自动使用共享兼容`:'未发现 ASIO 驱动 · 播放时自动使用共享兼容');
  $('#dsd-control').disabled=shared||!state.dsdDriver;
}
function handleDsdEvent(event) {
  if(!event)return;
  if(event.event==='ready'){
    state.dsdActive=true;state.dsdShared=false;state.dsdPaused=false;state.dsdTransport=event.transport||'DSD 位流';state.dsdDuration=Number(event.duration)||currentTrack()?.duration||0;state.dsdPosition=Number(event.position)||0;
    setBitstreamMode(true);setPlayIcon(true);$('#quality-badge').textContent=`${currentTrack()?.quality||'DSD'} · ${state.dsdTransport}`;startEnergy();updateProgress();
  }else if(event.event==='progress'){
    state.dsdPosition=Number(event.position)||0;state.dsdDuration=Number(event.duration)||state.dsdDuration;updateProgress();
  }else if(event.event==='ended'){
    state.dsdActive=false;state.dsdShared=false;setBitstreamMode(false);setPlayIcon(false);advanceAfterEnd();
  }else if(event.event==='error'){
    state.dsdActive=false;state.dsdShared=false;state.fallbackInFlight=false;setBitstreamMode(false);setPlayIcon(false);toast(event.message||'DSD 位流输出失败','error');render();
  }
}
