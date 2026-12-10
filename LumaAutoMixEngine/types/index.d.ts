export type TransitionKind='beatmatch'|'phrase-blend'|'crossfade';
export interface TrackDescriptor { id:string; filePath:string; duration:number; codec?:string; sampleRate?:number; bitsPerSample?:number; isDsd?:boolean; needsTranscode?:boolean; format?:{codec?:string;sampleRate?:number;bitsPerSample?:number;isDsd?:boolean}; }
export interface EngineConfig { enabled:boolean; matchWindowSeconds:number; maxRateShiftPercent:number; beatmatchConfidencePercent:number; phraseBlendConfidencePercent:number; maxTempoGapPercent:number; fallbackDurationSeconds:number; vocalProtectionPercent:number; formatMismatchHeadroomPercent:number; analysisCacheLimitMb:number; }
export interface ConfigRecord { clientId?:string; schemaVersion:number; engineVersion:string; revision:number; values:EngineConfig; persistence:'host'; }
export interface EngineServiceOptions { clientId:string; allowedRoots?:string[]; initialConfig?:Partial<EngineConfig>; configRevision?:number; cacheDir?:string; ffmpegPath?:string; onConfigChange?:(record:ConfigRecord,reason:string)=>void|Promise<void>; }
export interface AnalysisCacheInfo { directory:string; maxBytes:number; sizeBytes:number; fileCount:number; deletedFiles?:number; deletedBytes?:number; }
export interface ConfidenceBreakdown { tempo:number; density:number; pairing:number; analyzer:number; accent:number; vocalRiskPenalty:number; vocalSuppression:number; beforeSuppression:number; cap:number|null; }
export interface TransitionDecision { kind:TransitionKind; reason:string; tempoGap:number; requestedRate:number; appliedRate:number; rateAuthority:number; phraseError:number; vocalOverlapRisk:number; protectedVocalRisk:number; boundaryQuality:{exit:number;entry:number;combined:number}; alternatives:Array<{cueOut:number;cueIn:number;score:number}>; }
export interface TransitionFormat { codec:string; sampleRate:number; bitsPerSample:number; isDsd:boolean; }
export interface FormatTransition { mismatch:boolean; sampleRate:boolean; bitDepth:boolean; outgoing:TransitionFormat; incoming:TransitionFormat; }
export interface RateEnvelope { enter:number; settle:number; correction:number; }
export interface TransitionLimiter { thresholdDb:number; ratio:number; kneeDb:number; attackSeconds:number; releaseSeconds:number; }
export interface TransitionCurves { points:number; fadeOut:number[]; fadeIn:number[]; playbackRate:number[]; outgoingPlaybackRate:number[]; }
export interface TransitionRecipe {
  recipeVersion:1;
  executorContractVersion:2;
  engineVersion:string;
  algorithmVersion:string;
  protocolVersion:1;
  configSchemaVersion:number;
  configRevision:number;
  outgoingId:string;
  incomingId:string;
  kind:TransitionKind;
  label:string;
  description:string;
  confidence:number;
  confidenceBreakdown:ConfidenceBreakdown|null;
  decision:TransitionDecision|null;
  startAt:number;
  duration:number;
  outgoingDuration:number;
  incomingDuration:number;
  incomingSourceDuration:number;
  outgoingDelay:number;
  incomingDelay:number;
  cueOut?:number;
  cueIn?:number;
  introOffset:number;
  playbackRate:number;
  outgoingPlaybackRate:number;
  maxPlaybackRateShift:number;
  rateEnvelope:RateEnvelope;
  pitchPreservation:{enabled:boolean;required:boolean;mode:'time-stretch'};
  smartTrim:Record<string,unknown>;
  loudness:Record<string,unknown>|null;
  transitionHeadroom:number;
  formatTransition:FormatTransition;
  limiter:TransitionLimiter;
  curves:TransitionCurves;
  plan:Record<string,unknown>;
}
export interface EngineCapabilities {
  analysis:boolean;
  planning:boolean;
  sourcePreparation:boolean;
  dsdShared:boolean;
  dsdExclusiveMixing:boolean;
  settingsSchema:boolean;
  hostManagedConfig:boolean;
  webAudioExecutor:boolean;
  nativePcmExecutor:boolean;
  hostNativeExecutor:boolean;
  transitionRecipeVersion:number;
  transitionExecutorContractVersion:number;
}
export interface ExecutorContractDescription {
  contractVersion:number;
  recipeVersion:number;
  rateTimeline:'wall-clock';
  rateLimits:{minimum:number;maximum:number;defaultMaxPlaybackRateShift:number};
  defaults:{rateEnvelope:RateEnvelope;limiter:TransitionLimiter};
  executors:{webAudio:{available:boolean;pitchPreservation:'media-element'};nativePcm:{available:boolean;hostManaged:boolean;pitchPreservation:'host-time-stretch'}};
}
export interface TransitionRecipeValidation {ok:boolean;errors:string[];}
export class AutomixEngine { constructor(options?:Record<string,number>); plan(input?:Record<string,unknown>):Record<string,unknown>; createGainCurves(plan:Record<string,unknown>,points?:number):{fadeOut:Float32Array;fadeIn:Float32Array}; }
export function createTransitionRecipe(input:Record<string,unknown>):TransitionRecipe;
export function renderCurves(plan:Record<string,unknown>,points?:number):TransitionCurves;
export function rateAt(recipe:TransitionRecipe|Record<string,unknown>,elapsedSeconds:number,deck?:'incoming'|'outgoing'):number;
export function validateTransitionRecipe(recipe:unknown):TransitionRecipeValidation;
export function assertTransitionRecipe(recipe:unknown):TransitionRecipe;
export function executorCapabilities():Omit<EngineCapabilities,'analysis'|'planning'|'sourcePreparation'|'dsdShared'|'dsdExclusiveMixing'|'settingsSchema'|'hostManagedConfig'>;
export function describeExecutorContract():ExecutorContractDescription;
export const TRANSITION_RECIPE_VERSION:1;
export const TRANSITION_EXECUTOR_CONTRACT_VERSION:2;
export const ENGINE_VERSION:string;export const PROTOCOL_VERSION:1;export const CONFIG_SCHEMA_VERSION:number;export const VERSION:string;
