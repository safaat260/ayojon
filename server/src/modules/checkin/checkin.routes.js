import { Router } from 'express';

/*
 * Check-in - to build (details in docs/api-endpoints.md):
 *   POST   /events/:id/checkin
 *   GET    /events/:id/checkin/search
 *   POST   /registrations/:id/checkin
 *   GET    /events/:id/checkin/stats
 */
const router = Router();

export default router;
