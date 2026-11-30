import { Router } from 'express';

/*
 * Events and rooms - to build (details in docs/api-endpoints.md):
 *   GET    /events
 *   GET    /events/:id
 *   GET    /organizer/events
 *   POST   /events
 *   PUT    /events/:id
 *   PATCH  /events/:id/status
 *   DELETE /events/:id
 *   POST   /events/:id/rooms
 *   PUT    /rooms/:id
 *   DELETE /rooms/:id
 */
const router = Router();

export default router;
