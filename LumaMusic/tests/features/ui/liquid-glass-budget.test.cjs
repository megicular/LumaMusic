'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const source = fs.readFileSync(path.join(__dirname, '../../../src/features/player-bar/liquid-glass.js'), 'utf8');

assert.match(source, /const LIQUID_GLASS_DPR_CAP\s*=\s*1(?:\.0)?/);
assert.match(source, /Math\.min\(LIQUID_GLASS_DPR_CAP,window\.devicePixelRatio\|\|1\)/);
assert.match(source, /dprCap:LIQUID_GLASS_DPR_CAP/);

console.log('liquid glass budget tests passed');
