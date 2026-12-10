'use strict';

const fs=require('fs');
const path=require('path');

const AUDIO_CACHE_NAME=/^[a-f0-9]{40}\.flac$/i;
const GIB=1024**3;
function normalizeLimitGb(value){const number=Number(value);return Number.isFinite(number)?Math.max(1,Math.min(20,Math.round(number))):8;}

function createAudioCache({directory,legacyDirectory,getLimitBytes,getProtectedPaths=()=>[]}){
  const target=path.resolve(directory),legacy=path.resolve(legacyDirectory);
  let pending=Promise.resolve();
  const serialize=work=>{const job=pending.then(work);pending=job.catch(()=>{});return job;};
  const protectedSet=()=>new Set((getProtectedPaths()||[]).filter(Boolean).map(value=>path.resolve(value).toLowerCase()));
  async function filesIn(folder){
    let entries;try{entries=await fs.promises.readdir(folder,{withFileTypes:true});}catch(error){if(error.code==='ENOENT')return[];throw error;}
    const files=[];
    for(const entry of entries){if(!entry.isFile()||!AUDIO_CACHE_NAME.test(entry.name))continue;const filePath=path.join(folder,entry.name);try{const stat=await fs.promises.stat(filePath);if(stat.isFile())files.push({filePath,size:stat.size,mtimeMs:stat.mtimeMs});}catch(error){if(error.code!=='ENOENT')throw error;}}
    return files;
  }
  async function inspect(){
    const [shared,old]=await Promise.all([filesIn(target),target.toLowerCase()===legacy.toLowerCase()?[]:filesIn(legacy)]),files=[...shared,...old];
    const maxBytes=Math.max(0,Number(getLimitBytes())||0),sizeBytes=files.reduce((sum,item)=>sum+item.size,0);
    return{directory:target,legacyDirectory:legacy,sizeBytes,maxBytes,fileCount:files.length,overLimit:sizeBytes>maxBytes,files};
  }
  async function migrate(){return serialize(async()=>{
    await fs.promises.mkdir(target,{recursive:true});let moved=0,deduplicated=0,failed=0;
    if(target.toLowerCase()===legacy.toLowerCase())return{moved,deduplicated,failed};
    for(const source of await filesIn(legacy)){
      if(protectedSet().has(source.filePath.toLowerCase()))continue;
      const destination=path.join(target,path.basename(source.filePath));
      try{
        const existing=await fs.promises.stat(destination).catch(error=>{if(error.code==='ENOENT')return null;throw error;});
        if(existing){if(existing.size!==source.size){failed++;continue;}await fs.promises.unlink(source.filePath);deduplicated++;continue;}
        try{await fs.promises.link(source.filePath,destination);}catch(error){if(error.code!=='EXDEV')throw error;await fs.promises.copyFile(source.filePath,destination,fs.constants.COPYFILE_EXCL);}
        await fs.promises.unlink(source.filePath);moved++;
      }catch(error){
        if(error.code==='EEXIST'){
          try{const existing=await fs.promises.stat(destination);if(existing.size===source.size){await fs.promises.unlink(source.filePath);deduplicated++;}else failed++;}catch{failed++;}
        }else failed++;
      }
    }
    return{moved,deduplicated,failed};
  });}
  async function status(){return serialize(async()=>{const {files,...summary}=await inspect();return summary;});}
  async function prune(){return serialize(async()=>{
    let report=await inspect(),remaining=report.sizeBytes;
    if(remaining>report.maxBytes){
      const protectedPaths=protectedSet();
      for(const item of report.files.sort((a,b)=>a.mtimeMs-b.mtimeMs)){
        if(remaining<=report.maxBytes)break;
        if(protectedPaths.has(item.filePath.toLowerCase()))continue;
        try{const current=await fs.promises.stat(item.filePath);if(current.size!==item.size||current.mtimeMs!==item.mtimeMs)continue;await fs.promises.unlink(item.filePath);remaining-=item.size;}catch(error){if(error.code!=='ENOENT')console.warn('Audio cache eviction skipped:',error.message);}
      }
    }
    const {files,...summary}=await inspect();return summary;
  });}
  async function touch(filePath){if(!filePath||path.dirname(path.resolve(filePath)).toLowerCase()!==target.toLowerCase())return;const now=new Date();try{await fs.promises.utimes(filePath,now,now);}catch(error){if(error.code!=='ENOENT')throw error;}}
  return{migrate,status,prune,touch,directory:target};
}

module.exports={createAudioCache,normalizeLimitGb,GIB};
