'use strict';

const assert=require('assert');
const fs=require('fs');
const os=require('os');
const path=require('path');
const {createAudioCache,normalizeLimitGb}=require('../../../electron/features/library/audio-cache.cjs');

(async()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'luma-audio-cache-'));
  const directory=path.join(root,'shared'),legacyDirectory=path.join(root,'legacy');
  const name=letter=>`${letter.repeat(40)}.flac`;
  const write=(folder,letter,bytes,age)=>{fs.mkdirSync(folder,{recursive:true});const file=path.join(folder,name(letter));fs.writeFileSync(file,Buffer.alloc(bytes,letter));fs.utimesSync(file,new Date(age),new Date(age));return file;};
  try{
    assert.equal(normalizeLimitGb(undefined),8);
    assert.equal(normalizeLimitGb(-1),1);
    assert.equal(normalizeLimitGb(100),20);
    assert.equal(normalizeLimitGb(4.6),5);
    const duplicate=write(directory,'a',100,1000),legacyDuplicate=write(legacyDirectory,'a',100,1000);
    const legacyOnly=write(legacyDirectory,'b',80,2000),old=write(directory,'c',70,3000),active=write(directory,'d',60,4000);
    fs.writeFileSync(path.join(legacyDirectory,'personal.flac'),'do not touch');
    const cache=createAudioCache({directory,legacyDirectory,getLimitBytes:()=>180,getProtectedPaths:()=>[active]});
    const migrated=await cache.migrate();
    assert.equal(migrated.failed,0);
    assert.equal(fs.existsSync(legacyDuplicate),false,'same-key duplicate should be removed');
    assert.equal(fs.existsSync(legacyOnly),false,'unique legacy cache should be moved');
    assert.equal(fs.existsSync(path.join(directory,name('b'))),true);
    assert.equal(fs.existsSync(path.join(legacyDirectory,'personal.flac')),true,'unrecognized files must be untouched');
    const status=await cache.prune();
    assert.equal(fs.existsSync(duplicate),false,'oldest unprotected file evicted first');
    assert.equal(fs.existsSync(path.join(directory,name('b'))),false);
    assert.equal(fs.existsSync(old),true);
    assert.equal(fs.existsSync(active),true,'active playback source must survive pruning');
    assert.equal(status.sizeBytes,130);
    assert.equal(status.maxBytes,180);
    await cache.touch(old);
    assert.ok(fs.statSync(old).mtimeMs>fs.statSync(active).mtimeMs,'cache use should update LRU recency');
    const oversized=write(directory,'e',300,5000);
    const protectedCache=createAudioCache({directory,legacyDirectory,getLimitBytes:()=>50,getProtectedPaths:()=>[oversized]});
    const over=await protectedCache.prune();
    assert.equal(fs.existsSync(oversized),true,'a playing file may temporarily exceed the cap');
    assert.equal(over.overLimit,true);
    console.log('Audio cache migration and limit tests passed.');
  }finally{fs.rmSync(root,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
