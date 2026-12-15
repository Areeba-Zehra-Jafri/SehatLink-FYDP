import type { NextFunction, Request, Response } from "express";

const buckets = new Map<string, { count: number; resetAt: number }>();
let lastSweep = Date.now();

/** In-memory fixed-window limiter keyed by route and client address. Suitable for a single instance. */
export function rateLimit(limit: number, windowMs: number, name = "") {
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (now - lastSweep > 60_000) {
      lastSweep = now;
      for (const [key, value] of buckets) if (value.resetAt <= now) buckets.delete(key);
    }
    const key = `${name || req.baseUrl + req.path}:${req.ip || "unknown"}`;
    const current = buckets.get(key);
    if (!current || current.resetAt <= now) buckets.set(key, { count: 1, resetAt: now + windowMs });
    else if (current.count >= limit) {
      res.setHeader("Retry-After", String(Math.ceil((current.resetAt - now) / 1000)));
      res.status(429).json({ success: false, message: "Too many attempts. Please try again later." });
      return;
    } else current.count++;
    next();
  };
}
