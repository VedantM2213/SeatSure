import Redis from "ioredis";

// One shared connection to Redis for the whole server.
// keyPrefix puts e.g. "seatsure-dev:" in front of every key, so your laptop
// and the live site can share one free Upstash database without mixing data.
const redis = new Redis(process.env.REDIS_URL, {
  keyPrefix: `${process.env.REDIS_PREFIX || "seatsure"}:`,
  maxRetriesPerRequest: 2,
});

redis.on("error", (err) => {
  console.error("Redis error:", err.message);
});

export default redis;