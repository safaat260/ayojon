import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { pool } from './db/pool.js';
import { errorHandler, notFound } from './middleware/error.js';
import authRoutes from './modules/auth/auth.routes.js';
import chatRoutes from './modules/chat/chat.routes.js';
import checkinRoutes from './modules/checkin/checkin.routes.js';
import eventRoutes from './modules/events/events.routes.js';
import registrationRoutes from './modules/registrations/registrations.routes.js';
import reportRoutes from './modules/reports/reports.routes.js';
import sessionRoutes from './modules/sessions/sessions.routes.js';
import volunteerRoutes from './modules/volunteers/volunteers.routes.js';

export const app = express();

app.set('trust proxy', env.trustProxy);

app.use(helmet());
app.use(cors({ origin: env.clientUrl }));
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch {
    res.status(503).json({ status: 'error', database: 'not connected' });
  }
});

app.use('/api/auth', authRoutes);

// These modules define their full paths (see docs/api-endpoints.md), so they share one prefix.
app.use('/api', eventRoutes);
app.use('/api', sessionRoutes);
app.use('/api', registrationRoutes);
app.use('/api', chatRoutes);
app.use('/api', volunteerRoutes);
app.use('/api', checkinRoutes);
app.use('/api', reportRoutes);

app.use(notFound);
app.use(errorHandler);
