import { createClient } from "redis";

export let redis;
export function connectRedis() {
  if (!process.env.REDIS_URL) return;
  redis = createClient({
    url: process.env.REDIS_URL, disableOfflineQueue: true,
    socket: { connectTimeout: 1500 }, commandOptions: { timeout: 800 }
  });
  redis.on("error", () => console.warn("Redis unavailable"));
  redis.connect().catch(() => console.warn("Redis connection failed"));
}

const versionKey = group => "portal:version:" + group;

export async function invalidate(groups, client = redis) {
  if (!client?.isReady) return;
  try {
    await Promise.all(groups.map(group => client.incr(versionKey(group))));
  } catch {
    console.warn("Cache invalidation failed");
  }
}

export async function cached(groups, params, ttl, load, client = redis) {
  if (!client?.isReady) return load();
  let key;
  try {
    const versions = await client.mGet(groups.map(versionKey));
    key = "portal:data:" + JSON.stringify([groups, versions, params]);
    const hit = await client.get(key);
    if (hit !== null) return JSON.parse(hit);
  } catch {
    return load();
  }
  const result = await load();
  try {
    await client.set(key, JSON.stringify(result), { EX: Number(ttl) });
  } catch {
    console.warn("Cache write failed");
  }
  return result;
}
