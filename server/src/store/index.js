const { MemoryStore } = require('./memoryStore');
const { MongoStore } = require('./mongoStore');

/**
 * Pick the store:
 * - MONGODB_URI set and reachable  -> MongoDB
 * - otherwise                      -> in-memory demo store, auto-seeded
 */
async function createStore() {
  const uri = process.env.MONGODB_URI;
  if (uri) {
    const mongo = new MongoStore(uri);
    try {
      await mongo.init();
      console.log('[store] Connected to MongoDB');
      return mongo;
    } catch (err) {
      console.warn(
        `[store] MongoDB unreachable (${err.message}). Falling back to in-memory demo store.`
      );
    }
  } else {
    console.log('[store] No MONGODB_URI set. Using in-memory demo store (data resets on restart).');
  }
  const memory = new MemoryStore();
  await memory.init();
  return memory;
}

module.exports = { createStore, MemoryStore, MongoStore };
