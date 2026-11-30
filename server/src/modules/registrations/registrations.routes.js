import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idParam } from '../../utils/fields.js';
import { pickSchema } from './registrations.schema.js';
import * as registrations from './registrations.service.js';

const router = Router();
const attendeeOnly = [requireAuth, requireRole('attendee')];

router.post('/events/:id/register', attendeeOnly, validate(pickSchema), async (req, res) => {
  res.status(201).json(await registrations.register(idParam(req), req.body.sessionIds, req.user));
});

router.get('/me/registrations', attendeeOnly, async (req, res) => {
  res.json({ registrations: await registrations.listRegistrations(req.user) });
});

router.get('/registrations/:id', attendeeOnly, async (req, res) => {
  res.json({ registration: await registrations.getRegistration(idParam(req), req.user) });
});

router.put('/registrations/:id/sessions', attendeeOnly, validate(pickSchema), async (req, res) => {
  res.json({ registration: await registrations.changeSessions(idParam(req), req.body.sessionIds, req.user) });
});

router.delete('/registrations/:id', attendeeOnly, async (req, res) => {
  await registrations.cancelRegistration(idParam(req), req.user);
  res.status(204).end();
});

export default router;
