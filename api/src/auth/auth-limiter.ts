import { rateLimit } from 'express-rate-limit';

export const AUTH_LIMIT = 10;

export const createAuthLimiter = (limit = AUTH_LIMIT) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
  });
