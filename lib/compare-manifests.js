function entryKey(entry) {
  return `${entry.type}:${entry.path}`;
}

function buildMap(entries) {
  const map = new Map();
  for (const entry of entries) {
    map.set(entryKey(entry), entry);
  }
  return map;
}

function hashField(manifest) {
  return manifest.hashAlgorithm ?? 'sha256';
}

export function compareManifests(left, right) {
  const leftMap = buildMap(left.entries);
  const rightMap = buildMap(right.entries);
  const hashKey = hashField(left) || hashField(right);

  const onlyInLeft = [];
  const onlyInRight = [];
  const typeMismatch = [];
  const sizeMismatch = [];
  const hashMismatch = [];

  for (const [key, leftEntry] of leftMap) {
    const rightEntry = rightMap.get(key);
    if (!rightEntry) {
      onlyInLeft.push(leftEntry);
      continue;
    }

    if (leftEntry.type !== rightEntry.type) {
      typeMismatch.push({ path: leftEntry.path, left: leftEntry.type, right: rightEntry.type });
      continue;
    }

    if (leftEntry.type === 'file') {
      if (leftEntry.size !== rightEntry.size) {
        sizeMismatch.push({
          path: leftEntry.path,
          leftSize: leftEntry.size,
          rightSize: rightEntry.size,
        });
      }

      const leftHash = leftEntry[hashKey];
      const rightHash = rightEntry[hashKey];
      if (leftHash && rightHash && leftHash !== rightHash) {
        hashMismatch.push({
          path: leftEntry.path,
          leftHash,
          rightHash,
        });
      }
    }
  }

  for (const [key, rightEntry] of rightMap) {
    if (!leftMap.has(key)) {
      onlyInRight.push(rightEntry);
    }
  }

  const sortByPath = (a, b) => a.path.localeCompare(b.path, undefined, { sensitivity: 'base' });
  onlyInLeft.sort(sortByPath);
  onlyInRight.sort(sortByPath);
  typeMismatch.sort((a, b) => a.path.localeCompare(b.path, undefined, { sensitivity: 'base' }));
  sizeMismatch.sort((a, b) => a.path.localeCompare(b.path, undefined, { sensitivity: 'base' }));
  hashMismatch.sort((a, b) => a.path.localeCompare(b.path, undefined, { sensitivity: 'base' }));

  const identical =
    onlyInLeft.length === 0 &&
    onlyInRight.length === 0 &&
    typeMismatch.length === 0 &&
    sizeMismatch.length === 0 &&
    hashMismatch.length === 0;

  return {
    identical,
    summary: {
      onlyInLeft: onlyInLeft.length,
      onlyInRight: onlyInRight.length,
      typeMismatch: typeMismatch.length,
      sizeMismatch: sizeMismatch.length,
      hashMismatch: hashMismatch.length,
    },
    onlyInLeft,
    onlyInRight,
    typeMismatch,
    sizeMismatch,
    hashMismatch,
    meta: {
      left: {
        root: left.root,
        scannedAt: left.scannedAt,
        mode: left.mode,
        hashAlgorithm: left.hashAlgorithm,
        stats: left.stats,
      },
      right: {
        root: right.root,
        scannedAt: right.scannedAt,
        mode: right.mode,
        hashAlgorithm: right.hashAlgorithm,
        stats: right.stats,
      },
    },
  };
}
