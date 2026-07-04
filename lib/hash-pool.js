import { Worker } from 'node:worker_threads';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workerPath = path.join(__dirname, 'hash-worker.js');

export class HashPool {
  constructor({ workerCount, algorithm, onProgress }) {
    this.algorithm = algorithm;
    this.onProgress = onProgress ?? (() => {});
    this.workerCount = Math.max(1, workerCount || os.cpus().length);
    this.workers = [];
    this.queue = [];
    this.pending = new Map();
    this.nextJobId = 0;
    this.completed = 0;
    this.total = 0;
    this.closed = false;
  }

  start() {
    for (let i = 0; i < this.workerCount; i += 1) {
      const slot = {
        worker: new Worker(workerPath, {
          workerData: { algorithm: this.algorithm },
        }),
        busy: false,
      };

      slot.worker.on('message', (result) => {
        const job = this.pending.get(result.id);
        if (!job) return;

        this.pending.delete(result.id);
        this.completed += 1;
        this.onProgress(this.completed, this.total);

        if (result.error) {
          job.reject(new Error(result.error));
        } else {
          job.resolve(result.digest);
        }

        this.dispatch(slot);
      });

      slot.worker.on('error', (err) => {
        for (const [, job] of this.pending) {
          job.reject(err);
        }
        this.pending.clear();
      });

      this.workers.push(slot);
    }
  }

  dispatch(workerSlot) {
    if (this.closed || this.queue.length === 0) {
      workerSlot.busy = false;
      return;
    }

    const job = this.queue.shift();
    workerSlot.busy = true;
    workerSlot.worker.postMessage({
      type: 'hash',
      id: job.id,
      filePath: job.filePath,
    });
  }

  hashFile(filePath) {
    if (this.closed) {
      return Promise.reject(new Error('Hash pool is closed'));
    }

    const id = this.nextJobId;
    this.nextJobId += 1;
    this.total += 1;

    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, filePath });
      this.queue.push({ id, filePath });

      for (const slot of this.workers) {
        if (!slot.busy) {
          this.dispatch(slot);
          break;
        }
      }
    });
  }

  async close() {
    this.closed = true;
    await Promise.all(this.workers.map(({ worker }) => worker.terminate()));
    this.workers = [];
  }
}
