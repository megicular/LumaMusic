'use strict';

const crypto=require('crypto');
const {ENGINE_VERSION,CONFIG_SCHEMA_VERSION}=require('../constants.cjs');
const {DEFAULT_CONFIG,validateConfig,getSettingsSchema}=require('./schema.js');

function safeClientId(value){
  const source=String(value||'').trim();if(!source)throw Object.assign(new Error('clientId 不能为空'),{code:'INVALID_CLIENT_ID'});
  const readable=source.replace(/[^a-zA-Z0-9._-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,64);
  return readable||`client-${crypto.createHash('sha1').update(source).digest('hex').slice(0,12)}`;
}
function createConfigSession(options={}){
  const clientId=safeClientId(options.clientId),onChange=typeof options.onChange==='function'?options.onChange:null;
  let record={schemaVersion:CONFIG_SCHEMA_VERSION,engineVersion:ENGINE_VERSION,revision:Math.max(0,Number(options.revision)||0),values:validateConfig(options.initialConfig||{})};
  function snapshot(){return{clientId,schemaVersion:CONFIG_SCHEMA_VERSION,engineVersion:ENGINE_VERSION,revision:record.revision,values:{...record.values},schema:getSettingsSchema(),persistence:'host'};}
  async function notify(reason){const value=snapshot();if(onChange)await onChange(value,reason);return value;}
  async function load(){return snapshot();}
  function get(){return snapshot();}
  async function update(patch){const candidate={...(patch||{})};if(Object.hasOwn(candidate,'matchWindowSeconds')&&!Object.hasOwn(candidate,'fallbackDurationSeconds')&&record.values.fallbackDurationSeconds>Number(candidate.matchWindowSeconds))candidate.fallbackDurationSeconds=Number(candidate.matchWindowSeconds);const safe=validateConfig(candidate,{partial:true,base:record.values});record={...record,revision:record.revision+1,values:validateConfig({...record.values,...safe})};return notify('update');}
  async function replace(values,revision=record.revision){record={schemaVersion:CONFIG_SCHEMA_VERSION,engineVersion:ENGINE_VERSION,revision:Math.max(0,Number(revision)||0),values:validateConfig(values||{})};return notify('replace');}
  async function reset(){record={schemaVersion:CONFIG_SCHEMA_VERSION,engineVersion:ENGINE_VERSION,revision:record.revision+1,values:{...DEFAULT_CONFIG}};return notify('reset');}
  async function exportPreset(){return{type:'luma-automix-preset',schemaVersion:CONFIG_SCHEMA_VERSION,engineVersion:ENGINE_VERSION,values:{...record.values}};}
  async function importPreset(preset){const value=typeof preset==='string'?JSON.parse(preset):preset;if(!value||value.type!=='luma-automix-preset')throw Object.assign(new Error('不是有效的 Luma AutoMix 预设'),{code:'INVALID_PRESET'});record={schemaVersion:CONFIG_SCHEMA_VERSION,engineVersion:ENGINE_VERSION,revision:record.revision+1,values:validateConfig(value.values||{})};return notify('import');}
  return{clientId,load,get,update,replace,reset,exportPreset,importPreset};
}

module.exports={createConfigSession,safeClientId};
