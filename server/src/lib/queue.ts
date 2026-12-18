import { Queue } from "bullmq";

const redisUrl = process.env.REDIS_URL;

if (!redisUrl) {
  throw new Error("REDIS_URL is not configured");
}

const parsedRedisUrl = new URL(redisUrl);

export const emailQueue = new Queue("emailQueue", {
  connection: {
    host: parsedRedisUrl.hostname,
    port: Number(parsedRedisUrl.port || 6379),
    username: parsedRedisUrl.username || undefined,
    password: parsedRedisUrl.password || undefined,
    ...(parsedRedisUrl.protocol === "rediss:" ? { tls: {} } : {}),
    maxRetriesPerRequest: null,
  },
});