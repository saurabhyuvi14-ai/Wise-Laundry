import rateLimit from 'express-rate-limit'
import { config } from '../config/env.js'
import { ApiError } from '../utils/errors.js'

export const apiLimiter = rateLimit({
  windowMs: config?.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000,
  max: config?.NODE_ENV === 'test' ? 1000 : (config?.RATE_LIMIT_MAX_REQUESTS || 100),
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(ApiError.rateLimited('Too many requests to Wise Laundry API. Please try again later.'))
  },
})

export const authLimiter = rateLimit({
  windowMs: config?.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000,
  max: config?.NODE_ENV === 'test' ? 1000 : (config?.AUTH_RATE_LIMIT_MAX_REQUESTS || 20),
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(ApiError.rateLimited('Too many authentication attempts. Please try again after 15 minutes.'))
  },
})

// Tighter cap for endpoints that SEND an email (login code, password reset): stops inbox-flooding
// a victim and burning the email quota. NOTE: in-memory, so it only bites on a warm single instance —
// the real edge rate limiting must come from a CDN/WAF (e.g. Cloudflare) in front of the site.
export const emailLimiter = rateLimit({
  windowMs: config?.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000,
  max: config?.NODE_ENV === 'test' ? 1000 : (config?.EMAIL_RATE_LIMIT_MAX_REQUESTS || 5),
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(ApiError.rateLimited('Too many email requests. Please wait a few minutes before trying again.'))
  },
})

