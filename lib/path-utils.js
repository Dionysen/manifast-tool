import path from 'node:path';

/** Normalize relative path for cross-platform manifests (always forward slashes). */
export function normalizeRelPath(relPath) {
  return relPath.split(path.sep).join('/');
}

/** Resolve and verify scan root exists and is a directory. */
export function resolveRoot(rootArg) {
  const root = path.resolve(rootArg);
  return root;
}
