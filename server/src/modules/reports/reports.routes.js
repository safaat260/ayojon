import { Router } from 'express';
import { z } from 'zod';
import { ownEvent } from '../events/events.access.js';
import * as reports from './reports.service.js';

const router = Router();

// a wrong filter is ignored instead of giving an error
const filterSchema = z.object({
  q: z.string().trim().max(100).catch(''),
  sessionId: z.coerce.number().int().positive().max(2147483647).optional().catch(undefined),
  checkedIn: z.enum(['yes', 'no']).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(100000).catch(1),
});

router.get('/events/:id/attendees', ownEvent, async (req, res) => {
  res.json(await reports.listAttendees(req.event, filterSchema.parse(req.query)));
});

const sendCsv = (res, name, csv) => res.attachment(name).type('text/csv; charset=utf-8').set('Cache-Control', 'no-store').send(csv);

router.get('/events/:id/export/attendees.csv', ownEvent, async (req, res) => {
  sendCsv(res, 'attendees.csv', await reports.attendeesCsv(req.event));
});

router.get('/events/:id/export/schedule.csv', ownEvent, async (req, res) => {
  sendCsv(res, 'schedule.csv', await reports.scheduleCsv(req.event));
});

export default router;
