import Redis from "ioredis";

const redisUrl = process.env.REDIS_URL;

if (!redisUrl) {
  throw new Error("REDIS_URL is not configured");
}

const redis = new Redis(redisUrl, {
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
});

redis.on("connect", () => {
  console.log("Redis connected");
});

redis.on("error", (error) => {
  console.error("Redis error:", error);
});

export async function testRedis() {
  await redis.set("movie-reservation:test", "redis-working");

  const value = await redis.get("movie-reservation:test");

  console.log("Redis test value:", value);
}

export default redis;