'use strict';

const assert = require('assert');
const { EventEmitter } = require('events');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  applyStartupCompatibility,
  createStartupDiagnostics,
  createSafeConsoleWarn,
  installOutputErrorGuards,
  resolveStartupCompatibility,
  safeProcessDetails,
} = require('../../../electron/startup-compat.cjs');

assert.deepEqual(resolveStartupCompatibility(['Luma Music.exe']),{
  systemSandboxCompat:false,
  gpuSandboxCompat:true,
  noSandboxDiagnostic:false,
  rendererSandboxRequested:false,
  rendererSandboxEffective:false,
  angleBackend:'automatic',
  gpuPowerPreference:'low-power',
});
assert.equal(resolveStartupCompatibility(['app','--gpu-sandbox-compat']).gpuSandboxCompat,true);
assert.equal(resolveStartupCompatibility(['app','--disable-gpu-sandbox']).gpuSandboxCompat,true);
const systemCompat=resolveStartupCompatibility(['app','--system-sandbox-compat']);
assert.equal(systemCompat.systemSandboxCompat,true);
assert.equal(systemCompat.gpuSandboxCompat,true);
assert.equal(systemCompat.rendererSandboxRequested,false);
assert.equal(systemCompat.rendererSandboxEffective,false);
const noSandbox=resolveStartupCompatibility(['app','--no-sandbox']);
assert.equal(noSandbox.noSandboxDiagnostic,true);
assert.equal(noSandbox.rendererSandboxRequested,false);
assert.equal(noSandbox.rendererSandboxEffective,false);
const explicitSandbox=resolveStartupCompatibility(['app','--enable-renderer-sandbox']);
assert.equal(explicitSandbox.rendererSandboxRequested,true);
assert.equal(explicitSandbox.rendererSandboxEffective,true);
assert.equal(resolveStartupCompatibility(['app','--enable-renderer-sandbox','--system-sandbox-compat']).rendererSandboxRequested,false);
assert.equal(resolveStartupCompatibility(['app','--use-angle=d3d11']).angleBackend,'d3d11');
assert.equal(resolveStartupCompatibility(['app','--force_high_performance_gpu']).gpuPowerPreference,'high-performance');

const switches=[];
const fakeApp={commandLine:{hasSwitch:name=>switches.includes(name),appendSwitch:name=>switches.push(name)}};
applyStartupCompatibility(fakeApp,['app']);
assert.deepEqual(switches,['disable-gpu-sandbox','disable-accelerated-video-encode','force_low_power_gpu']);
applyStartupCompatibility(fakeApp,['app']);
assert.deepEqual(switches,['disable-gpu-sandbox','disable-accelerated-video-encode','force_low_power_gpu']);
const systemSwitches=[];
applyStartupCompatibility({commandLine:{hasSwitch:name=>systemSwitches.includes(name),appendSwitch:name=>systemSwitches.push(name)}},['app','--system-sandbox-compat']);
assert.deepEqual(systemSwitches,['disable-gpu-sandbox','disable-accelerated-video-encode','force_low_power_gpu']);
const highPerformanceSwitches=[];
applyStartupCompatibility({commandLine:{hasSwitch:name=>highPerformanceSwitches.includes(name),appendSwitch:name=>highPerformanceSwitches.push(name)}},['app','--force_high_performance_gpu']);
assert.deepEqual(highPerformanceSwitches,['disable-gpu-sandbox','disable-accelerated-video-encode']);

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'luma-startup-'));
const logFile=path.join(temp,'logs','startup.log');
const logger=createStartupDiagnostics({getPath:()=>temp},{logFile,now:()=>new Date('2026-07-19T00:00:00.000Z')});
logger.write('test-event',{ok:true});
const record=JSON.parse(fs.readFileSync(logFile,'utf8').trim());
assert.deepEqual(record,{time:'2026-07-19T00:00:00.000Z',event:'test-event',ok:true});
assert.deepEqual(safeProcessDetails({type:'GPU',reason:'crashed',exitCode:-1,privateValue:'hidden'}),{type:'GPU',reason:'crashed',exitCode:-1});
fs.rmSync(temp,{recursive:true,force:true});

const output = new EventEmitter();
const brokenStreams = new WeakSet();
const brokenPipes = [];
const outputErrors = [];
const uninstallOutputGuards = installOutputErrorGuards([output], {
  brokenStreams,
  onBrokenPipe:(_stream,error)=>brokenPipes.push(error.code),
  onError:(_stream,error)=>outputErrors.push(error.message),
});
const epipe = Object.assign(new Error('broken pipe'), { code:'EPIPE' });
assert.doesNotThrow(()=>output.emit('error',epipe));
assert.equal(brokenStreams.has(output),true);
assert.deepEqual(brokenPipes,['EPIPE']);
assert.equal(outputErrors.length,0);
output.emit('error',new Error('unexpected'));
assert.deepEqual(outputErrors,['unexpected']);
uninstallOutputGuards();
assert.equal(output.listenerCount('error'),0);

const warnings = [];
const safeWarn = createSafeConsoleWarn({
  stream:output,
  brokenStreams,
  warn:(...args)=>warnings.push(args),
  onError:(_stream,error)=>outputErrors.push(error.code),
});
assert.equal(safeWarn('suppressed'),false);
brokenStreams.delete(output);
assert.equal(safeWarn('visible'),true);
assert.deepEqual(warnings,[['visible']]);
output.destroyed=true;
assert.equal(safeWarn('suppressed-after-close'),false);

console.log('startup compatibility tests passed');
