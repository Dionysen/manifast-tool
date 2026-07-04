import { parentPort, workerData } from 'node:worker_threads';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';

const { algorithm } = workerData;

function hashFile(filePath) {
  return new Promise((resolve, reject) => {
    const hash = createHash(algorithm);
    const stream = createReadStream(filePath, { highWaterMark: 1024 * 1024 });

    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

parentPort.on('message', async (job) => {
  if (job.type === 'hash') {
    try {
      const digest = await hashFile(job.filePath);
      parentPort.postMessage({ id: job.id, digest });
    } catch (err) {
      parentPort.postMessage({
        id: job.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
});
