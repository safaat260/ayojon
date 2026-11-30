import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idParam } from '../../utils/fields.js';
import { ownEvent } from '../events/events.access.js';
import * as volunteers from './volunteers.service.js';

const router = Router();

const EMAIL = 'Enter a valid email.';
const emailSchema = z.object({ email: z.string(EMAIL).trim().toLowerCase().max(150, EMAIL).pipe(z.email(EMAIL)) });

router.get('/events/:id/volunteers', ownEvent, async (req, res) => {
  res.json({ volunteers: await volunteers.listVolunteers(req.event.id) });
});

router.post('/events/:id/volunteers', ownEvent, validate(emailSchema), async (req, res) => {
  await volunteers.addVolunteer(req.event.id, req.body.email);
  res.status(201).json({ volunteers: await volunteers.listVolunteers(req.event.id) });
});

router.delete('/events/:id/volunteers/:userId', ownEvent, async (req, res) => {
  await volunteers.removeVolunteer(req.event.id, idParam(req, 'userId'));
  res.status(204).end();
});

router.get('/volunteer/events', requireAuth, requireRole('volunteer'), async (req, res) => {
  res.json({ events: await volunteers.listAssignedEvents(req.user) });
});

export default router;
