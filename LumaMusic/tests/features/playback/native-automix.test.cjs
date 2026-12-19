const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

function createStereoWave(filePath, sampleRate, frequency, seconds = 4) {
  const channels = 2, bits = 16, frames = Math.floor(sampleRate * seconds), dataSize = frames * channels * 2;
  const output = Buffer.allocUnsafe(44 + dataSize);
  output.write('RIFF', 0); output.writeUInt32LE(36 + dataSize, 4); output.write('WAVE', 8);
  output.write('fmt ', 12); output.writeUInt32LE(16, 16); output.writeUInt16LE(1, 20); output.writeUInt16LE(channels, 22);
  output.writeUInt32LE(sampleRate, 24); output.writeUInt32LE(sampleRate * channels * 2, 28); output.writeUInt16LE(channels * 2, 32); output.writeUInt16LE(bits, 34);
  output.write('data', 36); output.writeUInt32LE(dataSize, 40);
  for (let frame = 0; frame < frames; frame++) {
    const envelope = Math.min(1, frame / 256, (frames - frame) / 256);
    const sample = Math.round(Math.sin(2 * Math.PI * frequency * frame / sampleRate) * 0.22 * envelope * 32767);
    output.writeInt16LE(sample, 44 + frame * 4); output.writeInt16LE(sample, 46 + frame * 4);
  }
  fs.writeFileSync(filePath, output);
}

function createSegmentedWave(filePath, sampleRate, frequencies) {
  const frames=sampleRate*frequencies.length, dataBytes=frames*4, output=Buffer.alloc(44+dataBytes);
  output.write('RIFF',0);output.writeUInt32LE(36+dataBytes,4);output.write('WAVEfmt ',8);output.writeUInt32LE(16,16);output.writeUInt16LE(1,20);output.writeUInt16LE(2,22);output.writeUInt32LE(sampleRate,24);output.writeUInt32LE(sampleRate*4,28);output.writeUInt16LE(4,32);output.writeUInt16LE(16,34);output.write('data',36);output.writeUInt32LE(dataBytes,40);
  for(let frame=0;frame<frames;frame++){const second=Math.min(frequencies.length-1,Math.floor(frame/sampleRate)),frequency=frequencies[second],sample=Math.round(Math.sin(2*Math.PI*frequency*(frame%sampleRate)/sampleRate)*12000);output.writeInt16LE(sample,44+frame*4);output.writeInt16LE(sample,46+frame*4);}
  fs.writeFileSync(filePath,output);
}

function createTransientWave(filePath, sampleRate, seconds = 4) {
  const channels=2,frames=Math.floor(sampleRate*seconds),dataBytes=frames*channels*2,output=Buffer.alloc(44+dataBytes);
  output.write('RIFF',0);output.writeUInt32LE(36+dataBytes,4);output.write('WAVEfmt ',8);output.writeUInt32LE(16,16);output.writeUInt16LE(1,20);output.writeUInt16LE(channels,22);output.writeUInt32LE(sampleRate,24);output.writeUInt32LE(sampleRate*channels*2,28);output.writeUInt16LE(channels*2,32);output.writeUInt16LE(16,34);output.write('data',36);output.writeUInt32LE(dataBytes,40);
  for(let pulse=0;pulse<9;pulse++){
    const center=Math.round((.3+pulse*.4)*sampleRate);
    for(let offset=-2;offset<=2;offset++){
      const frame=center+offset,window=Math.cos(offset*Math.PI/6),sample=Math.round(26000*window);
      output.writeInt16LE(sample,44+frame*4);output.writeInt16LE(sample,46+frame*4);
    }
  }
  fs.writeFileSync(filePath,output);
}

