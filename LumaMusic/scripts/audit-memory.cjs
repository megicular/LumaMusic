'use strict';
// Run with Electron. Uses a copied profile; never writes the user's player settings.
const {app}=require('electron');
const fs=require('fs'),path=require('path');
const variant=process.argv.find(value=>value.startsWith('--audit-case='))?.slice(13)||(process.argv.includes('--audit-anchor-only')?'anchor-only':'playback');
if(!/^[a-z0-9-]{1,64}$/.test(variant))throw new Error('Invalid audit case name');
const auditRoot=path.resolve(__dirname,`../../tmp/luma-memory-audit/${variant}`);
const profile=path.join(auditRoot,'profile');
fs.mkdirSync(profile,{recursive:true});
const original=path.join(process.env.APPDATA,'Luma Music');
for(const file of ['library.json','metadata-cache.json','audio-preferences.json'])if(fs.existsSync(path.join(original,file)))fs.copyFileSync(path.join(original,file),path.join(profile,file));
if(fs.existsSync(path.join(original,'settings')))fs.cpSync(path.join(original,'settings'),path.join(profile,'settings'),{recursive:true});
if(!fs.existsSync(path.join(profile,'cover-cache-v2'))&&fs.existsSync(path.join(original,'cover-cache-v2')))fs.cpSync(path.join(original,'cover-cache-v2'),path.join(profile,'cover-cache-v2'),{recursive:true});
app.setPath('userData',profile);
app.setAppPath(path.resolve(__dirname,'..'));
process.argv.push('--qa-mix-memory'); // Hide the window without invoking the existing QA runner.
const report={variant,samples:[],startedAt:new Date().toISOString()};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
app.on('browser-window-created',(_event,window)=>{
 window.webContents.once('did-finish-load',()=>void(async()=>{
  const snapshot=async phase=>{const state=await window.webContents.executeJavaScript(`(async()=>({...(await luma.memory.status()),renderer:{heap:performance.memory?.usedJSHeapSize,heapTotal:performance.memory?.totalJSHeapSize,dpr:devicePixelRatio,width:innerWidth,height:innerHeight,tracks:state.tracks.length,pcm:state.pcmActive,audioContext:!!audioContext,anchorPlaying:!!mediaSessionAnchor&&!mediaSessionAnchor.paused,stage:document.body.classList.contains('stage-active'),glass:window.liquidGlass?.debug?.(),analysisEntries:automix.analysisCache.size}}))()`);
   report.samples.push({phase,...state});console.log(JSON.stringify({phase,total:state.workingSetMb,processes:state.processes,renderer:state.renderer}));};
  await sleep(10000);await snapshot('startup');
  if(process.argv.includes('--audit-anchor-only')){await window.webContents.executeJavaScript(`ensureMediaSessionAnchor();void 0;`);await sleep(8000);await snapshot('silent-media-anchor-only');return;}
  const ready=await window.webContents.executeJavaScript(`(async()=>{state.mixEnabled=false;cancelAutomix('memory-audit');audio.volume=0;audio.muted=true;const track=state.tracks.find(item=>!item.isDsd&&!item.needsTranscode&&item.duration>160);if(!track)return{ok:false};const ok=await playTrack(track,[track,...state.tracks.filter(item=>item.id!==track.id)]);await luma.pcm.command('volume',0);return{ok,track:{duration:track.duration,sampleRate:track.sampleRate,quality:track.quality}};})()`);report.playback=ready;
  await sleep(10000);await snapshot('playback-no-automix');
  if(!ready.ok||!report.samples.at(-1).renderer.pcm)throw new Error('Audit must use native PCM, not a Chromium fallback');
  if(process.argv.includes('--audit-quick'))return;
  await window.webContents.executeJavaScript(`state.mixEnabled=true;scheduleAutomixPreanalysis();`);
  await sleep(8000);await snapshot('playback-automix');
  await window.webContents.executeJavaScript(`(async()=>{const target=Math.max(1,state.pcmDuration-42);await luma.pcm.command('seek',target);void prepareAutomix();})()`);
  await sleep(10000);await snapshot('automix-armed');
  await window.webContents.executeJavaScript(`(async()=>{state.mixEnabled=false;cancelAutomix('audit-complete');await luma.pcm.command('stop');})()`);
  await sleep(3000);await snapshot('stopped');
 })().catch(error=>report.error=error.stack).finally(()=>{
   if(process.argv.includes('--audit-assert-budget')){
    const first=report.samples[0]?.processes.find(p=>p.type==='GPU'),peak=Math.max(...report.samples.map(sample=>sample.processes.find(p=>p.type==='GPU')?.workingSetMb||0));
    report.gpuGrowthMb=first?Math.round((peak-first.workingSetMb)*10)/10:null;
    report.passed=!report.error&&report.samples.length>=2&&report.samples[1]?.renderer.anchorPlaying===true&&report.gpuGrowthMb!==null&&report.gpuGrowthMb<80;
    console.log(JSON.stringify({passed:report.passed,gpuGrowthMb:report.gpuGrowthMb,error:report.error}));
   }
   fs.writeFileSync(path.join(auditRoot,'report.json'),JSON.stringify(report,null,2));app.exit(report.passed===false?1:0);
 }));
});
setTimeout(()=>{report.error='audit timed out';fs.writeFileSync(path.join(auditRoot,'report.json'),JSON.stringify(report,null,2));app.quit();},90000).unref();
require('../electron/main.cjs');
