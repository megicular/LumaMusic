'use strict';

const TRANSITION_RECIPE_VERSION=1;
const TRANSITION_EXECUTOR_CONTRACT_VERSION=2;
const RATE_LIMITS={minimum:.5,maximum:1.5,defaultMaxPlaybackRateShift:.15};
const TRANSITION_KINDS=new Set(['beatmatch','phrase-blend','crossfade']);
const DEFAULT_RATE_ENVELOPE={enter:.14,settle:.72,correction:.014};
const DEFAULT_LIMITER={thresholdDb:-.45,ratio:3,kneeDb:1,attackSeconds:.008,releaseSeconds:.16};

function finite(value){return typeof value==='number'&&Number.isFinite(value);}
function clamp(value,minimum,maximum){return Math.max(minimum,Math.min(maximum,Number(value)||0));}
function curveValue(values,progress,fallback=1){
  if(!Array.isArray(values)||values.length===0)return fallback;
  if(values.length===1)return Number(values[0])||fallback;
  const scaled=clamp(progress,0,1)*(values.length-1),first=Math.floor(scaled),second=Math.min(values.length-1,first+1),fraction=scaled-first;
  return Number(values[first])+(Number(values[second])-Number(values[first]))*fraction;
}

// This is the authoritative JavaScript rate timeline. Native hosts must match it.
function rateAt(recipe,elapsedSeconds,deck='incoming'){
  if(!recipe||recipe.kind!=='beatmatch')return 1;
  const duration=Math.max(.1,Number(recipe.duration)||1),incomingDelay=clamp(Number(recipe.incomingDelay)||0,0,Math.max(0,duration-.1)),incomingWindow=Math.max(.1,duration-incomingDelay),incomingDuration=clamp(Number(recipe.incomingDuration)||incomingWindow,.1,incomingWindow),progress=clamp((Math.max(0,Number(elapsedSeconds)||0)-incomingDelay)/incomingDuration,0,1),envelope=recipe.rateEnvelope||DEFAULT_RATE_ENVELOPE,enter=Math.max(.01,Number(envelope.enter)||DEFAULT_RATE_ENVELOPE.enter),settle=Math.max(enter+.01,Number(envelope.settle)||DEFAULT_RATE_ENVELOPE.settle);
  let blend=progress<enter?progress/enter:progress>settle?1-(progress-settle)/Math.max(.01,1-settle):1;
  blend=clamp(blend,0,1);
  const requested=Number(deck==='outgoing'?(recipe.outgoingPlaybackRate??1):recipe.playbackRate),matched=finite(requested)&&requested>0?requested:1,maxShift=clamp(recipe.maxPlaybackRateShift||RATE_LIMITS.defaultMaxPlaybackRateShift,.01,.4);
  return clamp(1+(matched-1)*blend,1-maxShift,1+maxShift);
}

