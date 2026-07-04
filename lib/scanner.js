import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { normalizeRelPath } from './path-utils.js';
import { HashPool } from './hash-pool.js';

async function walkDirectory(absDir, root, entries, fileJobs) {
  const relDir = normalizeRelPath(path.relative(root, absDir));

  if (relDir !== '' && relDir !== '.') {
    entries.push({ path: relDir, type: 'dir' });
  }

  let names;
  try {
    names = await readdir(absDir, { withFileTypes: true });
  } catch (err) {
    throw new Error(`Failed to read directory "${absDir}": ${err.message}`);
  }

  names.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

  for (const dirent of names) {
    const absPath = path.join(absDir, dirent.name);
    const relPath = normalizeRelPath(path.relative(root, absPath));

    if (dirent.isDirectory()) {
      await walkDirectory(absPath, root, entries, fileJobs);
      continue;
    }

    if (dirent.isFile()) {
      const fileStat = await stat(absPath);
      const entry = {
        path: relPath,
        type: 'file',
        size: fileStat.size,
      };
      entries.push(entry);
      fileJobs.push({ entry, absPath });
      continue;
    }

    if (dirent.isSymbolicLink()) {
      entries.push({ path: relPath, type: 'symlink' });
    }
  }
}

function formatProgress(done, total) {
  const pct = total === 0 ? 100 : Math.floor((done / total) * 100);
  process.stderr.write(`\rHashing: ${done}/${total} (${pct}%)`);
}

export async function scanDirectory({
  root,
  mode = 'quick',
  hashAlgorithm = 'sha256',
  workers,
  onStatus,
}) {
  const notify = onStatus ?? (() => {});
  const entries = [];
  const fileJobs = [];

  notify('Scanning directory tree...');
  await walkDirectory(root, root, entries, fileJobs);

  entries.sort((a, b) => {
    if (a.path === b.path) {
      return a.type.localeCompare(b.type);
    }
    return a.path.localeCompare(b.path, undefined, { sensitivity: 'base' });
  });

  const withHash = mode === 'full';
  if (withHash && fileJobs.length > 0) {
    notify(`Hashing ${fileJobs.length} files...`);
    const pool = new HashPool({
      workerCount: workers,
      algorithm: hashAlgorithm,
      onProgress: formatProgress,
    });
    pool.start();

    try {
      await Promise.all(
        fileJobs.map(async ({ entry, absPath }) => {
          entry[hashAlgorithm] = await pool.hashFile(absPath);
        }),
      );
    } finally {
      process.stderr.write('\n');
      await pool.close();
    }
  }

  const dirCount = entries.filter((e) => e.type === 'dir').length;
  const fileCount = entries.filter((e) => e.type === 'file').length;
  const symlinkCount = entries.filter((e) => e.type === 'symlink').length;

  return {
    version: 1,
    root,
    scannedAt: new Date().toISOString(),
    mode,
    hashAlgorithm: withHash ? hashAlgorithm : null,
    stats: {
      totalEntries: entries.length,
      directories: dirCount,
      files: fileCount,
      symlinks: symlinkCount,
      totalBytes: fileJobs.reduce((sum, { entry }) => sum + entry.size, 0),
    },
    entries,
  };
}
