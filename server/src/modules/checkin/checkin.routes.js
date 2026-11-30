import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idParam } from '../../utils/fields.js';
import * as checkin from './checkin.service.js';

const router = Router();
const volunteerOnly = [requireAuth, requireRole('volunteer')];

async function loadAssignedEvent(req, res, next) {
  req.event = await checkin.assertAssigned(idParam(req), req.user);
  next();
}

const TOKEN = 'Scan a QR code.';
const tokenSchema = z.object({ qrToken: z.string(TOKEN).trim().min(1, TOKEN).max(500, 'This is not a valid ticket.') });

router.post('/events/:id/checkin', volunteerOnly, loadAssignedEvent, validate(tokenSchema), async (req, res) => {
  const ticket = await checkin.checkInByToken(req.event, req.body.qrToken, req.user);
  res.json({ ticket, stats: await checkin.getStats(req.event.id) });
});

router.get('/events/:id/checkin/search', volunteerOnly, loadAssignedEvent, async (req, res) => {
  const text = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  res.json({ attendees: await checkin.searchAttendees(req.event.id, text), limit: checkin.SEARCH_LIMIT });
});

router.post('/registrations/:id/checkin', volunteerOnly, async (req, res) => {
  res.json({ ticket: await checkin.checkInById(idParam(req), req.user) });
});

router.get('/events/:id/checkin/stats', requireAuth, requireRole('volunteer', 'organizer'), async (req, res) => {
  const id = idParam(req);
  await checkin.assertCanSeeStats(id, req.user);
  res.json(await checkin.getStats(id));
});

export default router;
