'use strict';

const assert=require('assert');
const fs=require('fs');
const os=require('os');
const path=require('path');
const {COVER_SIZES,loadCacheRecord,saveCacheRecord,createCoverStore,parseCoverRequest,legacyCoverPath}=require('../../../electron/features/library/cover-cache.cjs');

(async()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'luma-cover-v2-')),directory=path.join(root,'cover-cache-v2'),metadataFile=path.join(root,'metadata-cache.json'),legacyDirectory=path.join(root,'cover-cache');
  try{
    fs.writeFileSync(metadataFile,JSON.stringify({song:{signature:'1:2',data:{title:'Song'}}}));const record=loadCacheRecord(metadataFile);assert.equal(record.legacy,true);assert.ok(record.entries.song);
    saveCacheRecord(metadataFile,record);const reloaded=loadCacheRecord(metadataFile);assert.equal(reloaded.schemaVersion,2);assert.equal(reloaded.legacy,false);assert.ok(reloaded.revision>0);
    let decodeCount=0,resizeCount=0;const nativeImage={createFromBuffer(){decodeCount++;return{isEmpty:()=>false,getSize:()=>({width:2000,height:1000}),resize(options){resizeCount++;return{toJPEG:()=>Buffer.from(`${options.width}x${options.height}`)};}};}};
    const store=createCoverStore({directory,nativeImage}),bytes=Buffer.from('one shared album cover'),first=await store.store(bytes),second=await store.store(bytes);assert.equal(first,second);assert.match(first,/^luma:\/\/cover\/[a-f0-9]{64}$/);assert.equal(decodeCount,1);assert.equal(resizeCount,3);
    const hash=first.split('/').pop();for(const size of COVER_SIZES)assert.ok(fs.existsSync(path.join(directory,`${hash}-${size}.jpg`)));
    const request=parseCoverRequest(`${first}?size=96`,directory);assert.equal(request.size,96);assert.equal(request.hash,hash);assert.equal(parseCoverRequest(`${first}?size=97`,directory),null);assert.equal(parseCoverRequest('luma://cover/../../secret?size=96',directory),null);
    fs.mkdirSync(legacyDirectory,{recursive:true});const old=path.join(legacyDirectory,'old.jpg');fs.writeFileSync(old,'old');const oldUrl='luma://media/'+encodeURIComponent(path.resolve(old));assert.equal(legacyCoverPath(oldUrl,legacyDirectory),path.resolve(old));assert.equal(legacyCoverPath('luma://media/'+encodeURIComponent(path.join(root,'outside.jpg')),legacyDirectory),'');
    console.log('Cover cache v2 tests passed.');
  }finally{fs.rmSync(root,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
