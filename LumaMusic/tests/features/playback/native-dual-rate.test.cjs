'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path');
const {execFileSync}=require('node:child_process');
const native=path.resolve(__dirname,'../../../native'),temporary=fs.mkdtempSync(path.join(os.tmpdir(),'luma-dual-rate-'));
try{
  const wave=Buffer.alloc(44+48000*6*4);wave.write('RIFF');wave.writeUInt32LE(wave.length-8,4);wave.write('WAVEfmt ',8);wave.writeUInt32LE(16,16);wave.writeUInt16LE(1,20);wave.writeUInt16LE(2,22);wave.writeUInt32LE(48000,24);wave.writeUInt32LE(192000,28);wave.writeUInt16LE(4,32);wave.writeUInt16LE(16,34);wave.write('data',36);wave.writeUInt32LE(wave.length-44,40);
  for(let i=0;i<48000*6;i++){const sample=Math.round(Math.sin(2*Math.PI*330*i/48000)*7000);wave.writeInt16LE(sample,44+i*4);wave.writeInt16LE(sample,46+i*4);}
  const file=path.join(temporary,'tone.wav');fs.writeFileSync(file,wave);
  const harness=path.join(temporary,'Probe.cs'),exe=path.join(temporary,'Probe.exe');
  fs.writeFileSync(harness,`using System; using LumaDsdBridge;
internal static class DualRateProbe {
 static void Check(bool ok,string message){if(!ok)throw new Exception(message);}
 static NativeTransitionRequest Request(string file,double start){return new NativeTransitionRequest{
  requestId="dual",incomingId="next",incomingPath=file,recipeVersion=1,executorContractVersion=2,kind="beatmatch",
  startAt=start,duration=2,incomingDelay=0,incomingDuration=2,introOffset=0,playbackRate=1.1,outgoingPlaybackRate=.9,maxPlaybackRateShift=.15,
  rateEnvelope=new NativeRateEnvelope{enter=.14,settle=.72,correction=0},curves=new NativeTransitionCurves{fadeOut=new double[]{1,1},fadeIn=new double[]{0,0},playbackRate=new double[]{1,1},outgoingPlaybackRate=new double[]{1,1}},
  limiter=new NativeTransitionLimiter{thresholdDb=-.45,ratio=3,kneeDb=1,attackSeconds=.008,releaseSeconds=.16},
  pitchPreservation=new NativePitchPreservation{enabled=true,required=true,mode="time-stretch"}};}
 public static int Main(string[] args){
  float[] samples=new float[128];
  using(var provider=new NativeAutomixProvider(args[0],48000,0,args[1])){
   string error;Check(provider.Arm(Request(args[0],.25),out error),error);int crossings=0,frames=0;double previous=0;bool measured=false;int handoffs=0;
   while(provider.TotalOutputFrames<48000*3){
    double before=provider.CurrentPosition;long frame=provider.TotalOutputFrames;int read=provider.Read(samples,0,samples.Length);Check(read>0,"unexpected EOF");
    double time=frame/48000.0;
    if(time>.85&&time<1.35){
     double rate=(provider.CurrentPosition-before)*48000/(read/2);Check(Math.Abs(rate-.9)<.002,"outgoing deck did not slow to .9: "+rate);
     for(int i=0;i<read;i+=2){if(previous<=0&&samples[i]>0)crossings++;previous=samples[i];frames++;}measured=true;
    }
    double duration;double audible=provider.PositionAtFrame(provider.TotalOutputFrames,out duration);
    Check(Math.Abs(audible-provider.CurrentPosition)<.0001,"source progress drifted from native audio clock");
    foreach(string item in provider.TakeEvents(provider.TotalOutputFrames))if(item.Contains("\\\"handoff\\\"")){
      handoffs++;Check(Math.Abs(provider.CurrentPosition-2.158)<.012,"incoming source position ignored the rate ramps: "+provider.CurrentPosition);
    }
    if(handoffs>0)break;
   }
   double pitch=crossings*48000.0/frames;Check(measured&&Math.Abs(pitch-330)<5,"outgoing pitch changed: "+pitch);Check(handoffs==1,"missing handoff");
   Check(provider.Arm(Request(args[0],provider.CurrentPosition+.1),out error),error);
   for(int i=0;i<600;i++)provider.Read(samples,0,samples.Length);
   Check(provider.TransitionActive,"cancel fixture did not enter transition");Check(provider.CancelTransition("test"),"cancel failed");
   for(int i=0;i<40;i++)provider.Read(samples,0,samples.Length);
   double start=provider.CurrentPosition;for(int i=0;i<75;i++)provider.Read(samples,0,samples.Length);
   Check(Math.Abs(provider.CurrentPosition-start-.1)<.001,"cancel did not restore unity rate");
  }
  Console.WriteLine("Native dual-deck rate, outgoing pitch, progress, handoff and cancellation passed");return 0;
 }
}`);
  const compiler=path.join(process.env.WINDIR,'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
  execFileSync(compiler,['/nologo','/target:exe','/platform:x64','/optimize+','/main:DualRateProbe',`/out:${exe}`,'/reference:System.Web.Extensions.dll',`/reference:${path.join(native,'NAudio.dll')}`,path.join(native,'LumaDsdBridge.cs'),harness],{encoding:'utf8',windowsHide:true});
  fs.copyFileSync(path.join(native,'NAudio.dll'),path.join(temporary,'NAudio.dll'));
  const result=execFileSync(exe,[file,require('ffmpeg-static')],{encoding:'utf8',windowsHide:true,timeout:30000});assert.match(result,/cancellation passed/);console.log(result.trim());
}finally{fs.rmSync(temporary,{recursive:true,force:true});}
