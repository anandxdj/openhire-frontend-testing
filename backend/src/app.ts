import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { createServer } from 'http';
import { Server } from 'socket.io';

import { pingSupabase } from './common/config/supabase';
import { connectRedis, redisClient } from './common/config/redis';
import { setupCheckpointer } from './common/config/checkpointer';
import { setupSocket } from './common/realtime/socket';
import { errorHandler } from './common/middlewares/errorHandler';

// --- Module routers (uncomment as each Phase-0 module lands) ---
// import authRouter from './modules/auth/auth.route';
// import tenantsRouter from './modules/tenants/tenants.route';
// import jobsRouter from './modules/jobs/jobs.route';
// import pipelinesRouter from './modules/pipelines/pipelines.route';
// import applicationsRouter from './modules/applications/applications.route';

const app = express();
app.set('trust proxy', 1);
const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: '*', methods: ['GET', 'POST'] } });

app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:3000', credentials: true }));
app.use(express.json());
app.use(cookieParser());

// Liveness: process is up.
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK', message: 'Agentic Hiring backend is running 🚀' });
});

// Readiness: dependencies connected.
app.get('/ready', (req, res) => {
  const redisReady = redisClient.isOpen;
  if (!redisReady) {
    return res.status(503).json({ status: 'NOT_READY', services: { redis: redisReady } });
  }
  return res.status(200).json({ status: 'READY', services: { redis: redisReady } });
});

// --- Mount module routers here (Phase 0) ---
// app.use('/api/auth', authRouter);
// app.use('/api/tenants', tenantsRouter);
// app.use('/api/jobs', jobsRouter);
// app.use('/api/pipelines', pipelinesRouter);
// app.use('/api/applications', applicationsRouter);

app.use(errorHandler); // MUST be last

const PORT = process.env.PORT || 5000;

// Boot order matters: DB → Redis → checkpointer → socket → listen.
const bootstrap = async () => {
  await pingSupabase();
  await connectRedis();
  await setupCheckpointer();
  await setupSocket(io);
  httpServer.listen(PORT, () => console.log(`[Server] Running on port ${PORT}`));
};

void bootstrap();
