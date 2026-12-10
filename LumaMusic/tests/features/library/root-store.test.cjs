'use strict';

const assert=require('node:assert/strict');
const path=require('path');
const {removeLibraryRoot}=require('../../../electron/features/library/root-store.cjs');

const first=path.resolve('C:/Music/Library A'),second=path.resolve('C:/Music/Library B');
const removed=removeLibraryRoot([first,second],first);
assert.equal(removed.removed,true);
assert.deepEqual(removed.roots,[second]);
assert.equal(removeLibraryRoot([first], '').removed,false);
assert.deepEqual(removeLibraryRoot([first],path.resolve('C:/Music/Other')).roots,[first]);
if(process.platform==='win32')assert.equal(removeLibraryRoot([first],first.toUpperCase()).removed,true);
console.log('Library root store tests passed');
