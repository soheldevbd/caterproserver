import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { toNodeHandler } from 'better-auth/node';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import packages from './routes/packages.js';
import bookings from './routes/bookings.js';

import ai from './routes/ai.js';
import analytics from './routes/analytics.js';
import admin from './routes/admin.js';

const app = express();
app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors({ origin: env.CLIENT_URL, credentials: true }));
await connectDB();
const { auth } = await import('./auth.js');
app.all('/api/auth/*splat', toNodeHandler(auth));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,
  }),
);
app.get('/api/health', (_req, res) =>
  res.json({ status: 'ok', service: 'CaterPro API' }),
);
app.use('/api/packages', packages);
app.use('/api/bookings', bookings);

app.use('/api/ai', ai);
app.use('/api/analytics', analytics);
app.use('/api/admin', admin);
app.use((_req, res) =>
  res.status(404).json({ message: 'API route not found' }),
);
app.use((err: any, _req: any, res: any, _next: any) => {
  console.error(err);
  if (err?.name === 'ZodError')
    return res
      .status(400)
      .json({ message: 'Validation failed', errors: err.issues });
  res
    .status(500)
    .json({
      message:
        env.NODE_ENV === 'production'
          ? 'Internal server error'
          : err.message || 'Unexpected error',
    });
});
app.listen(env.PORT, () =>
  console.log(`CaterPro API listening on ${env.PORT}`),
);
