import { Router } from 'express';

/*
 * Registrations and tickets - to build (details in docs/api-endpoints.md):
 *   POST   /events/:id/register
 *   GET    /me/registrations
 *   GET    /registrations/:id
 *   PUT    /registrations/:id/sessions
 *   DELETE /registrations/:id
 */
const router = Router();

export default router;
