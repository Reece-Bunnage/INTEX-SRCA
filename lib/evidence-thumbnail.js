const sharp = require('sharp');

// Private process-local previews: no public files or schema migration needed.
// Original evidence stays untouched. Bound memory and deduplicate concurrent work.
const MAX_CACHE_BYTES = 4 * 1024 * 1024;
const MAX_ENTRIES = 200;
const cache = new Map();
const pending = new Map();
let cacheBytes = 0;
let active = 0;
const waiting = [];
const acquire = () => active < 2 ? (active++, Promise.resolve()) : new Promise((resolve) => waiting.push(resolve));
const release = () => { const next = waiting.shift(); if (next) next(); else active--; };

async function thumbnail(key, load) {
  const existing = cache.get(key);
  if (existing) {
    cache.delete(key);
    cache.set(key, existing);
    return existing;
  }
  if (pending.has(key)) return pending.get(key);
  if (pending.size >= 64) throw Object.assign(new Error('Thumbnail service is busy. Try again shortly.'), { status: 503 });
  const work = (async () => {
    let preview;
    await acquire();
    try {
      const bytes = await load();
      if (!bytes) return null;
      try {
        preview = await sharp(bytes, { limitInputPixels: 20_000_000 })
          .rotate().resize({ width: 160, height: 160, fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 60 }).toBuffer();
      } catch {
        // Legacy uploads may have an invalid JPEG. Never fall back to the original.
        return null;
      }
    } finally {
      release();
    }
    while (cache.size && (cacheBytes + preview.length > MAX_CACHE_BYTES || cache.size >= MAX_ENTRIES)) {
      const oldest = cache.keys().next().value;
      cacheBytes -= cache.get(oldest).length;
      cache.delete(oldest);
    }
    cache.set(key, preview);
    cacheBytes += preview.length;
    return preview;
  })();
  pending.set(key, work);
  try { return await work; } finally { pending.delete(key); }
}

module.exports = { thumbnail };
