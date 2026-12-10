'use strict';

const fs=require('fs');
const path=require('path');
const crypto=require('crypto');

const COVER_SCHEMA_VERSION=2;
const COVER_SIZES=Object.freeze([96,384,1024]);
const COVER_HASH_PATTERN=/^[a-f0-9]{64}$/;

function atomicWrite(filePath,data){
  fs.mkdirSync(path.dirname(filePath),{recursive:true});
  const temporary=`${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(temporary,data);
  try{fs.renameSync(temporary,filePath);}catch(error){try{fs.rmSync(temporary,{force:true});}catch{}throw error;}
}

function loadCacheRecord(filePath){
  try{
    const value=JSON.parse(fs.readFileSync(filePath,'utf8'));
    if(value?.schemaVersion===COVER_SCHEMA_VERSION&&value.entries&&typeof value.entries==='object'){
      return {schemaVersion:COVER_SCHEMA_VERSION,revision:Number(value.revision)||0,entries:value.entries,legacy:false};
    }
    if(value&&typeof value==='object'&&!Array.isArray(value))return {schemaVersion:COVER_SCHEMA_VERSION,revision:0,entries:value,legacy:true};
  }catch{}
  return {schemaVersion:COVER_SCHEMA_VERSION,revision:0,entries:{},legacy:false};
}

function saveCacheRecord(filePath,record){
  const next={schemaVersion:COVER_SCHEMA_VERSION,revision:(Number(record.revision)||0)+1,entries:record.entries||{}};
  atomicWrite(filePath,Buffer.from(JSON.stringify(next),'utf8'));
  record.schemaVersion=next.schemaVersion;record.revision=next.revision;record.legacy=false;
  return record;
}

function coverUrl(hash){return COVER_HASH_PATTERN.test(String(hash||''))?`luma://cover/${hash}`:'';}
function variantPath(directory,hash,size){
  const safeSize=COVER_SIZES.includes(Number(size))?Number(size):0;
  if(!COVER_HASH_PATTERN.test(String(hash||''))||!safeSize)return '';
  return path.join(directory,`${hash}-${safeSize}.jpg`);
}
function parseCoverRequest(urlValue,directory){
  try{
    const url=urlValue instanceof URL?urlValue:new URL(String(urlValue));
    const hash=decodeURIComponent(url.pathname.replace(/^\//,'')).toLowerCase();
    const size=Number(url.searchParams.get('size')||384);
    if(url.hostname!=='cover'||!COVER_HASH_PATTERN.test(hash)||!COVER_SIZES.includes(size))return null;
    return {hash,size,filePath:variantPath(directory,hash,size)};
  }catch{return null;}
}

function fitSize(width,height,maxSize){
  const w=Math.max(1,Number(width)||1),h=Math.max(1,Number(height)||1),scale=Math.min(1,maxSize/Math.max(w,h));
  return {width:Math.max(1,Math.round(w*scale)),height:Math.max(1,Math.round(h*scale))};
}

function createCoverStore({directory,nativeImage}){
  if(!nativeImage)throw new Error('nativeImage is required');
  function hasAll(hash){return COVER_SIZES.every(size=>fs.existsSync(variantPath(directory,hash,size)));}
  async function store(buffer){
    const bytes=Buffer.from(buffer||[]);if(!bytes.length)return '';
    const hash=crypto.createHash('sha256').update(bytes).digest('hex');
    if(hasAll(hash))return coverUrl(hash);
    const image=nativeImage.createFromBuffer(bytes);
    if(!image||image.isEmpty())throw new Error('Unsupported cover image');
    const dimensions=image.getSize();
    await fs.promises.mkdir(directory,{recursive:true});
    for(const size of COVER_SIZES){
      const target=variantPath(directory,hash,size);if(fs.existsSync(target))continue;
      const fitted=fitSize(dimensions.width,dimensions.height,size);
      const resized=image.resize({...fitted,quality:'good'});
      atomicWrite(target,resized.toJPEG(size===1024?86:82));
    }
    return coverUrl(hash);
  }
  return {store,hasAll};
}

function legacyCoverPath(value,legacyDirectory){
  try{
    const url=new URL(String(value||''));if(url.protocol!=='luma:'||url.hostname!=='media')return '';
    const candidate=path.resolve(decodeURIComponent(url.pathname.replace(/^\//,'')));
    const base=path.resolve(legacyDirectory),relative=path.relative(base,candidate);
    return relative&&!relative.startsWith('..')&&!path.isAbsolute(relative)?candidate:'';
  }catch{return '';}
}

module.exports={COVER_SCHEMA_VERSION,COVER_SIZES,COVER_HASH_PATTERN,atomicWrite,loadCacheRecord,saveCacheRecord,coverUrl,variantPath,parseCoverRequest,fitSize,createCoverStore,legacyCoverPath};
