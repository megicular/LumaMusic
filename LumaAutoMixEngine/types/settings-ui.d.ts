import type {ConfigRecord,EngineConfig} from './index';

export interface HostSettingsStorage {
  load():unknown|Promise<unknown>;
  save(record:unknown):void|Promise<void>;
  quarantine?(error:unknown):void|Promise<void>;
}
export interface HostSettingsClient {
  getConfig():Promise<ConfigRecord>;
  updateConfig(patch:Partial<EngineConfig>):Promise<ConfigRecord>;
  replaceConfig(values:EngineConfig,revision?:number):Promise<ConfigRecord>;
  resetConfig():Promise<ConfigRecord>;
  exportPreset():Promise<unknown>;
  importPreset(preset:unknown):Promise<ConfigRecord>;
  setApplyHandler(handler:(record:ConfigRecord,reason:string)=>void|Promise<void>):HostSettingsClient;
}
export function createHostSettingsClient(storage:HostSettingsStorage|Storage,options?:Record<string,unknown>):HostSettingsClient;
export function createLocalStorageAdapter(storage:Storage,key?:string):HostSettingsStorage;
export class SettingsPanel { constructor(container:HTMLElement,client:HostSettingsClient,options?:Record<string,unknown>); mount():Promise<this>; destroy():void; }
export function mountSettingsPanel(container:HTMLElement,client:HostSettingsClient,options?:Record<string,unknown>):Promise<SettingsPanel>;
