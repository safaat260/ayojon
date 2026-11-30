import { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { loginSchema, registerSchema } from './auth.schema.js';
import { loginUser, registerUser } from './auth.service.js';

const router = Router();

const limiter = (options) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Too many attempts. Please wait a few minutes.' } },
    ...options,
  });

// A whole campus can share one address, so only failed logins count.
const signUpLimiter = limiter({ limit: 200 });
const addressLimiter = limiter({ limit: 100, skipSuccessfulRequests: true });
const accountLimiter = limiter({
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)} ${String(req.body?.email).trim().toLowerCase().slice(0, 150)}`,
});

router.post('/register', signUpLimiter, validate(registerSchema), async (req, res) => {
  res.status(201).json(await registerUser(req.body));
});

router.post('/login', addressLimiter, accountLimiter, validate(loginSchema), async (req, res) => {
  res.json(await loginUser(req.body));
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;
