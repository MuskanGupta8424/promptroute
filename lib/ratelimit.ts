import { Ratelimit } from "@upstash/ratelimit";
import { redis } from "./redis";

// Allow 60 requests per minute (sliding window) per user
export const ratelimit = new Ratelimit({
  redis: redis,
  limiter: Ratelimit.slidingWindow(60, "1 m"),
  analytics: true, // Optional: Upstash dashboard me analytics dikhayega
});