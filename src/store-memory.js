// In-memory store. Correct for single-instance dev and small deployments.
// For multi-instance production, implement the same two methods over Redis
// (SET with PX expiry; consume = Lua/XADD-or-DEL pop). See docs/SECURITY.md.
export function createMemoryStore({ now = () => Date.now() } = {}) {
  const records = new Map(); // id -> record (record.expiresAt enforced by core on verify)

  // Opportunistic sweep so the map cannot grow unboundedly.
  let lastSweep = 0;
  function sweep() {
    const t = now();
    if (t - lastSweep < 60_000) return;
    lastSweep = t;
    for (const [id, record] of records) {
      if (record.expiresAt < t) records.delete(id);
    }
  }

  return {
    async set(id, record) {
      sweep();
      records.set(id, record);
    },
    async consume(id) {
      sweep();
      const record = records.get(id) ?? null;
      records.delete(id); // atomic in JS single thread: single-use
      return record;
    },
  };
}
