'use strict';

const fs = require('fs');
const path = require('path');

const GPU_SANDBOX_COMPAT_FLAG = '--gpu-sandbox-compat';
const SYSTEM_SANDBOX_COMPAT_FLAG = '--system-sandbox-compat';
const ENABLE_RENDERER_SANDBOX_FLAG = '--enable-renderer-sandbox';
const FORCE_LOW_POWER_GPU_FLAG = '--force_low_power_gpu';
const FORCE_HIGH_PERFORMANCE_GPU_FLAG = '--force_high_performance_gpu';
const STARTUP_LOG_LIMIT_BYTES = 512 * 1024;

function resolveStartupCompatibility(argv = process.argv) {
  const args = new Set(Array.from(argv || [], value => String(value).toLowerCase()));
  const systemSandboxCompat = args.has(SYSTEM_SANDBOX_COMPAT_FLAG);
  const noSandboxDiagnostic = args.has('--no-sandbox');
  const rendererSandboxRequested = args.has(ENABLE_RENDERER_SANDBOX_FLAG)
    && !systemSandboxCompat
    && !noSandboxDiagnostic;
  const gpuPowerPreference = args.has(FORCE_HIGH_PERFORMANCE_GPU_FLAG)
    ? 'high-performance'
    : 'low-power';
  return {
    systemSandboxCompat,
    gpuSandboxCompat: true,
    noSandboxDiagnostic,
    rendererSandboxRequested,
    rendererSandboxEffective: rendererSandboxRequested,
    angleBackend: args.has('--use-angle=d3d11') ? 'd3d11' : 'automatic',
    gpuPowerPreference,
  };
}

function applyStartupCompatibility(app, argv = process.argv) {
  const mode = resolveStartupCompatibility(argv);
  if (!app.commandLine.hasSwitch('disable-gpu-sandbox')) {
    app.commandLine.appendSwitch('disable-gpu-sandbox');
  }
  // Chromium probes video encoder support when even an audio-only media element
  // starts. On affected AMD drivers this loads unused H.264/HEVC/AV1 encoder modules and
  // retains hundreds of MB in the GPU process. This player never encodes video.
  if (!app.commandLine.hasSwitch('disable-accelerated-video-encode')) {
    app.commandLine.appendSwitch('disable-accelerated-video-encode');
  }
  if (mode.gpuPowerPreference === 'low-power'
    && !app.commandLine.hasSwitch(FORCE_LOW_POWER_GPU_FLAG.slice(2))
    && !app.commandLine.hasSwitch(FORCE_HIGH_PERFORMANCE_GPU_FLAG.slice(2))) {
    app.commandLine.appendSwitch(FORCE_LOW_POWER_GPU_FLAG.slice(2));
  }
  return mode;
}

function createStartupDiagnostics(app, options = {}) {
  const now = options.now || (() => new Date());
  const logFile = options.logFile || path.join(app.getPath('userData'), 'logs', 'startup.log');

  function rotateIfNeeded() {
    try {
      const stat = fs.statSync(logFile);
      if (stat.size <= STARTUP_LOG_LIMIT_BYTES) return;
      const data = fs.readFileSync(logFile);
      fs.writeFileSync(logFile, data.subarray(Math.max(0, data.length - Math.floor(STARTUP_LOG_LIMIT_BYTES / 2))));
    } catch {}
  }

  function write(event, detail = {}) {
    try {
      fs.mkdirSync(path.dirname(logFile), { recursive:true });
      rotateIfNeeded();
      const record = { time:now().toISOString(), event, ...detail };
      fs.appendFileSync(logFile, `${JSON.stringify(record)}\n`, 'utf8');
    } catch {}
  }

  return { logFile, write };
}

function installOutputErrorGuards(streams = [], options = {}) {
  const brokenStreams = options.brokenStreams || new WeakSet();
  const onBrokenPipe = typeof options.onBrokenPipe === 'function' ? options.onBrokenPipe : () => {};
  const onError = typeof options.onError === 'function' ? options.onError : null;
  const installed = [];

  for (const stream of streams) {
    if (!stream || typeof stream.on !== 'function') continue;
    const handler = error => {
      if (error?.code === 'EPIPE') {
        brokenStreams.add(stream);
        onBrokenPipe(stream, error);
        return;
      }
      if (onError) {
        onError(stream, error);
        return;
      }
      queueMicrotask(() => { throw error; });
    };
    stream.on('error', handler);
    installed.push({ stream, handler });
  }

  return () => {
    for (const { stream, handler } of installed) stream.removeListener('error', handler);
  };
}

function createSafeConsoleWarn(options = {}) {
  const stream = options.stream || process.stderr;
  const brokenStreams = options.brokenStreams || new WeakSet();
  const onError = typeof options.onError === 'function' ? options.onError : () => {};
  const warn = typeof options.warn === 'function'
    ? options.warn
    : (...args) => console.warn(...args);

  return (...args) => {
    if (!stream || stream.destroyed || brokenStreams.has(stream)) return false;
    try {
      warn(...args);
      return true;
    } catch (error) {
      if (error?.code === 'EPIPE') brokenStreams.add(stream);
      onError(stream, error);
      return false;
    }
  };
}

function safeProcessDetails(details = {}) {
  const result = {};
  for (const key of ['type','reason','exitCode','serviceName','name']) {
    if (details[key] !== undefined) result[key] = details[key];
  }
  return result;
}

module.exports = {
  GPU_SANDBOX_COMPAT_FLAG,
  SYSTEM_SANDBOX_COMPAT_FLAG,
  ENABLE_RENDERER_SANDBOX_FLAG,
  FORCE_LOW_POWER_GPU_FLAG,
  FORCE_HIGH_PERFORMANCE_GPU_FLAG,
  applyStartupCompatibility,
  createStartupDiagnostics,
  createSafeConsoleWarn,
  installOutputErrorGuards,
  resolveStartupCompatibility,
  safeProcessDetails,
};
