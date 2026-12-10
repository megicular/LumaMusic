'use strict';

const fs=require('fs');
const path=require('path');
const crypto=require('crypto');
const {spawn}=require('child_process');

const DSD_EXTENSIONS=new Set(['.dsf','.dff']);
const TRANSCODE_EXTENSIONS=new Set(['.wma','.aiff','.aif','.ape','.wv']);
function resolveBinary(value){return typeof value==='function'?value():value;}
function createSourcePreparer({ffmpegPath,cacheDir,isAllowed=()=>true,spawnProcess=spawn}){
  const jobs=new Map();
  function convert(input,output,isDsd){return new Promise((resolve,reject)=>{
    const binary=resolveBinary(ffmpegPath);if(!binary)return reject(Object.assign(new Error('FFmpeg 不可用'),{code:'FFMPEG_UNAVAILABLE'}));
    const args=['-y','-hide_banner','-loglevel','error','-i',input,'-map','0:a:0','-vn','-c:a','flac','-sample_fmt','s32','-compression_level','5'];if(isDsd)args.push('-ar','176400');args.push(output);
    const child=spawnProcess(binary,args,{windowsHide:true});let error='';child.stderr?.on('data',data=>error+=data.toString());child.on('error',reject);child.on('close',code=>code===0?resolve():reject(Object.assign(new Error(error||`FFmpeg ${code}`),{code:'TRANSCODE_FAILED'})));
  });}
  async function prepare(track,options={}){
    const requested=String(track?.filePath||'').trim();if(!requested)throw Object.assign(new Error('歌曲缺少 filePath'),{code:'INVALID_TRACK'});
    const filePath=path.resolve(requested);if(!isAllowed(filePath))throw Object.assign(new Error('文件不在允许访问的音乐目录中'),{code:'FILE_NOT_ALLOWED'});
    let stat;try{stat=await fs.promises.stat(filePath);}catch(error){if(error?.code==='ENOENT')throw Object.assign(new Error('音频文件不存在'),{code:'FILE_NOT_FOUND'});throw error;}
    if(!stat.isFile())throw Object.assign(new Error('音频路径不是文件'),{code:'INVALID_TRACK'});
    const ext=path.extname(filePath).toLowerCase(),isDsd=!!track?.isDsd||DSD_EXTENSIONS.has(ext),force=!!options.forceTranscode||!!track?.needsTranscode||TRANSCODE_EXTENSIONS.has(ext)||isDsd;
    if(isDsd&&options.dsdMode!=='shared')throw Object.assign(new Error('DSD 位流独占模式不支持智能过渡'),{code:'UNSUPPORTED_DSD_EXCLUSIVE'});
    if(!force)return{ok:true,filePath,converted:false,playbackQuality:null,format:{sampleRate:Number(track?.sampleRate)||0,bitsPerSample:Number(track?.bitsPerSample)||0,isDsd:false}};
    const directory=path.resolve(typeof cacheDir==='function'?cacheDir():cacheDir);await fs.promises.mkdir(directory,{recursive:true});const key=crypto.createHash('sha1').update(`${filePath}|${stat.size}|${stat.mtimeMs}|${isDsd?'dsd-pcm-v2':'compat-v1'}`).digest('hex'),output=path.join(directory,`${key}.flac`);
    const hasOutput=async()=>{try{return(await fs.promises.stat(output)).size>0;}catch(error){if(error?.code==='ENOENT')return false;throw error;}};
    if(!await hasOutput()){
      if(!jobs.has(key))jobs.set(key,(async()=>{const temp=path.join(directory,`.${key}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.partial.flac`);try{await convert(filePath,temp,isDsd);try{await fs.promises.rename(temp,output);}catch(error){if(!await hasOutput())throw error;}}finally{await fs.promises.unlink(temp).catch(()=>{});jobs.delete(key);}})());
      await jobs.get(key);
    }
    return{ok:true,filePath:output,converted:true,playbackQuality:isDsd?'PCM · 24-bit / 176.4 kHz':'FLAC · 24-bit',format:{sampleRate:isDsd?176400:Number(track?.sampleRate)||0,bitsPerSample:24,isDsd:false}};
  }
  return{prepare,status:()=>({activeJobs:jobs.size})};
}

module.exports={createSourcePreparer,DSD_EXTENSIONS,TRANSCODE_EXTENSIONS};
