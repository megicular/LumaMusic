'use strict';

const fs=require('fs');
const path=require('path');

async function runHandoffQa(app,mainWindow){
  const reportFile=path.join(app.getPath('temp'),'luma-music-handoff-qa.json');
  try{
    const report=await mainWindow.webContents.executeJavaScript(`(async()=>{
      const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      const until=async(test,timeout=45000)=>{const started=Date.now();while(Date.now()-started<timeout){if(await test())return true;await wait(80);}return false;};
      await until(()=>state.tracks.length>2&&!state.enriching,20000);
      const regular=state.tracks.filter(track=>!track.isDsd&&!track.needsTranscode&&track.duration>14).sort((a,b)=>a.duration-b.duration),pool=regular.filter(track=>track.duration<70);
      if(pool.length<3)throw new Error('Need three regular tracks between 14 and 70 seconds for native chained handoff QA');
      const first=pool.find(track=>/\.flac$/i.test(track.filePath))||pool[0];
      const second=pool.find(track=>track.id!==first.id&&/\.(?:mp3|m4a|aac|ogg|opus)$/i.test(track.filePath))||pool.find(track=>track.id!==first.id&&track.sampleRate!==first.sampleRate)||pool.find(track=>track.id!==first.id);
      const third=pool.find(track=>track.id!==first.id&&track.id!==second.id&&track.sampleRate!==second.sampleRate)||pool.find(track=>track.id!==first.id&&track.id!==second.id);
      const tracks=[first,second,third];window.__lumaForceWebAudioQa=false;window.__lumaForceAutomixWindowQa=true;state.mixEnabled=true;setPlayMode('loop',false);audio.muted=true;
      if(!await playTrack(first,tracks))throw new Error('Failed to start native outgoing QA track');
      if(!await until(()=>state.pcmActive,8000))throw new Error('Native PCM did not start');
      const pcmPid=async()=>{const status=await luma.memory.status();return status.pcm?.pid||status.processes?.find(item=>item.type==='PCM Bridge')?.pid||0;};
      const initialPid=await pcmPid();
      const runLeg=async(expectedTrack)=>{
        const durationBefore=Number(state.pcmDuration)||Number(currentTrack()?.duration)||45,seekTarget=null;
        void prepareAutomix();const armed=await until(()=>automix.prepared?.native||automix.lastStatus==='failed'||automix.lastStatus==='stale-native-arm',30000);const prepared=automix.prepared;if(!armed||!prepared?.native||prepared.track.id!==expectedTrack.id)throw new Error('Native transition did not arm: '+JSON.stringify({armed,status:automix.lastStatus,error:automix.lastError,preparedNative:prepared?.native,preparedTrack:prepared?.track?.id,expectedTrack:expectedTrack.id,current:currentTrack()?.id,serial:automix.serial,preparing:automix.preparing}));
        const requestId=prepared.requestId,introOffset=Number(prepared.recipe.introOffset)||0,startAt=Number(prepared.recipe.startAt)||0,duration=Number(prepared.recipe.duration)||0,sourcePid=await pcmPid();
        const positionBeforeWait=Number(state.pcmPosition)||0,started=await until(()=>automix.nativeActive&&automix.prepared?.requestId===requestId,Math.max(12000,(durationBefore+4)*1000));
        const webAudioUnused=!audio.src&&state.pcmActive;
        const handedOff=started&&await until(()=>currentTrack()?.id===expectedTrack.id&&!automix.active&&state.pcmActive,Math.max(12000,(duration+4)*1000));
        await wait(350);const position=Number(state.pcmPosition)||0,targetPid=await pcmPid(),nativeStatus=(await luma.memory.status()).pcm;
        return{requestId,started,handedOff,webAudioUnused,durationBefore,seekTarget,positionBeforeWait,startAt,duration,introOffset,position,pcmDuration:Number(state.pcmDuration)||0,pcmActive:state.pcmActive,pcmPaused:state.pcmPaused,currentId:currentTrack()?.id,lastStatus:automix.lastStatus,lastError:automix.lastError,nativeStatus,sourcePid,targetPid,sameProcess:!!sourcePid&&sourcePid===targetPid,notRestarted:position>=Math.max(.2,introOffset-.1)};
      };
      const firstLeg=await runLeg(second);if(!firstLeg.handedOff)throw new Error('First native AutoMix handoff did not finish: '+JSON.stringify(firstLeg));
      const secondLeg=await runLeg(third);if(!secondLeg.handedOff)throw new Error('Second native AutoMix handoff did not finish: '+JSON.stringify(secondLeg));
      const tailPrepared=await until(()=>automix.prepared?.native&&automix.prepared?.track?.id===first.id,10000),tailRecipe=automix.prepared?.recipe,tailRequestId=automix.prepared?.requestId||'',tailIntroOffset=Number(tailRecipe?.introOffset)||0,tailStarted=tailPrepared&&await until(()=>automix.nativeActive,10000),tailHandoff=tailStarted&&await until(()=>currentTrack()?.id===first.id&&!automix.active&&state.pcmActive,25000);
      await wait(350);const tailPosition=Number(state.pcmPosition)||0,tailNativeStatus=(await luma.memory.status()).pcm,finalPid=await pcmPid(),tailNotRestarted=tailPosition>=Math.max(.2,tailIntroOffset-.1),passed=firstLeg.started&&firstLeg.handedOff&&firstLeg.webAudioUnused&&firstLeg.sameProcess&&firstLeg.notRestarted&&secondLeg.started&&secondLeg.handedOff&&secondLeg.webAudioUnused&&secondLeg.sameProcess&&secondLeg.notRestarted&&tailPrepared&&tailStarted&&tailHandoff&&tailNotRestarted&&initialPid===finalPid;
      const result={passed,architecture:'single-native-wasapi-process',formats:tracks.map(track=>({extension:track.filePath.split('.').pop()?.toLowerCase(),sampleRate:track.sampleRate,bitsPerSample:track.bitsPerSample})),initialPid,finalPid,processPreserved:initialPid===finalPid,first:firstLeg,second:secondLeg,tail:{prepared:tailPrepared,started:tailStarted,handoff:tailHandoff,requestId:tailRequestId,introOffset:tailIntroOffset,position:tailPosition,notRestarted:tailNotRestarted,nativeStatus:tailNativeStatus}};
      state.mixEnabled=false;cancelAutomix('qa-complete');if(state.pcmActive)await luma.pcm.command('stop');return result;
    })()`);
    await fs.promises.writeFile(reportFile,JSON.stringify(report,null,2),'utf8');
  }catch(error){
    await fs.promises.writeFile(reportFile,JSON.stringify({error:error.stack||error.message},null,2),'utf8').catch(()=>{});
  }finally{
    setTimeout(()=>app.quit(),120);
  }
}

module.exports={runHandoffQa};
