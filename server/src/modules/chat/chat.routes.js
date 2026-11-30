import { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { optionalAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idParam } from '../../utils/fields.js';
import { answerQuestion } from './chat.service.js';

const router = Router();

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => (req.user ? `user-${req.user.id}` : ipKeyGenerator(req.ip)),
  message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Too many questions. Please wait a minute.' } },
});

const ASK = 'Type a question.';
const messageSchema = z.object({
  message: z.string(ASK).trim().min(1, ASK).max(500, 'The question is too long (500 characters at most).'),
});

router.post('/events/:id/chat', optionalAuth, chatLimiter, validate(messageSchema), async (req, res) => {
  res.json(await answerQuestion(idParam(req), req.body.message));
});

export default router;
