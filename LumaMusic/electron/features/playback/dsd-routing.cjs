'use strict';

async function resolveDsdPlayback({ mode, driver, prepareShared, startExclusive }) {
  const sharedRequested = mode === 'shared';
  const hasDriver = typeof driver === 'string' && driver.trim().length > 0;

  if (sharedRequested) {
    return { ...await prepareShared(), shared:true };
  }

  if (!hasDriver) {
    const fallback = await prepareShared();
    return {
      ...fallback,
      shared:true,
      fallbackFromExclusive:true,
      fallbackReason:'no-asio-driver',
      error:fallback?.ok ? fallback.error : fallback?.error || '没有可用的 DSD 输出驱动',
    };
  }

  let exclusive;
  try {
    exclusive = await startExclusive();
  } catch (error) {
    exclusive = { ok:false, error:error?.message || String(error) };
  }
  if (exclusive?.ok) return exclusive;

  const fallback = await prepareShared();
  if (fallback?.ok) {
    return {
      ...fallback,
      shared:true,
      fallbackFromExclusive:true,
      fallbackReason:'exclusive-failed',
      exclusiveError:exclusive?.error || '',
    };
  }
  return { ...exclusive, fallbackError:fallback?.error || '' };
}

module.exports = { resolveDsdPlayback };
