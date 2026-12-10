'use strict';

let lastMediaTransport={action:'',at:0};
function handleMediaTransport(action){
  const now=performance.now();
  if(lastMediaTransport.action===action&&now-lastMediaTransport.at<320)return;
  lastMediaTransport={action,at:now};
  if(action==='next')next(1);
  else if(action==='previous')previousOrRestart();
  else if(action==='play-pause')$('#play').click();
}

window.luma?.onMediaKey?.(handleMediaTransport);
if('mediaSession'in navigator){
  navigator.mediaSession.setActionHandler('play',()=>{if(state.dsdActive?state.dsdPaused:state.pcmActive?state.pcmPaused:audio.paused)$('#play').click();});
  navigator.mediaSession.setActionHandler('pause',()=>{if(state.dsdActive?!state.dsdPaused:state.pcmActive?!state.pcmPaused:!audio.paused)$('#play').click();});
  navigator.mediaSession.setActionHandler('previoustrack',()=>handleMediaTransport('previous'));
  navigator.mediaSession.setActionHandler('nexttrack',()=>handleMediaTransport('next'));
}
