'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const source = fs.readFileSync(path.join(__dirname, '../../../native/LumaDsdBridge.cs'), 'utf8');
const runtime = fs.readFileSync(path.join(__dirname, '../../../src/features/automix/runtime.js'), 'utf8');
const bootstrap = fs.readFileSync(path.join(__dirname, '../../../src/app/bootstrap.js'), 'utf8');

assert.match(source, /worker\.Priority\s*=\s*priority/);
assert.match(source, /variableRate\s*\?\s*ThreadPriority\.BelowNormal\s*:\s*ThreadPriority\.Normal/);
assert.match(source, /process\.PriorityClass\s*=\s*ProcessPriorityClass\.BelowNormal/);
assert.match(runtime, /AUTOMIX_PREPARE_LEAD_SECONDS\s*=\s*120/);
assert.match(runtime, /AUTOMIX_NATIVE_ARM_LEAD_SECONDS\s*=\s*45/);
assert.match(runtime, /if\(state\.pcmActive\)\{if\(durationValue-positionValue<=AUTOMIX_NATIVE_ARM_LEAD_SECONDS\)return await armNativeAutomixPlan\(planned\);return planned;\}/);
assert.match(runtime, /if\(!Number\.isFinite\(remaining\)\|\|remaining>AUTOMIX_NATIVE_ARM_LEAD_SECONDS\)return planned/);
assert.match(bootstrap, /remaining<=45\)void prewarmAutomixTransition\(\)/);
assert.match(bootstrap, /window\.stageVisual\?\.setActive\(true\)/);
assert.match(bootstrap, /window\.stageVisual\?\.setCover\(stageCover,playerCover\)/);

console.log('native prewarm priority tests passed');
