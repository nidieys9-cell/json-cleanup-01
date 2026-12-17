// JSON Cleanup (Node.js 22, standard library only)
// Keep the first record per id, sort by ascending numeric id, write
// to stdout. Records are never rebuilt; other fields stay exact.
const fs = require('node:fs');

// Read stdin synchronously; the JSON is parsed as a whole. Empty
// stdin counts as an empty array.
const input = fs.readFileSync(0, 'utf8');
const records = input.trim() ? JSON.parse(input) : [];

// One pass, first-wins: keep only the first record for each id;
// later duplicates are dropped regardless of fields.
const firstById = new Map();
for (const record of records) {
  if (!firstById.has(record.id)) firstById.set(record.id, record);
}

// Explicit comparison, not subtraction, is exact for negative and
// safe-integer-extreme ids. Time O(n + k log k), extra space O(k), for
// n records with k distinct ids.
const cleaned = [...firstById.values()].sort((a, b) =>
  a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
process.stdout.write(JSON.stringify(cleaned) + '\n');
