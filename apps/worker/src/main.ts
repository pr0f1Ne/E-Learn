import { Queue, Worker } from 'bullmq';
import { loadRootEnvironment } from './environment.js';
import { createMediaProcessor } from './media-worker.js';

loadRootEnvironment();

const redisUrl = new URL(process.env.REDIS_URL!);
const connection = {
  host: redisUrl.hostname,
  port: Number(redisUrl.port || 6379),
  username: redisUrl.username || undefined,
  password: redisUrl.password || undefined,
  maxRetriesPerRequest: null,
};
const mediaQueue = new Queue('learnflow-media', { connection });
const media = createMediaProcessor({
  databaseUrl: process.env.DATABASE_URL!,
  bucket: process.env.S3_BUCKET!,
  endpoint: process.env.S3_ENDPOINT?.trim() || undefined,
  region: process.env.S3_REGION!,
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
  accessKeyId: process.env.S3_ACCESS_KEY!,
  secretAccessKey: process.env.S3_SECRET_KEY!,
  clamAvEnabled: process.env.CLAMAV_ENABLED !== 'false',
  clamAvHost: process.env.CLAMAV_HOST?.trim() || undefined,
  clamAvPort: Number(process.env.CLAMAV_PORT ?? 3310),
});
const worker = new Worker(
  'learnflow-system',
  async (job) => {
    console.info(
      JSON.stringify({ level: 'info', service: 'worker', message: 'system job', jobId: job.id }),
    );
  },
  {
    connection,
  },
);
const mediaWorker = new Worker(
  'learnflow-media',
  async (job) => {
    const data = job.data as { assetId: string; eventId: string };
    await media.validate(data.assetId, data.eventId);
  },
  { connection, settings: { backoffStrategy: () => 5_000 } },
);
const dispatcher = setInterval(() => void media.dispatch(mediaQueue), 2_000);
void media.dispatch(mediaQueue);

worker.on('ready', () =>
  console.info(JSON.stringify({ level: 'info', service: 'worker', message: 'ready' })),
);
worker.on('failed', (job, error) =>
  console.error(
    JSON.stringify({
      level: 'error',
      service: 'worker',
      message: 'job failed',
      jobId: job?.id,
      error: error.message,
    }),
  ),
);
worker.on('error', (error) =>
  console.error(
    JSON.stringify({
      level: 'error',
      service: 'worker',
      message: 'worker error',
      error: error.message,
    }),
  ),
);

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.info(JSON.stringify({ level: 'info', service: 'worker', message: 'shutdown', signal }));
  clearInterval(dispatcher);
  await worker.close();
  await mediaWorker.close();
  await mediaQueue.close();
  await media.close();
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
