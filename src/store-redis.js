// Redis store + shared rate limiter for multi-instance production. Uses YOUR
// redis client (node-redis or ioredis — both expose set/getDel/eval);
// maptcha itself stays dependency-free. consume() is atomic (GETDEL or Lua).

// node-redis: eval(script, {keys, arguments}); ioredis: eval(script, n, ...keysAndArgs).
async function evalScript(client, script, keys, args) {
  if (typeof client.isOpen === 'boolean') return client.eval(script, { keys, arguments: args });
  return client.eval(script, keys.length, ...keys, ...args);
}

/**
 * Shared rate limiter over Redis: atomic INCR + PEXPIRE via Lua.
 * check(key) -> Promise<boolean> (true = allowed). Plug into createMaptcha
 * as { issueLimiter, verifyLimiter } for correct multi-instance limits.
 */
export function createRedisRateLimiter({ client, limit, windowMs, keyPrefix = 'maptcha:rl:' } = {}) {
  if (!client || !limit || !windowMs) throw new Error('maptcha: createRedisRateLimiter requires { client, limit, windowMs }');
  const script = 'local c=redis.call("INCR",KEYS[1]); if c==1 then redis.call("PEXPIRE",KEYS[1],ARGV[1]); end; return c';
  return {
    async check(key) {
      const count = Number(await evalScript(client, script, [`${keyPrefix}${key}`], [String(windowMs)]));
      return count <= limit;
    },
  };
}
export function createRedisStore({ client, keyPrefix = 'maptcha:', now = () => Date.now() } = {}) {
  if (!client) throw new Error('maptcha: createRedisStore requires a redis client (e.g. from `redis` or `ioredis`)');
  const key = (id) => `${keyPrefix}${id}`;
  return {
    async set(id, record) {
      const ttlMs = Math.max(1, Math.round(record.expiresAt - now()));
      await client.set(key(id), JSON.stringify(record), { PX: ttlMs });
    },
    async consume(id) {
      // Single-use must be atomic: GETDEL (Redis ≥6.2) or a Lua script.
      // A plain get+del fallback would race, so we refuse it.
      let raw = null;
      if (typeof client.getDel === 'function') {
        raw = await client.getDel(key(id));
      } else if (typeof client.eval === 'function') {
        raw = await evalScript(client, 'local v=redis.call("GET",KEYS[1]); if v then redis.call("DEL",KEYS[1]); end; return v', [key(id)], []);
      } else {
        throw new Error('maptcha: redis client needs getDel (Redis ≥6.2) or eval for atomic consume');
      }
      return raw ? JSON.parse(raw) : null;
    },
  };
}
