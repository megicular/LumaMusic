(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.TheAudioBeatEngine=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const clamp01=value=>Math.max(0,Math.min(1,Number(value)||0));
  function bandRms(data,sampleRate,fftSize,hz0,hz1){
    const binHz=sampleRate/fftSize,a=Math.max(1,Math.floor(hz0/binHz)),b=Math.min(data.length-1,Math.ceil(hz1/binHz));let sum=0,count=0;
    for(let i=a;i<=b;i++){const value=data[i]/255;sum+=value*value;count++;}return count?Math.sqrt(sum/count):0;
  }
  function follow(current,next,dt,upTau,downTau){const tau=next>current?upTau:downTau;return current+(next-current)*(1-Math.exp(-dt/Math.max(.001,tau)));}
  class BeatEngine{
    constructor(){this.reset(0);}
    reset(time=0){
      this.rt={subFast:0,subSlow:0,lowFast:0,lowSlow:0,bodyFast:0,bodySlow:0,vocalFast:0,vocalSlow:0,snapFast:0,snapSlow:0,prevSub:0,prevLow:0,prevBody:0,prevVocal:0,prevSnap:0,prevRms:0,onsetAvg:.012,onsetPeak:.060,subPeak:.14,lowPeak:.18,bodyPeak:.16,vocalPeak:.16,snapPeak:.14,lastHitAt:-10,tempoGap:0,tempoConfidence:0,beatCount:0,primedFrames:0,warmupUntil:time+1.15,pulse:0,score:0};
      this.smoothBass=this.smoothMid=this.smoothTreble=this.smoothEnergy=this.prevEnergy=0;this.bassPeak=.12;this.midPeak=.10;this.treblePeak=.08;this.energyPeak=.10;this.beatPulse=0;
    }
    realtime(frame){
      const {frequencyData,timeData,sampleRate,fftSize,time}=frame,dt=Math.max(.001,Math.min(.08,frame.dt||.016)),rt=this.rt;
      const sub=bandRms(frequencyData,sampleRate,fftSize,38,74),kick=bandRms(frequencyData,sampleRate,fftSize,52,165),body=bandRms(frequencyData,sampleRate,fftSize,165,420),vocal=bandRms(frequencyData,sampleRate,fftSize,420,2600),snap=bandRms(frequencyData,sampleRate,fftSize,1800,9200),low=Math.min(1,kick*.86+sub*.42);
      let rms=0;for(let i=0;i<timeData.length;i++){const value=(timeData[i]-128)/128;rms+=value*value;}rms=Math.sqrt(rms/Math.max(1,timeData.length));
      rt.subFast=follow(rt.subFast,sub,dt,.018,.064);rt.subSlow=follow(rt.subSlow,sub,dt,.320,.520);rt.lowFast=follow(rt.lowFast,low,dt,.016,.070);rt.lowSlow=follow(rt.lowSlow,low,dt,.300,.540);rt.bodyFast=follow(rt.bodyFast,body,dt,.020,.082);rt.bodySlow=follow(rt.bodySlow,body,dt,.360,.600);rt.vocalFast=follow(rt.vocalFast,vocal,dt,.026,.090);rt.vocalSlow=follow(rt.vocalSlow,vocal,dt,.340,.580);rt.snapFast=follow(rt.snapFast,snap,dt,.012,.060);rt.snapSlow=follow(rt.snapSlow,snap,dt,.300,.520);
      rt.subPeak=Math.max(rt.subPeak*Math.pow(.990,dt*60),sub,.045);rt.lowPeak=Math.max(rt.lowPeak*Math.pow(.989,dt*60),low,.060);rt.bodyPeak=Math.max(rt.bodyPeak*Math.pow(.990,dt*60),body,.040);rt.vocalPeak=Math.max(rt.vocalPeak*Math.pow(.990,dt*60),vocal,.040);rt.snapPeak=Math.max(rt.snapPeak*Math.pow(.990,dt*60),snap,.035);
      const subFlux=Math.max(0,sub-rt.prevSub),lowFlux=Math.max(0,low-rt.prevLow),bodyFlux=Math.max(0,body-rt.prevBody),vocalFlux=Math.max(0,vocal-rt.prevVocal),snapFlux=Math.max(0,snap-rt.prevSnap),rmsFlux=Math.max(0,rms-rt.prevRms),subRise=Math.max(0,rt.subFast-rt.subSlow),lowRise=Math.max(0,rt.lowFast-rt.lowSlow),bodyRise=Math.max(0,rt.bodyFast-rt.bodySlow),vocalRise=Math.max(0,rt.vocalFast-rt.vocalSlow),snapRise=Math.max(0,rt.snapFast-rt.snapSlow);
      const drumOnset=subRise*.88+subFlux*.66+lowRise*1.62+lowFlux*1.34,musicalOnset=bodyRise*.34+bodyFlux*.24+vocalRise*.52+vocalFlux*.36+snapRise*.08+snapFlux*.06+rmsFlux*.20,onset=drumOnset+musicalOnset*.16;
      rt.onsetAvg=follow(rt.onsetAvg,onset,dt,1.10,1.10);rt.onsetPeak=Math.max(rt.onsetPeak*Math.pow(.988,dt*60),onset,.032);
      const floor=rt.onsetAvg*.84,score=clamp01((onset-floor)/Math.max(.014,rt.onsetPeak-floor)),subNorm=clamp01(sub/Math.max(.045,rt.subPeak*.70)),lowNorm=clamp01(low/Math.max(.060,rt.lowPeak*.72)),bodyNorm=clamp01(body/Math.max(.045,rt.bodyPeak*.72)),vocalNorm=clamp01(vocal/Math.max(.045,rt.vocalPeak*.72)),snapNorm=clamp01(snap/Math.max(.040,rt.snapPeak*.72));
      rt.primedFrames++;const gapFromLast=time-rt.lastHitAt,expectedGap=rt.tempoGap>0?rt.tempoGap:0,phaseWindow=expectedGap?Math.max(.055,Math.min(.105,expectedGap*.16)):0,tempoDue=expectedGap>0&&gapFromLast>expectedGap-phaseWindow&&gapFromLast<expectedGap+phaseWindow,lowPresence=Math.max(lowNorm,subNorm*.74),lowAttack=lowRise+lowFlux*.72+subRise*.58+subFlux*.40,lowDominance=low/Math.max(.001,vocal*.84+body*.36+snap*.10),lowFluxDominance=(lowFlux+subFlux*.58)/Math.max(.001,vocalFlux*.72+bodyFlux*.42+snapFlux*.16),voiceMask=vocalNorm>.58&&lowDominance<.86&&lowFluxDominance<1.10;
      let drumGate=lowPresence>.38&&lowAttack>Math.max(.014,rt.onsetAvg*.34)&&!voiceMask;drumGate=drumGate&&(lowDominance>.72||lowFluxDominance>1.02||subNorm>.56);
      const strongTransient=drumGate&&score>.54&&drumOnset>rt.onsetAvg*.84,kickTransient=drumGate&&score>.40&&lowAttack>Math.max(.018,rt.onsetAvg*.46),tempoAssist=tempoDue&&rt.tempoConfidence>.42&&drumGate&&score>.22&&lowAttack>Math.max(.016,rt.onsetAvg*.34),hasTempoLock=expectedGap>=.42&&expectedGap<=.88&&rt.tempoConfidence>.38,lockedWindow=hasTempoLock?Math.max(.070,Math.min(.110,expectedGap*.16)):0,gapRaw=time-rt.lastHitAt;
      let candidateHit=strongTransient||kickTransient||tempoAssist,rhythmAccept=false;if(time<rt.warmupUntil||rt.primedFrames<18)candidateHit=false;
      if(candidateHit){if(rt.lastHitAt<0)rhythmAccept=strongTransient&&score>.62&&lowPresence>.48;else if(hasTempoLock){const one=Math.abs(gapRaw-expectedGap),two=Math.abs(gapRaw-expectedGap*2);rhythmAccept=one<=lockedWindow&&(kickTransient||strongTransient)||two<=lockedWindow*1.35&&strongTransient&&score>.58||gapRaw>expectedGap*1.55&&strongTransient&&lowPresence>.44;}else rhythmAccept=gapRaw>=.46&&strongTransient&&score>.58&&lowPresence>.44;}
      let hit=candidateHit&&rhythmAccept,minGap=hasTempoLock?Math.max(.4,Math.min(.54,expectedGap*.72)):.46;if(hit&&gapRaw<minGap)hit=false;
      rt.prevSub=sub;rt.prevLow=low;rt.prevBody=body;rt.prevVocal=vocal;rt.prevSnap=snap;rt.prevRms=rms;rt.score=score;rt.pulse*=Math.pow(.18,dt);rt.tempoConfidence*=Math.pow(.996,dt*60);
      if(!hit)return {hit:false,score,low:lowNorm,body:bodyNorm,vocal:vocalNorm,snap:snapNorm,rms};
      if(rt.lastHitAt>0){let gap=time-rt.lastHitAt;while(gap>.88)gap*=.5;while(gap<.42)gap*=2;if(gap>=.42&&gap<=.88){rt.tempoGap=rt.tempoGap?rt.tempoGap*.78+gap*.22:gap;rt.tempoConfidence=Math.min(1,rt.tempoConfidence+(tempoAssist?.04:.18));}}
      rt.lastHitAt=time;rt.beatCount++;const strength=clamp01(.24+score*.36+lowPresence*.34+Math.min(1.25,lowDominance)*.07+rmsFlux*.95);rt.pulse=Math.max(rt.pulse,strength);
      return {hit:true,time,strength,confidence:clamp01(score*.62+lowPresence*.26+rt.tempoConfidence*.12),low:Math.max(.05,lowPresence),body:Math.max(.02,bodyNorm*.62),snap:Math.max(.02,snapNorm),tempoGap:rt.tempoGap,score,rms};
    }
    process(frame){
      const dt=Math.max(.001,Math.min(.08,frame.dt||.016)),frequencyData=frame.frequencyData,timeData=frame.timeData,mainFrequencyData=frame.mainFrequencyData||frequencyData,mainTimeData=frame.mainTimeData||timeData,sampleRate=frame.sampleRate||44100,fftSize=frame.fftSize||2048;
      let bKick=bandRms(mainFrequencyData,sampleRate,fftSize,38,165),mid=bandRms(mainFrequencyData,sampleRate,fftSize,3000,6000),treble=bandRms(mainFrequencyData,sampleRate,fftSize,6000,Math.min(18000,sampleRate*.46)),rms=0;for(let i=0;i<mainTimeData.length;i++){const value=(mainTimeData[i]-128)/128;rms+=value*value;}rms=Math.sqrt(rms/Math.max(1,mainTimeData.length));
      this.bassPeak=Math.max(this.bassPeak*.994,bKick,.030);this.midPeak=Math.max(this.midPeak*.993,mid,.026);this.treblePeak=Math.max(this.treblePeak*.992,treble,.018);this.energyPeak=Math.max(this.energyPeak*.995,rms,.030);
      const rb=Math.min(1,Math.pow(bKick/Math.max(.038,this.bassPeak*.66),.78)),rm=Math.min(1,Math.pow(mid/Math.max(.025,this.midPeak*.70),.86)),rt=Math.min(1,Math.pow(treble/Math.max(.020,this.treblePeak*.74),.92)),re=Math.min(1,Math.pow(rms/Math.max(.034,this.energyPeak*.68),.82)),live=this.realtime(frame);
      this.beatPulse*=Math.pow(.36,dt);let onset=false;if(live.hit){this.beatPulse=Math.max(this.beatPulse,Math.min(.62,live.strength*.68));onset=true;}
      const scheduled=frame.scheduledBeat;if(scheduled){const strength=typeof scheduled==='number'?scheduled:Math.max(Number(scheduled.strength)||0,Number(scheduled.impact)||0);this.beatPulse=Math.max(this.beatPulse,Math.min(.78,.14+strength*.64));onset=true;}
      const env=(previous,next,attack,release)=>previous+(next-previous)*(next>previous?attack:release);this.smoothBass=env(this.smoothBass,Math.min(.82,rb*.78+re*.025),.28,.075);this.smoothMid=env(this.smoothMid,Math.min(.68,rm*.64+re*.025),.18,.060);this.smoothTreble=env(this.smoothTreble,Math.min(.56,rt*.54),.18,.055);this.smoothEnergy=env(this.smoothEnergy,Math.min(.72,re),.16,.055);this.prevEnergy=this.prevEnergy*.88+re*.12;
      return {bass:Math.min(.9,this.smoothBass*1.05+this.beatPulse*.18),mid:Math.min(.72,this.smoothMid*1.12),treble:Math.min(.62,this.smoothTreble*1.20),energy:Math.max(this.smoothEnergy,this.beatPulse*.30),beat:this.beatPulse,onset,realtimeHit:live.hit,tempoGap:this.rt.tempoGap,tempoConfidence:this.rt.tempoConfidence};
    }
  }
  return {VERSION:'the-audio-player-rt-v1',BeatEngine,bandRms};
});
