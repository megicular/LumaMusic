'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {EventEmitter}=require('node:events');
const {resolveDsdPlayback}=require('../../../electron/features/playback/dsd-routing.cjs');
const {waitForProcessExit}=require('../../../electron/features/playback/process-lifecycle.cjs');

class FakeChild extends EventEmitter{
  constructor(){super();this.exitCode=null;this.killed=false;}
  kill(){this.killed=true;this.exitCode=0;this.emit('exit',0);this.emit('close',0);return true;}
}

(async()=>{
  const child=new FakeChild(),started=Date.now();
  await waitForProcessExit(child,{graceMs:5,timeoutMs:100});
  assert.equal(child.killed,true,'stale PCM process was not terminated before DSD handoff');
  assert.ok(Date.now()-started<100,'PCM shutdown exceeded the DSD handoff budget');

  const root=path.resolve(__dirname,'../../..');
  const renderer=fs.readFileSync(path.join(root,'src/app/bootstrap.js'),'utf8');
  const dsdBranch=renderer.slice(renderer.indexOf('if(track.isDsd){'),renderer.indexOf('if(state.dsdActive||currentTrack()?.isDsd)'));
  assert.ok(dsdBranch.indexOf("await luma?.pcm?.command?.('stop')")>=0,'DSD renderer branch must stop PCM');
  assert.ok(dsdBranch.indexOf("await luma?.pcm?.command?.('stop')")<dsdBranch.indexOf('luma?.dsd?.play'),'PCM must stop before DSD starts');
  assert.match(dsdBranch,/state\.pcmActive=false;state\.pcmPaused=false;state\.pcmPosition=0;state\.pcmDuration=0/,'stale PCM renderer state must be cleared');

  const main=fs.readFileSync(path.join(root,'electron/main.cjs'),'utf8');
  const handler=main.slice(main.indexOf("ipcMain.handle('dsd:play'"),main.indexOf("ipcMain.handle('dsd:command'"));
  assert.ok(handler.indexOf('await waitForProcessExit(stopDsd())')>=0,'main process must await the previous DSD output before routing playback');
  assert.ok(handler.indexOf('await stopPcmForDsdSwitch()')>=0,'main process must await PCM shutdown for every DSD mode');
  assert.match(handler,/routeDsdPlayback\(/,'DSD playback must use the shared routing entry point');
  assert.match(main,/async function routeDsdPlayback[\s\S]*resolveDsdPlayback\(/,'DSD playback route must use the shared-fallback policy');
  assert.match(renderer,/result\.fallbackFromExclusive/,'the renderer must explain automatic shared DSD fallback');
  const dsdRuntime=fs.readFileSync(path.join(root,'src/features/dsd/runtime.js'),'utf8');
  assert.match(dsdRuntime,/播放时自动使用共享兼容/,'DSD settings must explain automatic shared fallback');
  const dsdCommand=main.slice(main.indexOf("ipcMain.handle('dsd:command'"),main.indexOf("ipcMain.handle('system:graphics'"));
  assert.match(dsdCommand,/routeDsdPlayback\(/,'DSD seek must use the shared-fallback routing policy');
  assert.doesNotMatch(dsdCommand,/return startDsd\(/,'DSD seek must not bypass shared-fallback routing');
  assert.match(renderer,/void playTrack\(track,null,\{resumeAt:position\}\)/,'DSD seek in the renderer must restart through the normal DSD route');

  let sharedPrepared=0,exclusiveStarted=0;
  const sharedMode=await resolveDsdPlayback({
    mode:'shared',
    driver:'',
    prepareShared:async()=>{sharedPrepared++;return{ok:true,filePath:'shared.flac',playbackQuality:'PCM'};},
    startExclusive:async()=>{exclusiveStarted++;return{ok:true};},
  });
  assert.equal(sharedMode.shared,true);
  assert.equal(sharedMode.ok,true);
  assert.equal(sharedPrepared,1);
  assert.equal(exclusiveStarted,0);

  sharedPrepared=0;exclusiveStarted=0;
  const noDriver=await resolveDsdPlayback({
    mode:'exclusive',
    driver:'',
    prepareShared:async()=>{sharedPrepared++;return{ok:true,filePath:'shared.flac'};},
    startExclusive:async()=>{exclusiveStarted++;return{ok:true};},
  });
  assert.equal(noDriver.shared,true);
  assert.equal(noDriver.fallbackFromExclusive,true);
  assert.equal(noDriver.fallbackReason,'no-asio-driver');
  assert.equal(sharedPrepared,1);
  assert.equal(exclusiveStarted,0);

  sharedPrepared=0;exclusiveStarted=0;
  const exclusive=await resolveDsdPlayback({
    mode:'exclusive',
    driver:'DSDTranscoder',
    prepareShared:async()=>{sharedPrepared++;return{ok:true};},
    startExclusive:async()=>{exclusiveStarted++;return{ok:true,transport:'DSD 位流 · ASIO'};},
  });
  assert.equal(exclusive.ok,true);
  assert.equal(exclusive.transport,'DSD 位流 · ASIO');
  assert.equal(sharedPrepared,0);
  assert.equal(exclusiveStarted,1);

  sharedPrepared=0;exclusiveStarted=0;
  const failedExclusive=await resolveDsdPlayback({
    mode:'exclusive',
    driver:'DSDTranscoder',
    prepareShared:async()=>{sharedPrepared++;return{ok:true,filePath:'shared.flac'};},
    startExclusive:async()=>{exclusiveStarted++;return{ok:false,error:'device rejected DoP'};},
  });
  assert.equal(failedExclusive.shared,true);
  assert.equal(failedExclusive.fallbackReason,'exclusive-failed');
  assert.equal(failedExclusive.exclusiveError,'device rejected DoP');
  assert.equal(sharedPrepared,1);
  assert.equal(exclusiveStarted,1);
  console.log('PCM to DSD source-switch tests passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
