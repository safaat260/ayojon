import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { idParam } from '../../utils/fields.js';
import { organizerOnly } from '../events/events.access.js';
import { sessionSchema } from './sessions.schema.js';
import { addSession, deleteSession, updateSession } from './sessions.service.js';

const router = Router();

router.post('/events/:id/sessions', organizerOnly, validate(sessionSchema), async (req, res) => {
  res.status(201).json({ session: await addSession(idParam(req), req.body, req.user) });
});

router.put('/sessions/:id', organizerOnly, validate(sessionSchema), async (req, res) => {
  res.json(await updateSession(idParam(req), req.body, req.user));
});

router.delete('/sessions/:id', organizerOnly, async (req, res) => {
  res.json(await deleteSession(idParam(req), req.user));
});

export default router;
