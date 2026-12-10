import type {
  AnalysisCacheInfo,
  ConfigRecord,
  EngineConfig,
  EngineServiceOptions,
  EngineCapabilities,
  ExecutorContractDescription,
  TrackDescriptor,
  TransitionRecipe,
} from './index';

export interface PreparedSource {
  ok: true;
  filePath: string;
  converted: boolean;
  playbackQuality: string | null;
  format: {
    sampleRate: number;
    bitsPerSample: number;
    isDsd: boolean;
  };
}

export interface AnalysisResult {
  ok: boolean;
  cached?: boolean;
  cancelled?: boolean;
  error?: string;
  code?: string;
  unsupported?: string;
  map?: Record<string, unknown>;
  profile?: Record<string, unknown>;
}

export interface PrepareTransitionResult {
  ok: boolean;
  code?: string;
  error?: string;
  unsupported?: string;
  recipe?: TransitionRecipe;
  preparedSource?: PreparedSource & { url?: string };
  profiles?: Record<string, unknown>;
  maps?: Record<string, unknown>;
  cache?: { outgoing?: boolean; incoming?: boolean };
  analyses?: Record<string, AnalysisResult>;
}

export interface EngineHello {
  engineVersion: string;
  algorithmVersion: string;
  protocolVersion: number;
  configSchemaVersion: number;
  analysisCacheVersion: string;
  clientId: string;
  configPersistence: 'host';
  allowedRoots: string[];
  capabilities: EngineCapabilities;
  executorContract: ExecutorContractDescription;
}

export interface EngineService {
  initialize(): Promise<EngineHello>;
  hello(): EngineHello;
  getConfig(): Promise<ConfigRecord & { schema: unknown[] }>;
  updateConfig(patch: Partial<EngineConfig>): Promise<ConfigRecord & { schema: unknown[] }>;
  replaceConfig(values: EngineConfig, revision?: number): Promise<ConfigRecord & { schema: unknown[] }>;
  resetConfig(): Promise<ConfigRecord & { schema: unknown[] }>;
  exportPreset(): Promise<unknown>;
  importPreset(preset: unknown): Promise<ConfigRecord & { schema: unknown[] }>;
  analyzeTrack(track: TrackDescriptor, requestId?: string, purpose?: string, dsdMode?: 'shared' | 'exclusive'): Promise<AnalysisResult>;
  prepareSource(track: TrackDescriptor, options?: { dsdMode?: 'shared' | 'exclusive'; forceTranscode?: boolean }): Promise<PreparedSource>;
  prepareTransition(params: Record<string, unknown>): Promise<PrepareTransitionResult>;
  cancel(requestId?: string): { ok: true; cancelled: number };
  analysisStatus(): Promise<AnalysisCacheInfo & { activeJobs: number; consumers: number; cacheVersion: string; cache: AnalysisCacheInfo }>;
  setAllowedRoots(roots: string[]): string[];
  getAllowedRoots(): string[];
  shutdown(): Promise<{ ok: true }>;
  paths: { cacheRoot: string };
}

export function createEngineService(options: EngineServiceOptions): EngineService;
export function createPathPolicy(roots?: string[]): {
  setRoots(values: string[]): string[];
  getRoots(): string[];
  isAllowed(filePath: string): boolean;
};
export function normalizeTrack(track: TrackDescriptor): TrackDescriptor;
export function createAutomixAnalysisService(options: Record<string, unknown>): Record<string, unknown>;
export function createSourcePreparer(options: Record<string, unknown>): Record<string, unknown>;
export function createConfigSession(options: Record<string, unknown>): Record<string, unknown>;

export * from './index';
