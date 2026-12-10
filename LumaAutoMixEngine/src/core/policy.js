(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.LumaAutomixPolicy=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  function supportsTrack(track,dsdMode){return!!track&&(!track.isDsd||dsdMode==='shared');}
  function canPrepare({current,next,dsdMode,dsdActive,dsdShared}){
    if(!current||!next||dsdActive)return false;
    if(!supportsTrack(current,dsdMode)||!supportsTrack(next,dsdMode))return false;
    if(current.isDsd&&!dsdShared)return false;
    return true;
  }
  function analysisOptions(track,dsdMode){return{allowDsd:!!(track?.isDsd&&dsdMode==='shared'),transport:track?.isDsd?'shared-pcm':'native-file'};}
  return{supportsTrack,canPrepare,analysisOptions};
});
