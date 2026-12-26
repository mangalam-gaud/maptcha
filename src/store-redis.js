// Redis store for multi-instance production. Uses YOUR redis client
// (node-redis or ioredis — both expose set/getDel/eval); maptcha itself
// stays dependency-free. consume() uses GETDEL (Redis ≥6.2) when available
// for atomic single-use, falling back to EVAL, then get+del (best-effort).
export function createRedisStore({ client, keyPrefix = 'maptcha:' } = {}) {
  if (!client) throw new Error('maptcha: createRedisStore requires a redis client (e.g. from `redis` or `ioredis`)');
  const key = (id) => `${keyPrefix}${id}`;
  return {
    async set(id, record) {
      const ttlMs = Math.max(1, Math.round(record.expiresAt - Date.now()));
      await client.set(key(id), JSON.stringify(record), { PX: ttlMs });
    },
    async consume(id) {
      let raw = null;
      if (typeof client.getDel === 'function') {
        raw = await client.getDel(key(id));
      } else if (typeof client.eval === 'function') {
        raw = await client.eval('local v=redis.call("GET",KEYS[1]); if v then redis.call("DEL",KEYS[1]); end; return v', 1, key(id));
      } else {
        raw = await client.get(key(id));
        if (raw) await client.del(key(id));
      }
      return raw ? JSON.parse(raw) : null;
    },
  };
}
