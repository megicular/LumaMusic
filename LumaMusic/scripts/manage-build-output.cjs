'use strict';

const fs=require('fs');
const path=require('path');

const root=path.resolve(__dirname,'..');
const dist=path.join(root,'dist');
const unpacked=path.join(dist,'win-unpacked');
const portable=path.join(root,'portable');
const executable=path.join(unpacked,'Luma Music.exe');

function assertInsideRoot(target){
  const relative=path.relative(root,target);
  if(relative.startsWith('..')||path.isAbsolute(relative))throw new Error(`Refusing to modify path outside project: ${target}`);
}
function remove(target){
  assertInsideRoot(target);
  fs.rmSync(target,{recursive:true,force:true});
}
function cleanDist(){
  remove(dist);
  console.log('Removed stale dist output.');
}
function cleanPortable(){
  remove(portable);
  console.log('Removed stale portable output.');
}
function syncPortable(){
  if(!fs.existsSync(executable))throw new Error(`Packaged executable is missing: ${executable}`);
  remove(portable);
  fs.cpSync(unpacked,portable,{recursive:true,force:true,errorOnExist:false});
  console.log('Portable output rebuilt from dist/win-unpacked.');
}

const command=process.argv[2];
if(command==='clean-dist')cleanDist();
else if(command==='clean-portable')cleanPortable();
else if(command==='sync-portable')syncPortable();
else throw new Error('Usage: node scripts/manage-build-output.cjs <clean-dist|clean-portable|sync-portable>');
