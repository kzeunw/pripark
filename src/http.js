// Polite HTTP: timeouts, size cap, conditional requests, per-host spacing.

const UA = 'Mozilla/5.0 (compatible; FeedReader/1.0)';
const MAX_BYTES = 6_000_000;

const hostQueue = new Map(); // host -> promise of the last request's slot

async function waitForHost(host, gapMs) {
  const prev = hostQueue.get(host) ?? Promise.resolve();
  let release;
  hostQueue.set(host, new Promise((r) => (release = r)));
  await prev;
  setTimeout(release, gapMs);
}

/**
 * Fetch text. `validators` is { etag, lastModified } from the previous fetch.
 * Resolves to { status, text, validators, notModified, url }.
 */
export async function fetchText(url, { timeout = 15000, validators, gapMs = 250, accept } = {}) {
  await waitForHost(new URL(url).host, gapMs);
  const headers = {
    'user-agent': UA,
    accept: accept ?? 'application/rss+xml, application/atom+xml, application/xml, application/json, text/html;q=0.8, */*;q=0.5',
  };
  if (validators?.etag) headers['if-none-match'] = validators.etag;
  if (validators?.lastModified) headers['if-modified-since'] = validators.lastModified;

  const res = await fetch(url, { headers, redirect: 'follow', signal: AbortSignal.timeout(timeout) });
  if (res.status === 304) return { status: 304, notModified: true, text: '', validators, url: res.url };
  if (!res.ok) {
    await res.body?.cancel().catch(() => {});
    throw new Error(`HTTP ${res.status}`);
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > MAX_BYTES) break;
    chunks.push(chunk);
  }
  const buf = Buffer.concat(chunks);
  const head = buf.subarray(0, 200).toString('latin1');
  const charset =
    /charset=["']?([\w-]+)/i.exec(res.headers.get('content-type') ?? '')?.[1] ??
    /encoding=["']([\w-]+)["']/i.exec(head)?.[1] ??
    'utf-8';
  let text;
  try {
    text = new TextDecoder(charset).decode(buf);
  } catch {
    text = buf.toString('utf8');
  }
  return {
    status: res.status,
    text,
    url: res.url,
    validators: { etag: res.headers.get('etag') ?? undefined, lastModified: res.headers.get('last-modified') ?? undefined },
  };
}

export async function fetchJson(url, opts = {}) {
  const res = await fetchText(url, { accept: 'application/json', ...opts });
  return { ...res, json: res.notModified ? null : JSON.parse(res.text) };
}

/** Run `fn` over `items` with bounded concurrency; never rejects. */
export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        try {
          out[i] = { ok: true, value: await fn(items[i], i) };
        } catch (error) {
          out[i] = { ok: false, error };
        }
      }
    }),
  );
  return out;
}
