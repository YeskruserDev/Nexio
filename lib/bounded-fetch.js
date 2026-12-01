'use strict';

// Reads a fetch() response body with a hard byte cap and an overall deadline.
// The body is streamed and cancelled once the cap is reached, so a huge or
// never-ending response cannot make the main process buffer it (NX-09).
// Chromium decodes Content-Encoding before the stream, so the cap counts
// decoded bytes.

async function readBounded(response, max, signal) {
  const declared = Number(response.headers?.get?.('content-length'));
  if (!response.body) {
    const all = Buffer.from(await response.arrayBuffer());
    return { bytes: all.subarray(0, max), size: all.length, truncated: all.length > max };
  }
  const reader = response.body.getReader();
  // a pending read() only ends when the stream does, so cancel it ourselves on abort
  const onAbort = () => reader.cancel(signal.reason).catch(() => { });
  if (signal) {
    if (signal.aborted) onAbort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }
  const chunks = [];
  let size = 0;
  let truncated = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (signal?.aborted) throw signal.reason ?? new Error('aborted');
      if (done) break;
      const chunk = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
      const room = max - size;
      if (chunk.length > room) {
        if (room > 0) chunks.push(chunk.subarray(0, room));
        size = max;
        truncated = true;
        break;
      }
      chunks.push(chunk);
      size += chunk.length;
    }
  } finally {
    signal?.removeEventListener('abort', onAbort);
    if (truncated) await reader.cancel().catch(() => { });
    else reader.releaseLock();
  }
  const reported = truncated && Number.isFinite(declared) && declared > size ? declared : size;
  return { bytes: Buffer.concat(chunks, size), size: reported, truncated };
}

// fetchImpl(url, init) is session.fetch (or a stub in tests). The deadline
// covers both the response headers and the body read.
async function fetchBounded(fetchImpl, url, { max, timeoutMs, signal, init = {} }) {
  const controller = new AbortController();
  const onAbort = () => controller.abort(signal.reason);
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener('abort', onAbort, { once: true });
  }
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(new Error('timeout')); }, timeoutMs);
  timer.unref?.();
  try {
    const response = await fetchImpl(url, { ...init, signal: controller.signal });
    const body = await readBounded(response, max, controller.signal);
    return { response, ...body };
  } catch (error) {
    if (timedOut) throw new Error('The server took too long to respond');
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

module.exports = { readBounded, fetchBounded };
