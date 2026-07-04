#!/usr/bin/env node

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { compareManifests } from './lib/compare-manifests.js';

function printHelp() {
  console.log(`Usage: node compare.js <left.json> <right.json> [options]

Compare two manifest files produced by scan.js.

Options:
  --report, -p <file>    Write detailed JSON report to file
  --quiet, -q            Only print summary line
  --help, -h             Show this help

Exit codes:
  0  manifests are identical
  1  differences found or error
`);
}

function parseArgs(argv) {
  const options = {
    left: null,
    right: null,
    report: null,
    quiet: false,
    help: false,
  };

  const positional = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === '--help' || arg === '-h') {
      options.help = true;
      continue;
    }

    if (arg === '--report' || arg === '-p') {
      options.report = argv[i + 1];
      i += 1;
      continue;
    }

    if (arg === '--quiet' || arg === '-q') {
      options.quiet = true;
      continue;
    }

    positional.push(arg);
  }

  if (positional.length >= 1) options.left = positional[0];
  if (positional.length >= 2) options.right = positional[1];
  if (positional.length > 2) {
    throw new Error(`Unexpected arguments: ${positional.slice(2).join(' ')}`);
  }

  return options;
}

async function loadManifest(filePath) {
  const absPath = path.resolve(filePath);
  const raw = await readFile(absPath, 'utf8');
  const manifest = JSON.parse(raw);

  if (!manifest || !Array.isArray(manifest.entries)) {
    throw new Error(`Invalid manifest format: ${absPath}`);
  }

  return manifest;
}

function printSection(title, items, formatter) {
  if (items.length === 0) return;
  console.log(`\n${title} (${items.length}):`);
  const limit = 50;
  for (const item of items.slice(0, limit)) {
    console.log(`  ${formatter(item)}`);
  }
  if (items.length > limit) {
    console.log(`  ... and ${items.length - limit} more`);
  }
}

function printResult(result) {
  console.log('Manifest comparison');
  console.log(`  Left : ${result.meta.left.root} (${result.meta.left.scannedAt})`);
  console.log(`  Right: ${result.meta.right.root} (${result.meta.right.scannedAt})`);

  if (result.identical) {
    console.log('\nResult: IDENTICAL');
    return;
  }

  console.log('\nResult: DIFFERENT');
  console.log(`  Only in left : ${result.summary.onlyInLeft}`);
  console.log(`  Only in right: ${result.summary.onlyInRight}`);
  console.log(`  Type mismatch: ${result.summary.typeMismatch}`);
  console.log(`  Size mismatch: ${result.summary.sizeMismatch}`);
  console.log(`  Hash mismatch: ${result.summary.hashMismatch}`);

  printSection('Only in left', result.onlyInLeft, (e) => `[${e.type}] ${e.path}`);
  printSection('Only in right', result.onlyInRight, (e) => `[${e.type}] ${e.path}`);
  printSection(
    'Type mismatch',
    result.typeMismatch,
    (e) => `${e.path} (left=${e.left}, right=${e.right})`,
  );
  printSection(
    'Size mismatch',
    result.sizeMismatch,
    (e) => `${e.path} (left=${e.leftSize}, right=${e.rightSize})`,
  );
  printSection(
    'Hash mismatch',
    result.hashMismatch,
    (e) => `${e.path}`,
  );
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

  if (!options.left || !options.right) {
    console.error('Error: two manifest files are required.');
    printHelp();
    process.exit(1);
  }

  const left = await loadManifest(options.left);
  const right = await loadManifest(options.right);

  if (left.hashAlgorithm !== right.hashAlgorithm) {
    console.error(
      `Warning: hash settings differ (left=${left.hashAlgorithm ?? 'none'}, ` +
        `right=${right.hashAlgorithm ?? 'none'}). Hash comparison may be skipped.`,
    );
  }

  const result = compareManifests(left, right);

  if (options.report) {
    const reportPath = path.resolve(options.report);
    await writeFile(reportPath, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
    if (!options.quiet) {
      console.error(`Report written to ${reportPath}`);
    }
  }

  if (!options.quiet) {
    printResult(result);
  } else {
    console.log(result.identical ? 'IDENTICAL' : 'DIFFERENT');
  }

  process.exit(result.identical ? 0 : 1);
}

main().catch((err) => {
  console.error(`Compare failed: ${err.message}`);
  process.exit(1);
});
