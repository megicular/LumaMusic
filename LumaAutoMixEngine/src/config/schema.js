(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.LumaAutoMixSettings=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const CONFIG_SCHEMA_VERSION=3;
  const DEFAULT_CONFIG=Object.freeze({
    enabled:true,
    matchWindowSeconds:20,
    maxRateShiftPercent:15,
    beatmatchConfidencePercent:62,
    phraseBlendConfidencePercent:38,
    maxTempoGapPercent:32,
    fallbackDurationSeconds:8,
    vocalProtectionPercent:100,
    formatMismatchHeadroomPercent:82,
    analysisCacheLimitMb:512,
  });
  const SETTINGS_SCHEMA=Object.freeze([
    {key:'enabled',group:'basic',type:'boolean',default:true,label:'启用智能过渡',description:'允许引擎预分析下一首并在合适节点执行智能过渡。'},
    {key:'matchWindowSeconds',group:'basic',type:'integer',min:5,max:60,step:1,unit:'秒',default:20,label:'智能过渡搜索范围',description:'在上一首结尾与下一首开头各自允许搜索节点的范围。'},
    {key:'maxRateShiftPercent',group:'basic',type:'integer',min:5,max:40,step:1,unit:'±%',default:15,label:'最大调速幅度',description:'只在智能过渡期间生效，正常播放始终保持 100%。'},
    {key:'beatmatchConfidencePercent',group:'expert',type:'integer',min:50,max:85,step:1,unit:'%',default:62,label:'智能锁拍可信度',description:'达到该可信度后才允许通过过渡期调速锁拍。'},
    {key:'phraseBlendConfidencePercent',group:'expert',type:'integer',min:25,max:60,step:1,unit:'%',default:38,label:'智能乐句可信度',description:'达到该可信度后使用乐句过渡，必须低于智能锁拍阈值。'},
    {key:'maxTempoGapPercent',group:'expert',type:'integer',min:4,max:40,step:1,unit:'%',default:32,label:'最大节奏差',description:'节奏差超过该范围时不进行锁拍调速。'},
    {key:'fallbackDurationSeconds',group:'expert',type:'integer',min:2,max:20,step:1,unit:'秒',default:8,label:'普通淡入淡出时长',description:'无法找到可靠节点时使用的安全过渡时长，不会超过搜索范围。'},
    {key:'vocalProtectionPercent',group:'expert',type:'integer',min:0,max:150,step:5,unit:'%',default:100,label:'人声重叠保护',description:'数值越高，双人声重叠越容易退回更保守的过渡。'},
    {key:'formatMismatchHeadroomPercent',group:'expert',type:'integer',min:65,max:90,step:1,unit:'%',default:82,label:'格式差异保护余量',description:'采样率或位深不同时限制重叠能量，数值越低保护越强。'},
    {key:'analysisCacheLimitMb',group:'storage',type:'integer',min:64,max:4096,step:64,unit:' MB',default:512,label:'分析缓存上限',description:'达到上限后自动清理最久未使用的分析缓存，不会删除音乐文件。'},
  ]);
  const byKey=new Map(SETTINGS_SCHEMA.map(item=>[item.key,item]));
  const OBSOLETE_CONFIG_KEYS=new Set(['transitionLoudnessPercent']);
  function migrateConfig(input={}){
    if(!input||typeof input!=='object'||Array.isArray(input))return input;
    const migrated={...input};for(const key of OBSOLETE_CONFIG_KEYS)delete migrated[key];return migrated;
  }
  function configError(message,key){const error=new Error(message);error.code='INVALID_CONFIG';error.key=key||'';return error;}
  function validateValue(definition,value){
    if(definition.type==='boolean'){if(typeof value!=='boolean')throw configError(`${definition.key} 必须是布尔值`,definition.key);return value;}
    const number=Number(value);if(!Number.isFinite(number))throw configError(`${definition.key} 必须是数字`,definition.key);
    if(definition.type==='integer'&&!Number.isInteger(number))throw configError(`${definition.key} 必须是整数`,definition.key);
    if(number<definition.min||number>definition.max)throw configError(`${definition.key} 必须在 ${definition.min}–${definition.max} 之间`,definition.key);
    return number;
  }
  function validateConfig(input={},options={}){
    if(!input||typeof input!=='object'||Array.isArray(input))throw configError('配置必须是对象');
    const partial=!!options.partial,base={...DEFAULT_CONFIG,...migrateConfig(options.base||{})},result=partial?{}:base;
    for(const[key,value]of Object.entries(migrateConfig(input))){const definition=byKey.get(key);if(!definition)throw configError(`未知设置：${key}`,key);result[key]=validateValue(definition,value);}
    const merged={...base,...result};
    if(merged.phraseBlendConfidencePercent>=merged.beatmatchConfidencePercent)throw configError('智能乐句可信度必须低于智能锁拍可信度','phraseBlendConfidencePercent');
    if(merged.fallbackDurationSeconds>merged.matchWindowSeconds)throw configError('普通淡入淡出时长不能超过搜索范围','fallbackDurationSeconds');
    return partial?result:merged;
  }
  function toPlannerOptions(config){const value=validateConfig(config);return{
    matchWindowSeconds:value.matchWindowSeconds,
    fallbackDurationSeconds:value.fallbackDurationSeconds,
    minSmartDurationSeconds:Math.min(8,Math.max(4,value.matchWindowSeconds*.45)),
    maxSmartDurationSeconds:value.matchWindowSeconds,
    maxTempoGap:value.maxTempoGapPercent/100,
    maxPlaybackRateShift:value.maxRateShiftPercent/100,
    beatmatchConfidence:value.beatmatchConfidencePercent/100,
    phraseBlendConfidence:value.phraseBlendConfidencePercent/100,
    vocalProtection:value.vocalProtectionPercent/100,
  };}
  function getSettingsSchema(){return SETTINGS_SCHEMA.map(item=>({...item,dependsOn:item.key==='enabled'?null:{key:'enabled',equals:true}}));}
  return{CONFIG_SCHEMA_VERSION,DEFAULT_CONFIG,SETTINGS_SCHEMA,getSettingsSchema,migrateConfig,validateConfig,toPlannerOptions};
});