function validateTransitionRecipe(recipe){
  const errors=[];
  const requiredNumbers=['startAt','duration','outgoingDuration','incomingDuration','incomingDelay','introOffset','playbackRate','outgoingPlaybackRate','maxPlaybackRateShift'];
  if(!recipe||typeof recipe!=='object')return{ok:false,errors:['recipe must be an object']};
  if(recipe.recipeVersion!==TRANSITION_RECIPE_VERSION)errors.push(`recipeVersion must be ${TRANSITION_RECIPE_VERSION}`);
  if(recipe.executorContractVersion!==TRANSITION_EXECUTOR_CONTRACT_VERSION)errors.push(`executorContractVersion must be ${TRANSITION_EXECUTOR_CONTRACT_VERSION}`);
  if(!TRANSITION_KINDS.has(recipe.kind))errors.push('kind must be beatmatch, phrase-blend or crossfade');
  for(const key of requiredNumbers)if(!finite(Number(recipe[key])))errors.push(`${key} must be a finite number`);
  if(Number(recipe.startAt)<0)errors.push('startAt must be non-negative');
  if(Number(recipe.duration)<=0)errors.push('duration must be positive');
  if(Number(recipe.incomingDelay)<0||Number(recipe.incomingDelay)>Math.max(0,Number(recipe.duration)-.1))errors.push('incomingDelay is outside the transition window');
  if(Number(recipe.incomingDuration)<.1||Number(recipe.incomingDuration)>Math.max(.1,Number(recipe.duration)-Math.max(0,Number(recipe.incomingDelay))))errors.push('incomingDuration is outside the incoming window');
  if(Number(recipe.playbackRate)<RATE_LIMITS.minimum||Number(recipe.playbackRate)>RATE_LIMITS.maximum)errors.push('playbackRate is outside the executor range');
  if(recipe.outgoingPlaybackRate!==undefined&&(!finite(recipe.outgoingPlaybackRate)||recipe.outgoingPlaybackRate<RATE_LIMITS.minimum||recipe.outgoingPlaybackRate>RATE_LIMITS.maximum))errors.push('outgoingPlaybackRate is outside the executor range');
  if(Number(recipe.maxPlaybackRateShift)<.01||Number(recipe.maxPlaybackRateShift)>.4)errors.push('maxPlaybackRateShift is outside the supported range');
  const envelope=recipe.rateEnvelope||{};
  if(!finite(Number(envelope.enter))||Number(envelope.enter)<=0||Number(envelope.enter)>=1)errors.push('rateEnvelope.enter must be between 0 and 1');
  if(!finite(Number(envelope.settle))||Number(envelope.settle)<=Number(envelope.enter)||Number(envelope.settle)>=1)errors.push('rateEnvelope.settle must be after enter and below 1');
  if(!finite(Number(envelope.correction))||Number(envelope.correction)<0||Number(envelope.correction)>1)errors.push('rateEnvelope.correction must be between 0 and 1');
  const curves=recipe.curves||{},curveNames=['fadeOut','fadeIn','playbackRate','outgoingPlaybackRate'],curveLengths=new Set();
  for(const name of curveNames){
    const values=curves[name];
    if(!Array.isArray(values)||values.length<2){errors.push(`curves.${name} must contain at least two points`);continue;}
    curveLengths.add(values.length);
    if(values.some(value=>!finite(Number(value))))errors.push(`curves.${name} contains a non-finite value`);
  }
  if(curveLengths.size>1)errors.push('transition curves must use the same point count');
  const pitch=recipe.pitchPreservation||{};
  if(pitch.mode!=='time-stretch')errors.push('pitchPreservation.mode must be time-stretch');
  if(typeof pitch.enabled!=='boolean'||typeof pitch.required!=='boolean')errors.push('pitchPreservation enabled and required must be booleans');
  if(pitch.required===true&&pitch.enabled!==true)errors.push('required pitch preservation cannot be disabled');
  if(recipe.kind==='beatmatch'&&(pitch.enabled!==true||pitch.required!==true))errors.push('beatmatch requires pitch preservation on both decks');
  const limiter=recipe.limiter||{};
  if(!finite(Number(limiter.thresholdDb))||Number(limiter.thresholdDb)<-60||Number(limiter.thresholdDb)>0)errors.push('limiter.thresholdDb must be between -60 and 0');
  if(!finite(Number(limiter.ratio))||Number(limiter.ratio)<1||Number(limiter.ratio)>20)errors.push('limiter.ratio must be between 1 and 20');
  if(!finite(Number(limiter.kneeDb))||Number(limiter.kneeDb)<0||Number(limiter.kneeDb)>12)errors.push('limiter.kneeDb must be between 0 and 12');
  if(!finite(Number(limiter.attackSeconds))||Number(limiter.attackSeconds)<.001||Number(limiter.attackSeconds)>.1)errors.push('limiter.attackSeconds must be between 0.001 and 0.1');
  if(!finite(Number(limiter.releaseSeconds))||Number(limiter.releaseSeconds)<.02||Number(limiter.releaseSeconds)>1)errors.push('limiter.releaseSeconds must be between 0.02 and 1');
  return{ok:errors.length===0,errors};
}

function assertTransitionRecipe(recipe){
  const result=validateTransitionRecipe(recipe);
  if(!result.ok)throw Object.assign(new Error(`Invalid transition recipe: ${result.errors.join('; ')}`),{code:'INVALID_TRANSITION_RECIPE',details:result.errors});
  return recipe;
}

function executorCapabilities(){
  return{
    webAudioExecutor:true,
    nativePcmExecutor:false,
    hostNativeExecutor:true,
    transitionRecipeVersion:TRANSITION_RECIPE_VERSION,
    transitionExecutorContractVersion:TRANSITION_EXECUTOR_CONTRACT_VERSION,
  };
}

function describeExecutorContract(){
  return{
    contractVersion:TRANSITION_EXECUTOR_CONTRACT_VERSION,
    recipeVersion:TRANSITION_RECIPE_VERSION,
    rateTimeline:'wall-clock',
    rateLimits:{...RATE_LIMITS},
    defaults:{rateEnvelope:{...DEFAULT_RATE_ENVELOPE},limiter:{...DEFAULT_LIMITER}},
    executors:{
      webAudio:{available:true,pitchPreservation:'media-element'},
      nativePcm:{available:false,hostManaged:true,pitchPreservation:'host-time-stretch'},
    },
  };
}

module.exports={
  TRANSITION_RECIPE_VERSION,
  TRANSITION_EXECUTOR_CONTRACT_VERSION,
  RATE_LIMITS,
  DEFAULT_RATE_ENVELOPE,
  DEFAULT_LIMITER,
  curveValue,
  rateAt,
  validateTransitionRecipe,
  assertTransitionRecipe,
  executorCapabilities,
  describeExecutorContract,
};
