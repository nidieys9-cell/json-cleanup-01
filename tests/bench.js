'use strict';

// Benchmark comparing the v1 and v2 core algorithms in-process
// (stdin/stdout excluded), plus an end-to-end timing of `node main.js`.
// Variants are interleaved in rotated order to cancel machine drift;
// treat the numbers as approximate. Run: node tests/bench.js

const { spawnSync } = require('node:child_process');
const path = require('node:path');

// v1 core: Set + push, subtraction comparator.
function v1(records) {
  const seen = new Set();
  const unique = [];
  for (const record of records) {
    if (!seen.has(record.id)) {
      seen.add(record.id);
      unique.push(record);
    }
  }
  unique.sort((a, b) => a.id - b.id);
  return unique;
}

// v2 core (what main.js uses): single Map pass, explicit comparator.
function v2(records) {
  const firstById = new Map();
  for (const record of records) {
    if (!firstById.has(record.id)) firstById.set(record.id, record);
  }
  return [...firstById.values()].sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  );
}

function makeRecords(n, distinct) {
  const records = new Array(n);
  for (let i = 0; i < n; i++) {
    records[i] = { id: ((i * 7919) % distinct) - (distinct >> 1), seq: i, name: 'record' };
  }
  return records;
}

const VARIANTS = [
  ['v1 (Set + push) ', v1],
  ['v2 (Map, 1 pass)', v2],
];

for (const [n, distinct, rounds] of [
  [10000, 5000, 30],
  [200000, 100000, 8],
  [200000, 200000, 8], // no duplicates: worst case for sort size
]) {
  const records = makeRecords(n, distinct);
  for (const [, fn] of VARIANTS) fn(records); // warm up JIT
  const totals = new Map(VARIANTS.map(([label]) => [label, 0]));
  let outLength = 0;
  for (let round = 0; round < rounds; round++) {
    const order = round % 2 === 0 ? VARIANTS : [...VARIANTS].reverse();
    for (const [label, fn] of order) {
      const start = process.hrtime.bigint();
      outLength = fn(records).length;
      totals.set(label, totals.get(label) + Number(process.hrtime.bigint() - start) / 1e6);
    }
  }
  console.log(`\n--- ${n} records, up to ${distinct} distinct ids -> ${outLength} out ---`);
  for (const [label, total] of totals) {
    console.log(`${label}: ${(total / rounds).toFixed(2)} ms/run avg (${rounds} interleaved rounds)`);
  }
}

// End-to-end: spawn the real program with a large payload.
{
  const records = makeRecords(200000, 100000);
  const input = JSON.stringify(records);
  const main = path.join(__dirname, '..', 'main.js');
  const start = process.hrtime.bigint();
  const result = spawnSync(process.execPath, [main], {
    input,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  const outCount = JSON.parse(result.stdout).length;
  console.log(
    `\nend-to-end node main.js: ${ms.toFixed(1)} ms ` +
      `(${(input.length / 1e6).toFixed(1)} MB in, ${records.length} -> ${outCount} records, ` +
      `includes process start + JSON parse/stringify)`,
  );
}
