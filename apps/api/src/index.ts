import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import multer from 'multer';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase, getDatabaseMode } from './config/db.js';
import { ensureRoleDefinitions } from './utils/roles.js';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import adminRoutes from './routes/admin.js';
import academicRoutes from './routes/academic.js';
import admissionsRoutes from './routes/admissions.js';
import timetableRoutes from './routes/timetable.js';
import attendanceRoutes from './routes/attendance.js';
import feesRoutes from './routes/fees.js';
import examsRoutes from './routes/exams.js';
import lmsRoutes from './routes/lms.js';
import qrRoutes from './routes/qr.js';
import reportsRoutes from './routes/reports.js';

const app = express();

app.use(helmet());
app.use(cors({ origin: env.clientOrigin, credentials: true }));
app.use(cookieParser());
app.use(express.json({ limit: '5mb' }));

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    dbMode: getDatabaseMode(),
    timestamp: new Date().toISOString(),
  });
});

// Mount API routers
app.use('/api/auth', authRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/academic', academicRoutes);
app.use('/api/admissions', admissionsRoutes);
app.use('/api/timetable', timetableRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/fees', feesRoutes);
app.use('/api/exams', examsRoutes);
app.use('/api/lms', lmsRoutes);
app.use('/api/qr', qrRoutes);
app.use('/api/reports', reportsRoutes);

// 404 handler for unknown API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found', code: 'NOT_FOUND' });
});

// Centralized JSON error handler
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err?.code === 11000) {
    const fields = err.keyValue ? Object.keys(err.keyValue).join(', ') : 'unique field';
    res.status(409).json({
      error: `Duplicate value for ${fields}. Record already exists.`,
      code: 'DUPLICATE_KEY',
    });
    return;
  }

  if (err?.name === 'CastError') {
    res.status(400).json({
      error: `Invalid identifier format for ${err.path || 'parameter'}`,
      code: 'INVALID_ID',
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    res.status(400).json({
      error: err.message,
      code: 'UPLOAD_ERROR',
    });
    return;
  }

  const status = typeof err?.status === 'number' ? err.status : 500;
  console.error('[API Error]', err);
  res.status(status).json({
    error: status >= 500 ? 'Internal server error' : err?.message || 'Request failed',
    code: err?.code || 'INTERNAL_ERROR',
  });
});

let server: ReturnType<typeof app.listen> | null = null;

async function start(): Promise<void> {
  await connectDatabase();
  await ensureRoleDefinitions();

  server = app.listen(env.port, () => {
    console.log(`[API] CAS ERP API listening on http://localhost:${env.port}`);
  });
}

async function shutdown(signal: string): Promise<void> {
  console.log(`\n[API] Received ${signal}. Shutting down gracefully...`);
  if (server) {
    await new Promise<void>((resolve) => server!.close(() => resolve()));
  }
  await disconnectDatabase();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

start().catch((err) => {
  console.error('[API] Failed to start:', err);
  process.exit(1);
});
