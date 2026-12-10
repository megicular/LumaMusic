'use strict';

const fs=require('fs');
const path=require('path');

async function runNativeRuntimeQa(app,window){
  const directory=path.join(app.getPath('temp'),'luma-music-native-runtime-qa'),reportFile=path.join(directory,'report.json');
  await fs.promises.mkdir(directory,{recursive:true});
  try{
    const report=await window.webContents.executeJavaScript(`(async()=>{
      const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      const until=async(test,timeout=30000)=>{const started=Date.now();while(Date.now()-started<timeout){const value=await test();if(value)return value;await wait(100);}return null;};
      await until(()=>state.tracks.length>1,20000);
      const candidates=state.tracks.filter(track=>!track.isDsd&&Number(track.duration)>100);
      if(candidates.length<2)throw new Error('Need two regular tracks longer than 100 seconds');
      const first=candidates.find(track=>/\\.(?:flac|mp3|m4a|aac|ogg|opus)$/i.test(track.filePath))||candidates[0];
      const second=candidates.find(track=>track.id!==first.id)||candidates[1];
      window.__lumaForceWebAudioQa=false;window.__lumaForceAutomixWindowQa=false;state.mixEnabled=true;setPlayMode('loop',false);audio.muted=true;
      if(!await playTrack(first,[first,second]))throw new Error('Failed to start native PCM track');
      if(!await until(()=>state.pcmActive,10000))throw new Error('Native PCM did not start');
      await luma.pcm.command('volume',0);
      const target=Math.max(5,Number(state.pcmDuration)-34),bar=document.getElementById('progress').getBoundingClientRect();
      seekFromPointer({clientX:bar.left+bar.width*(target/Number(state.pcmDuration))},true);
      const seekHeld=await until(()=>Math.abs(Number(state.pcmPosition)-target)<2,8000);
      const automatic=await until(()=>automix.lastStatus==='prepared-native'||automix.active||automix.lastStatus==='failed'||automix.lastStatus==='stale-native-arm',45000);
      const deliberatelyCancelled=automatic&&automix.lastStatus==='prepared-native'&&!!(await luma.pcm.command('cancel-transition'))?.ok;
      const transitionStarted=automatic&&automix.lastStatus!=='failed'&&await until(()=>automix.active||automix.lastStatus==='failed',45000);
      const status=await luma.memory.status();
      const recovered=(Number(status.pcm?.eventCounts?.['transition-cancelled'])||0)>=1&&(Number(status.pcm?.eventCounts?.['transition-armed'])||0)>=2;
      const result={passed:!!seekHeld&&!!automatic&&deliberatelyCancelled&&recovered&&!!transitionStarted&&automix.active,first:{id:first.id,filePath:first.filePath,duration:first.duration},second:{id:second.id,filePath:second.filePath,duration:second.duration},target,seekHeld:!!seekHeld,position:state.pcmPosition,pcmDuration:state.pcmDuration,automatic:!!automatic,deliberatelyCancelled,recovered,transitionStarted:!!transitionStarted,automix:{status:automix.lastStatus,error:automix.lastError,preparing:automix.preparing,planned:!!automix.planned,prepared:!!automix.prepared,native:!!automix.prepared?.native,recipe:automix.prepared?.recipe?{startAt:automix.prepared.recipe.startAt,duration:automix.prepared.recipe.duration,introOffset:automix.prepared.recipe.introOffset}:null},pcm:status.pcm};
      state.mixEnabled=false;cancelAutomix('qa-complete');await luma.pcm.command('stop');return result;
    })()`);
    await fs.promises.writeFile(reportFile,JSON.stringify(report,null,2),'utf8');
  }catch(error){await fs.promises.writeFile(reportFile,JSON.stringify({error:error.stack||error.message},null,2),'utf8').catch(()=>{});}
  finally{setTimeout(()=>app.quit(),120);}
}

module.exports={runNativeRuntimeQa};
