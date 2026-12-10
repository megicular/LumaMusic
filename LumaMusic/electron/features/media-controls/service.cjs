'use strict';

function createMediaControls({globalShortcut,getWindow}){
  const status={next:false,previous:false,playPause:false};
  const emit=action=>{
    const window=getWindow();
    if(window&&!window.isDestroyed())window.webContents.send('media:key',action);
  };
  function actionForInput(input){
    if(input.type!=='keyDown')return '';
    const key=String(input.key||'').toLowerCase();
    if(['medianexttrack','mediatracknext'].includes(key))return 'next';
    if(['mediaprevioustrack','mediatrackprevious'].includes(key))return 'previous';
    if(['mediaplaypause','mediaplay','mediapause'].includes(key))return 'play-pause';
    return '';
  }
  function attachToWindow(window){
    window.webContents.on('before-input-event',(event,input)=>{
      const action=actionForInput(input);if(!action)return;
      event.preventDefault();emit(action);
    });
  }
  function registerGlobalShortcuts(){
    const register=(accelerator,action)=>{try{return globalShortcut.register(accelerator,()=>emit(action));}catch{return false;}};
    status.next=register('MediaNextTrack','next');
    status.previous=register('MediaPreviousTrack','previous');
    status.playPause=register('MediaPlayPause','play-pause');
    return status;
  }
  function dispatch(action){if(!['next','previous','play-pause'].includes(action))return false;emit(action);return true;}
  function unregister(){globalShortcut.unregisterAll();}
  return {status,dispatch,attachToWindow,registerGlobalShortcuts,unregister};
}

module.exports={createMediaControls};
