'use strict';

const fs=require('fs');
const path=require('path');
const {spawnSync}=require('child_process');
const esbuild=require('esbuild');
const root=path.resolve(__dirname,'..'),dist=path.join(root,'dist'),browser=path.join(dist,'browser'),sidecar=path.join(dist,'sidecar');
function browserBuild(entry,outfile,globalName){esbuild.buildSync({entryPoints:[path.join(root,entry)],outfile:path.join(root,outfile),bundle:true,format:'iife',globalName,platform:'browser',target:['chrome120'],minify:false,sourcemap:false,legalComments:'none'});}
async function main(){
  fs.rmSync(dist,{recursive:true,force:true});fs.mkdirSync(browser,{recursive:true});fs.mkdirSync(sidecar,{recursive:true});
  browserBuild('src/browser/core-entry.js','dist/browser/core.umd.js','LumaAutoMixBundle');browserBuild('src/browser/web-entry.js','dist/browser/web-audio-executor.umd.js','LumaAutoMixWebBundle');browserBuild('src/ui/settings-panel.js','dist/browser/settings-panel.umd.js','LumaAutoMixSettingsPanelBundle');
  fs.copyFileSync(path.join(root,'src/web/transition-clock-worklet.js'),path.join(browser,'transition-clock-worklet.js'));
  esbuild.buildSync({entryPoints:[path.join(root,'src/sidecar/server.cjs')],outfile:path.join(sidecar,'server.cjs'),bundle:true,format:'cjs',platform:'node',target:['node20'],external:['ffmpeg-static','mpg123-decoder'],legalComments:'none'});
  if(process.argv.includes('--sea')){
    const win=path.join(dist,'win-x64');fs.mkdirSync(win,{recursive:true});const blob=path.join(sidecar,'sea-prep.blob'),config=path.join(sidecar,'sea-config.json'),exe=path.join(win,'LumaAutoMixSidecar.exe');
    fs.writeFileSync(config,JSON.stringify({main:path.join(sidecar,'server.cjs'),output:blob,disableExperimentalSEAWarning:true,useSnapshot:false,useCodeCache:false},null,2));
    const sea=spawnSync(process.execPath,['--experimental-sea-config',config],{stdio:'inherit'});if(sea.status!==0)throw new Error(`Node SEA blob generation failed (${sea.status})`);fs.copyFileSync(process.execPath,exe);
    const {inject}=require('postject');await inject(exe,'NODE_SEA_BLOB',fs.readFileSync(blob),{sentinelFuse:'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2',overwrite:true});const ffmpeg=require('ffmpeg-static');fs.copyFileSync(ffmpeg,path.join(win,'ffmpeg.exe'));
    fs.rmSync(blob,{force:true});fs.rmSync(config,{force:true});
  }
  console.log('Luma AutoMix Engine build complete.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
