import { Router } from 'express';
import { optionalAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idParam } from '../../utils/fields.js';
import { organizerOnly, ownEvent } from './events.access.js';
import { createEventSchema, roomSchema, statusSchema, updateEventSchema } from './events.schema.js';
import * as events from './events.service.js';

const router = Router();

router.get('/events', async (req, res) => {
  const search = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  res.json({ events: await events.listPublicEvents(search) });
});

router.get('/events/:id', optionalAuth, async (req, res) => {
  res.json({ event: await events.getEvent(idParam(req), req.user) });
});

router.get('/organizer/events', organizerOnly, async (req, res) => {
  res.json({ events: await events.listOwnEvents(req.user) });
});

router.get('/organizer/events/:id/stats', ownEvent, async (req, res) => {
  res.json(await events.getEventStats(req.event));
});

router.post('/events', organizerOnly, validate(createEventSchema), async (req, res) => {
  const id = await events.createEvent(req.body, req.user);
  res.status(201).json({ event: await events.getEvent(id, req.user) });
});

router.put('/events/:id', organizerOnly, validate(updateEventSchema), async (req, res) => {
  const id = idParam(req);
  await events.updateEvent(id, req.body, req.user);
  res.json({ event: await events.getEvent(id, req.user) });
});

router.patch('/events/:id/status', organizerOnly, validate(statusSchema), async (req, res) => {
  const id = idParam(req);
  await events.changeStatus(id, req.body.status, req.user);
  res.json({ event: await events.getEvent(id, req.user) });
});

router.delete('/events/:id', organizerOnly, async (req, res) => {
  await events.deleteEvent(idParam(req), req.user);
  res.status(204).end();
});

router.post('/events/:id/rooms', organizerOnly, validate(roomSchema), async (req, res) => {
  res.status(201).json({ room: await events.addRoom(idParam(req), req.body, req.user) });
});

router.put('/rooms/:id', organizerOnly, validate(roomSchema), async (req, res) => {
  res.json({ room: await events.updateRoom(idParam(req), req.body, req.user) });
});

router.delete('/rooms/:id', organizerOnly, async (req, res) => {
  await events.deleteRoom(idParam(req), req.user);
  res.status(204).end();
});

export default router;
