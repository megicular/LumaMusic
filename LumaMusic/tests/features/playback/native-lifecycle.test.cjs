'use strict';

const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {spawnSync}=require('node:child_process');
const fs=require('node:fs');
const path=require('node:path');
const {createNativeStartCoordinator}=require('../../../electron/features/playback/native-start-coordinator.cjs');
const {createNativeMediaHook}=require('../../../electron/features/media-controls/native-hook.cjs');

const root=path.resolve(__dirname,'../../..');
const main=fs.readFileSync(path.join(root,'electron/main.cjs'),'utf8');
const runtime=fs.readFileSync(path.join(root,'src/features/automix/runtime.js'),'utf8');
const bootstrap=fs.readFileSync(path.join(root,'src/app/bootstrap.js'),'utf8');
const queue=fs.readFileSync(path.join(root,'src/features/playback/queue-runtime.js'),'utf8');
const html=fs.readFileSync(path.join(root,'src/index.html'),'utf8');
const native=fs.readFileSync(path.join(root,'native/LumaDsdBridge.cs'),'utf8');

assert.match(main,/async function startPcm[\s\S]*await waitForProcessExit\(stopPcm\(\)\);[\s\S]*await waitForProcessExit\(stopDsd\(\)\);/,'PCM starts must wait for the previous PCM and DSD outputs to exit');
assert.match(main,/async function startDsd[\s\S]*await waitForProcessExit\(stopPcm\(\)\);[\s\S]*await waitForProcessExit\(stopDsd\(\)\);/,'DSD starts must wait for the previous outputs to exit');
assert.match(main,/wasActive&&!terminalEvent[\s\S]*event:'playback-stopped'/,'unexpected PCM exits must be forwarded to the renderer');
assert.match(main,/wasActive&&!terminalEvent[\s\S]*phase:'process-exit'/,'unexpected DSD exits must be forwarded to the renderer');
assert.match(runtime,/nativeCancellation:null/,'AutoMix must retain a native cancellation tombstone');
assert.match(runtime,/pending\.playRequest===state\.playRequest&&currentTrack\(\)\?\.id===pending\.currentId/,'late handoff adoption must be scoped to the same playback request');
assert.match(runtime,/completeNativeAutomixHandoff\(event,pending\.prepared\)/,'a late handoff must be able to complete from its tombstone');
assert.match(bootstrap,/event\.event==='error'\|\|event\.event==='playback-stopped'/,'the renderer must handle unexpected native playback stops');
assert.match(html,/Content-Security-Policy/,'the renderer document must declare a CSP');
assert.doesNotMatch(html,/Content-Security-Policy[^>]+unsafe-eval/,'CSP must not allow eval');
assert.doesNotMatch(html,/Content-Security-Policy[^>]+frame-ancestors/,'frame-ancestors must not be declared through a meta CSP');
assert.match(main,/\[['"]ratio['"],['"]limiter\.ratio['"]\]/,'the native bridge must receive the limiter ratio');
assert.match(main,/\[['"]kneeDb['"],['"]limiter\.kneeDb['"]\]/,'the native bridge must receive the limiter knee');
assert.match(main,/\[['"]attackSeconds['"],['"]limiter\.attackSeconds['"]\]/,'the native bridge must receive the limiter attack');
assert.match(native,/LimiterDesiredGain/,'the native bridge must execute the configured limiter curve');
assert.match(native,/limiterAttack\s*=\s*1 - Math\.Exp/,'the native limiter attack must be derived from the recipe');
assert.match(native,/limiterRelease\s*=\s*1 - Math\.Exp/,'the native limiter release must be derived from the recipe');
assert.match(main,/let pending='',settled=false,lastError='',readyEvent=null,readyFallback=0,readyTimer=0/,'PCM readiness timeout must be tracked');
assert.match(main,/let pending='',settled=false,lastError='',readyTimer=0/,'DSD readiness timeout must be tracked');
assert.match(main,/clearTimeout\(readyFallback\);clearTimeout\(readyTimer\)/,'PCM readiness timers must be cleared when the request settles');
assert.match(main,/if\(!settled\)\{settled=true;removeAbort\(\);clearTimeout\(readyTimer\)/,'DSD readiness timer and abort handler must be cleared when the request settles');
assert.match(bootstrap,/stageReturnSnapshot=\{view:state\.view,libraryView:state\.libraryView,albumFilter:state\.albumFilter,artistFilter:state\.artistFilter,search:state\.search,pageTitle/,'entering the visual stage must snapshot the library state');
assert.match(bootstrap,/scroll:\{tracks:\$\('#track-list'\)\.scrollTop,albums:\$\('#album-view'\)\.scrollTop,artists:\$\('#artist-view'\)\.scrollTop\}/,'the visual stage must preserve each library scroll position');
assert.match(bootstrap,/setView\(stageReturnSnapshot\?\.view\|\|state\.libraryView\|\|'all',false\)/,'leaving the visual stage must restore the exact previous view');
assert.match(bootstrap,/stageReturnSnapshot=null;requestAnimationFrame[\s\S]*renderTracks\(true\)/,'the restored virtual list must be rendered at its previous scroll position');
assert.match(bootstrap,/function enterVisualStage\(\)\{\s*if\(document\.body\.classList\.contains\('stage-active'\)\|\|state\.view==='stage'\)return leaveVisualStage\(\)/,'entering the visual stage while already open must become an exit');
assert.match(bootstrap,/function toggleVisualStage\(\)\{return document\.body\.classList\.contains\('stage-active'\)\|\|state\.view==='stage'\?leaveVisualStage\(\):enterVisualStage\(\);\}/,'the small cover must toggle the visual stage');
assert.match(bootstrap,/\$\('#now-cover'\)\.addEventListener\('click',toggleVisualStage\)/,'the small cover click handler must use the toggle');
assert.match(bootstrap,/new Audio\(mediaSessionAnchorUrl\)/,'native playback must keep an active system media-session anchor');
assert.match(bootstrap,/function releaseMediaSessionAnchor\(\)/,'the media-session anchor must be releasable');
assert.match(queue,/releaseMediaSessionAnchor\(\)/,'clearing playback must release the media-session anchor');
assert.match(main,/nativeStartCoordinator\.run\(control=>startPcm/,'PCM starts must be serialized and cancellable');
assert.match(main,/nativeStartCoordinator\.run\(async control=>/,'DSD starts must be serialized and cancellable');
assert.match(bootstrap,/let native=await luma\.pcm\.play[\s\S]*if\(request!==state\.playRequest\)return false;[\s\S]*if\(!native\?\.ok/,'a stale native start must not trigger a compatibility fallback');
assert.match(main,/enable-features','HardwareMediaKeyHandling'/,'Windows media keys must stay on the system media-session path');
assert.match(main,/nativeMediaHook\.start\(\)/,'the native media-key hook must start with the app');
assert.match(main,/nativeMediaHook\.stop\(\)/,'the native media-key hook must stop with the app');

(async()=>{
  if(process.platform==='win32'){
    const bridge=path.join(root,'native/LumaDsdBridge.exe');
    assert.ok(fs.existsSync(bridge),'native media hook requires the compiled bridge');
    const probe=spawnSync(bridge,['--qa-media-hooks'],{encoding:'utf8',timeout:10000});
    assert.equal(probe.status,0,probe.stderr||'native media hook probe failed');
    const event=probe.stdout.trim().split(/\r?\n/).map(line=>JSON.parse(line)).find(item=>item.event==='ready');
    assert.equal(event?.mediaHook,true,'native media hook must install successfully');
  }
  const stream=()=>{const value=new EventEmitter();value.setEncoding=()=>{};return value;};
  const fake=new EventEmitter();fake.stdout=stream();fake.stderr=stream();fake.killed=false;fake.kill=()=>{fake.killed=true;};
  const actions=[];
  const hook=createNativeMediaHook({spawn:()=>fake,getExecutablePath:()=>'C:\\Luma\\LumaDsdBridge.exe',onAction:action=>actions.push(action),platform:'win32'});
  assert.equal(hook.start(),true);
  fake.stdout.emit('data','{"event":"ready","mediaHook":true}\n{"event":"media-key","action":"next"}\n');
  assert.equal(hook.status().ready,true);
  assert.deepEqual(actions,['next']);
  hook.stop();
  assert.equal(fake.killed,true);
  assert.equal(hook.status().running,false);

  const coordinator=createNativeStartCoordinator();
  let releaseFirst,aborted=false;
  const gate=new Promise(resolve=>{releaseFirst=resolve;});
  const first=coordinator.run(async control=>{
    control.onAbort(()=>{aborted=true;});
    await gate;
    return control.isCurrent()?'first':'stale';
  });
  await new Promise(resolve=>setImmediate(resolve));
  const second=coordinator.run(async control=>control.isCurrent()?'second':'stale');
  releaseFirst();
  const results=await Promise.all([first,second]);
  assert.equal(aborted,true,'a newer native start must abort the older request');
  assert.equal(results[0],'stale','the superseded start must not win');
  assert.equal(results[1],'second','the latest native start must run after the stale request is released');
  console.log('native lifecycle and renderer hardening tests passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
