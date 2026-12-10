'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const engine = require('@luma/automix-engine');

const nativeDirectory = process.env.LUMA_NATIVE_DIRECTORY
  ? path.resolve(process.env.LUMA_NATIVE_DIRECTORY)
  : path.resolve(__dirname, '../../../native');
const candidate = fs.existsSync(path.join(nativeDirectory, 'LumaDsdBridge.new.exe'))
  ? path.join(nativeDirectory, 'LumaDsdBridge.new.exe')
  : path.join(nativeDirectory, 'LumaDsdBridge.exe');
const runtimeSource = fs.readFileSync(path.join(__dirname, '../../../src/features/automix/runtime.js'), 'utf8');
const mainSource = fs.readFileSync(path.join(__dirname, '../../../electron/main.cjs'), 'utf8');
assert.match(runtimeSource, /incomingDuration:recipe\.incomingDuration/);
assert.match(runtimeSource, /rateEnvelope:recipe\.rateEnvelope/);
assert.match(runtimeSource, /recipeVersion:recipe\.recipeVersion/);
assert.match(runtimeSource, /executorContractVersion:recipe\.executorContractVersion/);
assert.match(mainSource, /function nativeTransitionPayload/);
assert.match(mainSource, /safe\.recipeVersion!==AUTOMIX_RECIPE_VERSION/);
assert.match(mainSource, /NATIVE_CONTRACT_MISMATCH/);
assert.match(runtimeSource, /reply\?\.code==='NATIVE_SOURCE_INVALID'\|\|reply\?\.code==='NATIVE_ARM_FAILED'/);
assert.ok(fs.existsSync(candidate), `native bridge missing: ${candidate}`);

function probe(request) {
  const stdout = execFileSync(candidate, ['--qa-rate-timeline', JSON.stringify(request)], {
    cwd: nativeDirectory,
    encoding: 'utf8',
    timeout: 30000,
  });
  const report = stdout.trim().split(/\r?\n/).map(line => {
    try { return JSON.parse(line); } catch { return null; }
  }).find(value => value?.event === 'qa-rate-timeline');
  assert.ok(report, `native rate timeline report missing: ${stdout}`);
  assert.equal(report.passed, true, JSON.stringify(report));
  assert.equal(typeof engine.rateAt, 'function', 'the engine must expose the shared rate timeline');
  for (const sample of report.samples) {
    const expected = engine.rateAt(request, sample.time);
    assert.ok(Math.abs(sample.rate - expected) <= 1.5e-6, `native rate ${sample.rate} diverged from engine ${expected} at ${sample.time}s`);
    assert.ok(Math.abs(sample.outgoingRate - engine.rateAt(request, sample.time, 'outgoing')) <= 1.5e-6, 'native outgoing timeline must match the engine');
  }
  return report;
}

function probeContract(request) {
  const result = spawnSync(candidate, ['--qa-contract', JSON.stringify(request)], {
    cwd: nativeDirectory,
    encoding: 'utf8',
    timeout: 30000,
  });
  const report = String(result.stdout || '').trim().split(/\r?\n/).map(line => {
    try { return JSON.parse(line); } catch { return null; }
  }).find(value => value?.event === 'qa-contract');
  assert.ok(report, `native contract report missing: ${result.stdout || result.stderr}`);
  return report;
}

const longExit = probe({
  kind: 'beatmatch',
  duration: 29,
  incomingDelay: 14,
  incomingDuration: 15,
  playbackRate: 1.12,
  outgoingPlaybackRate: 0.88,
  maxPlaybackRateShift: 0.2,
  rateEnvelope: { enter: 0.14, settle: 0.72, correction: 0 },
});
assert.equal(longExit.samples[0].rate, 1);
assert.equal(longExit.samples[1].rate, 1);
assert.ok(longExit.samples[2].rate > 1.01, JSON.stringify(longExit));
assert.ok(longExit.samples[3].rate >= longExit.samples[2].rate, JSON.stringify(longExit));
assert.ok(Math.abs(longExit.samples.at(-1).rate - 1) < 1e-9, JSON.stringify(longExit));

const asymmetric = probe({
  kind: 'beatmatch',
  duration: 15,
  incomingDelay: 0,
  incomingDuration: 15,
  playbackRate: 0.88,
  maxPlaybackRateShift: 0.2,
  rateEnvelope: { enter: 0.14, settle: 0.72, correction: 0 },
});
assert.equal(asymmetric.samples[0].rate, 1);
assert.ok(asymmetric.samples[2].rate < 0.99, JSON.stringify(asymmetric));
assert.ok(Math.abs(asymmetric.samples.at(-1).rate - 1) < 1e-9, JSON.stringify(asymmetric));

const expandedLimit = probe({
  kind: 'beatmatch',
  duration: 15,
  incomingDelay: 0,
  incomingDuration: 15,
  playbackRate: 1.4,
  maxPlaybackRateShift: 0.4,
  rateEnvelope: { enter: 0.14, settle: 0.72, correction: 0 },
});
assert.ok(expandedLimit.samples.some(sample => sample.rate > 1.3), JSON.stringify(expandedLimit));
assert.ok(expandedLimit.samples.every(sample => sample.rate >= 0.6 && sample.rate <= 1.4), JSON.stringify(expandedLimit));
assert.ok(Math.abs(expandedLimit.samples.at(-1).rate - 1) < 1e-9, JSON.stringify(expandedLimit));

const validContract = {
  requestId: 'contract-valid',
  recipeVersion: 1,
  executorContractVersion: 2,
  incomingId: 'next',
  incomingPath: 'next.flac',
  kind: 'beatmatch',
  startAt: 20,
  duration: 10,
  incomingDelay: 0,
  incomingDuration: 10,
  introOffset: 0,
  playbackRate: 1.08,
  maxPlaybackRateShift: 0.15,
  rateEnvelope: { enter: 0.14, settle: 0.72, correction: 0.014 },
  curves: { fadeOut: [1, 0], fadeIn: [0, 1], playbackRate: [1, 1], outgoingPlaybackRate: [1, 1] },
  pitchPreservation: { enabled: true, required: true, mode: 'time-stretch' },
  limiter: { thresholdDb: -0.45, ratio: 3, kneeDb: 1, attackSeconds: 0.008, releaseSeconds: 0.16 },
};
assert.equal(probeContract(validContract).passed, true);
assert.match(probeContract({ ...validContract, recipeVersion: 2 }).error, /recipeVersion/i);
assert.match(probeContract({ ...validContract, executorContractVersion: 99 }).error, /executorContractVersion/i);
assert.equal(probeContract({ ...validContract, pitchPreservation: { enabled: false, required: true, mode: 'time-stretch' } }).passed, false);
assert.match(probeContract({ ...validContract, curves: { fadeOut: [1], fadeIn: [0], playbackRate: [1] } }).error, /curves/i);
assert.equal(probeContract({...validContract,outgoingPlaybackRate:2}).passed,false);
assert.equal(probeContract({...validContract,rateEnvelope:{...validContract.rateEnvelope,settle:1}}).passed,false);

console.log('native rate timeline tests passed');
