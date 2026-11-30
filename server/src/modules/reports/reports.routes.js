import { Router } from 'express';

/*
 * Reports and export - to build (details in docs/api-endpoints.md):
 *   GET    /events/:id/attendees
 *   GET    /events/:id/export/attendees.csv
 *   GET    /events/:id/export/schedule.csv
 */
const router = Router();

export default router;
