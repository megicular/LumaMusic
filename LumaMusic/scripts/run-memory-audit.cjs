'use strict';
const fs=require('fs'),path=require('path'),{spawnSync}=require('child_process');
const args=process.argv.slice(2),variant=args.find(arg=>arg.startsWith('--audit-case='))?.slice(13)||(args.includes('--audit-anchor-only')?'anchor-only':'playback');
if(!/^[a-z0-9-]{1,64}$/.test(variant))throw new Error('Invalid audit case name');
const workspace=path.resolve(__dirname,'../..');
const profile=path.resolve(workspace,'tmp/luma-memory-audit',variant,'profile');
if(!profile.startsWith(path.join(workspace,'tmp/luma-memory-audit')+path.sep))throw new Error('Audit profile escapes its workspace');
try{
  const result=spawnSync(require('electron'),[path.join(__dirname,'audit-memory.cjs'),...args],{cwd:path.resolve(__dirname,'..'),stdio:'inherit',windowsHide:true,timeout:100000});
  process.exitCode=result.status??1;
}finally{
  fs.rmSync(profile,{recursive:true,force:true,maxRetries:4,retryDelay:250});
}
