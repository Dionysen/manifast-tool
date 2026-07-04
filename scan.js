#!/usr/bin/env node

import { access, writeFile } from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { resolveRoot } from './lib/path-utils.js';
import { scanDirectory } from './lib/scanner.js';

function printHelp() {
  console.log(`Usage: node scan.js --root <dir> --out <manifest.json> [options]

Scan a directory recursively and write a manifest for later comparison.

Options:
  --root, -r <dir>       Directory to scan (required)
  --out, -o <file>       Output manifest JSON path (required)
  --mode, -m <mode>      quick | full (default: quick)
                         quick = path + type + size
                         full  = quick + file hash
  --hash <algorithm>     Hash algorithm for full mode (default: sha256)
  --workers, -w <n>      Parallel hash workers (default: CPU count)
  --help, -h             Show this help

Examples:
  node scan.js -r D:\\build\\output -o baseline.json
  node scan.js -r D:\\build\\output -o baseline-full.json -m full -w 8
`);
}

function parseArgs(argv) {
  const options = {
    root: null,
    out: null,
    mode: 'quick',
    hash: 'sha256',
    workers: os.cpus().length,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === '--help' || arg === '-h') {
      options.help = true;
      continue;
    }

    if (arg === '--root' || arg === '-r') {
      options.root = argv[i + 1];
      i += 1;
      continue;
    }

    if (arg === '--out' || arg === '-o') {
      options.out = argv[i + 1];
      i += 1;
      continue;
    }

    if (arg === '--mode' || arg === '-m') {
      options.mode = argv[i + 1];
      i += 1;
      continue;
    }

    if (arg === '--hash') {
      options.hash = argv[i + 1];
      i += 1;
      continue;
    }

    if (arg === '--workers' || arg === '-w') {
      options.workers = Number.parseInt(argv[i + 1], 10);
      i += 1;
      continue;
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  return options;
}

async function ensureDirectory(root) {
  try {
    await access(root, fsConstants.R_OK);
  } catch {
    throw new Error(`Root directory does not exist or is not readable: ${root}`);
  }
}

async function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(err.message);
    printHelp();
    process.exit(1);
  }

  if (options.help) {
    printHelp();
    return;
  }

  if (!options.root || !options.out) {
    console.error('Error: --root and --out are required.');
    printHelp();
    process.exit(1);
  }

  if (!['quick', 'full'].includes(options.mode)) {
    console.error('Error: --mode must be quick or full.');
    process.exit(1);
  }

  if (!Number.isFinite(options.workers) || options.workers < 1) {
    console.error('Error: --workers must be a positive integer.');
    process.exit(1);
  }

  const root = resolveRoot(options.root);
  await ensureDirectory(root);

  const started = Date.now();
  const manifest = await scanDirectory({
    root,
    mode: options.mode,
    hashAlgorithm: options.hash,
    workers: options.workers,
    onStatus: (message) => console.error(message),
  });

  const outPath = path.resolve(options.out);
  await writeFile(outPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  const elapsedSec = ((Date.now() - started) / 1000).toFixed(1);
  console.error(
    `Done. ${manifest.stats.files} files, ${manifest.stats.directories} dirs, ` +
      `${manifest.stats.totalEntries} entries, ${elapsedSec}s`,
  );
  console.log(outPath);
}

main().catch((err) => {
  console.error(`Scan failed: ${err.message}`);
  process.exit(1);
});
