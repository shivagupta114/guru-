/**
 * @fileoverview Express & WebSocket production security middleware for Guru.
 *
 * Provides iframe-compatible HTTP security headers, same-origin host checks for
 * API/WebSocket requests, and memory-bounded sliding-window IP rate limiting.
 */

import type { NextFunction, Request, Response } from 'express';
import type http from 'http';
import { GURU_SERVER_CONFIG } from '../config.ts';

export function getClientIpFromReq(req: Request): string {
  return (req.ip || req.socket?.remoteAddress || 'unknown').replace(/^::ffff:/, '');
}

export function getClientIpFromIncoming(req: http.IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim().replace(/^::ffff:/, '');
  }
  return (req.socket?.remoteAddress || 'unknown').replace(/^::ffff:/, '');
}

/**
 * Verifies that any browser-supplied `Origin` header matches the served host (or APP_URL).
 * Allows non-browser CLI/health calls when `Origin` is absent.
 */
export function isAllowedOrigin(req: Pick<http.IncomingMessage, 'headers'>): boolean {
  const originHeader = req.headers.origin;
  if (!originHeader || typeof originHeader !== 'string') {
    return true;
  }

  let parsedOriginHost: string;
  try {
    parsedOriginHost = new URL(originHeader).host.toLowerCase();
  } catch {
    return false;
  }

  const candidateHosts = new Set<string>();
  const rawForwardedHost = req.headers['x-forwarded-host'];
  const rawHost = req.headers.host;

  for (const val of [rawForwardedHost, rawHost]) {
    if (typeof val === 'string' && val.trim()) {
      for (const part of val.split(',')) {
        const clean = part.trim().toLowerCase();
        if (clean) candidateHosts.add(clean);
      }
    }
  }

  if (process.env.APP_URL) {
    try {
      candidateHosts.add(new URL(process.env.APP_URL).host.toLowerCase());
    } catch {
      // ignore invalid APP_URL
    }
  }

  if (candidateHosts.size === 0) return false;
  return candidateHosts.has(parsedOriginHost);
}

/**
 * Sets secure response headers without breaking AI Studio iframe embedding or Google Sign-In popups.
 */
export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
  // Preserve signInWithPopup compatibility while isolating cross-origin openers
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
}

/**
 * Blocks cross-origin browser POST/PUT/PATCH/DELETE calls to API endpoints.
 */
export function sameOriginApiGuard(req: Request, res: Response, next: NextFunction): void {
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
    if (!isAllowedOrigin(req)) {
      res.status(403).json({ error: 'Cross-origin request rejected.' });
      return;
    }
  }
  next();
}

interface RateBucket {
  timestamps: number[];
}

export class SlidingWindowLimiter {
  private readonly buckets = new Map<string, RateBucket>();
  private lastPrunedAt = Date.now();
  private readonly windowMs: number;
  private readonly maxRequests: number;

  constructor(windowMs: number, maxRequests: number) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
  }

  consume(key: string): { allowed: boolean; retryAfterSec: number; remaining: number } {
    const now = Date.now();
    const cutoff = now - this.windowMs;

    if (now - this.lastPrunedAt > this.windowMs) {
      this.lastPrunedAt = now;
      for (const [k, b] of this.buckets.entries()) {
        b.timestamps = b.timestamps.filter((t) => t > cutoff);
        if (b.timestamps.length === 0) {
          this.buckets.delete(k);
        }
      }
    }

    const bucket = this.buckets.get(key) || { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

    if (bucket.timestamps.length >= this.maxRequests) {
      const oldest = bucket.timestamps[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.buckets.set(key, bucket);
      return { allowed: false, retryAfterSec, remaining: 0 };
    }

    bucket.timestamps.push(now);
    this.buckets.set(key, bucket);
    return {
      allowed: true,
      retryAfterSec: 0,
      remaining: Math.max(0, this.maxRequests - bucket.timestamps.length),
    };
  }
}

export function createIpRateLimiter(maxRequests: number, keyPrefix: string) {
  const limiter = new SlidingWindowLimiter(GURU_SERVER_CONFIG.rateLimit.windowMs, maxRequests);

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = getClientIpFromReq(req);
    const result = limiter.consume(`${keyPrefix}:${ip}`);
    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));

    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSec));
      res.status(429).json({
        error: `Too many requests. Please wait ${result.retryAfterSec}s before trying again.`,
      });
      return;
    }
    next();
  };
}