const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'luma-native-automix-'));
try {
  const first = path.join(temporary, 'first-44100.wav'), second = path.join(temporary, 'second-48000.wav'), third = path.join(temporary, 'third-96000.wav');
  createStereoWave(first, 44100, 220); createStereoWave(second, 48000, 330); createStereoWave(third, 96000, 440);
  const nativeDirectory = process.env.LUMA_NATIVE_DIRECTORY ? path.resolve(process.env.LUMA_NATIVE_DIRECTORY) : path.resolve(__dirname, '../../../native');
  const candidate = path.join(nativeDirectory, 'LumaDsdBridge.new.exe');
  const executable = fs.existsSync(candidate) ? candidate : path.join(nativeDirectory, 'LumaDsdBridge.exe');
  const ffmpeg=require('ffmpeg-static');
  const stdout = execFileSync(executable, ['--qa-automix', first, second, third, ffmpeg], { cwd: nativeDirectory, encoding: 'utf8', timeout: 60000 });
  const report = stdout.trim().split(/\r?\n/).map(line => { try { return JSON.parse(line); } catch { return null; } }).find(value => value?.event === 'qa-automix');
  assert.ok(report, 'native AutoMix QA report missing');
  assert.equal(report.passed, true, JSON.stringify(report));
  assert.equal(report.starts, 12);
  assert.equal(report.handoffs, 12);
  assert.equal(report.displaySwitches, 12, 'all incoming decks report visual dominance');
  assert.equal(report.orderedDisplay, true, 'dominance telemetry arrives before the final audio handoff');
  assert.ok(report.firstPosition > 0.65, 'second track restarted at its head');
  assert.ok(report.secondPosition > 0.55, 'third track restarted at its head');
  assert.equal(report.finite, true);
  const pitchReports=[];
  for(const rate of[.85,1.15]){
    const pitchOutput=execFileSync(executable,['--qa-pitch',second,String(rate),'330',ffmpeg],{cwd:nativeDirectory,encoding:'utf8',timeout:30000});
    const pitchReport=pitchOutput.trim().split(/\r?\n/).map(line=>{try{return JSON.parse(line);}catch{return null;}}).find(value=>value?.event==='qa-pitch');
    assert.equal(pitchReport?.passed,true,JSON.stringify(pitchReport));
    assert.ok(pitchReport.pitchErrorPercent<=3.5,JSON.stringify(pitchReport));
    assert.ok(Math.abs(pitchReport.tempoRatio-rate)<=.08,JSON.stringify(pitchReport));
    pitchReports.push(pitchReport);
  }
  const transient=path.join(temporary,'transients.wav');
  createTransientWave(transient,48000);
  const transientReports=[];
  for(const rate of[.85,1.15]){
    const transientOutput=execFileSync(executable,['--qa-transients',transient,String(rate),'9',ffmpeg],{cwd:nativeDirectory,encoding:'utf8',timeout:30000});
    const transientReport=transientOutput.trim().split(/\r?\n/).map(line=>{try{return JSON.parse(line);}catch{return null;}}).find(value=>value?.event==='qa-transients');
    assert.equal(transientReport?.passed,true,JSON.stringify(transientReport));
    assert.ok(transientReport.energyConcentration>=.82,JSON.stringify(transientReport));
    transientReports.push(transientReport);
  }
  const segmented=path.join(temporary,'segmented.wav'),segmentedFlac=path.join(temporary,'segmented.flac'),frequencies=[220,330,440,550,660,770,880,990];
  createSegmentedWave(segmented,48000,frequencies);
  execFileSync(ffmpeg,['-y','-hide_banner','-loglevel','error','-i',segmented,'-c:a','flac',segmentedFlac],{windowsHide:true,timeout:30000});
  const seekOutput=execFileSync(executable,['--qa-seek',segmentedFlac,'5','770',ffmpeg],{cwd:nativeDirectory,encoding:'utf8',timeout:30000});
  const seekReport=seekOutput.trim().split(/\r?\n/).map(line=>{try{return JSON.parse(line);}catch{return null;}}).find(value=>value?.event==='qa-seek');
  assert.equal(seekReport?.passed,true,JSON.stringify(seekReport));
  console.log(JSON.stringify({automix:report,pitch:pitchReports,transients:transientReports}));
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
