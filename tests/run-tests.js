'use strict';

// Black-box tests for the submitted entry, end to end:
//   1. run `python3 -P -s main.py` with MAKEFUN_OUTPUT_DIR pointing at a
//      not-yet-existing directory, as the grader runs the entry point;
//   2. assert the written entry.txt is 1..1000 UTF-8 characters, not
//      only whitespace, and byte-for-byte identical to entry-source.js
//      (so the source embedded in main.py matches the reviewed file);
//   3. run that entry.txt itself as the Node program, feed JSON on
//      stdin, and compare stdout on edge cases plus randomized fuzzing
//      against a simple, obviously-correct reference implementation.

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

const ROOT = path.join(__dirname, '..');
const MAX = Number.MAX_SAFE_INTEGER; // 9007199254740991
const MIN = Number.MIN_SAFE_INTEGER; // -9007199254740991

let passed = 0;
let failed = 0;

function checkEntry(name, fn) {
  try {
    fn();
    passed++;
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}\n  ${err.message}`);
  }
}

// --- Entry generation: main.py -> entry.txt -------------------------------

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'json-cleanup-'));
// Nested and not yet existing: main.py must create the output directory.
const outputDir = path.join(tmpDir, 'nested', 'output');
const ENTRY = path.join(outputDir, 'entry.txt');

const pyResult = spawnSync(
  process.env.PYTHON || 'python3',
  ['-P', '-s', path.join(ROOT, 'main.py')],
  {
    encoding: 'utf8',
    env: { ...process.env, MAKEFUN_OUTPUT_DIR: outputDir },
  },
);

checkEntry('main.py exits 0 and creates the output directory', () => {
  assert.strictEqual(pyResult.status, 0, pyResult.stderr);
  assert.ok(fs.statSync(ENTRY).isFile());
});

const entryBytes = fs.readFileSync(ENTRY);
const entryText = entryBytes.toString('utf8');
const sourceBytes = fs.readFileSync(path.join(ROOT, 'entry-source.js'));

checkEntry('entry.txt is byte-for-byte entry-source.js', () => {
  assert.ok(entryBytes.equals(sourceBytes));
});

checkEntry('entry.txt is 1..1000 characters, not only whitespace', () => {
  const chars = [...entryText].length;
  assert.ok(chars >= 1 && chars <= 1000, `${chars} characters`);
  assert.ok(entryText.trim() !== '');
  console.log(`entry.txt: ${chars} characters`);
});

checkEntry('main.js is the same program as entry-source.js', () => {
  assert.ok(fs.readFileSync(path.join(ROOT, 'main.js')).equals(sourceBytes));
});

function runProgram(inputText) {
  const result = spawnSync(process.execPath, [ENTRY], {
    input: inputText,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(`exit ${result.status}: ${result.stderr}`);
  }
  return result.stdout;
}

function check(name, input, expected) {
  try {
    const out = runProgram(JSON.stringify(input));
    assert.deepStrictEqual(JSON.parse(out), expected);
    // Output must be a single JSON array (one line, trailing newline ok).
    assert.ok(out.trimEnd().startsWith('[') && out.trimEnd().endsWith(']'));
    passed++;
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}\n  ${err.message}`);
  }
}

// Reference: first occurrence wins, then numeric ascending sort.
// Written differently from main.js on purpose (indexOf scan, no Map/Set).
function reference(records) {
  const kept = [];
  for (const record of records) {
    if (!kept.some((r) => r.id === record.id)) kept.push(record);
  }
  return kept.slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

// --- Edge cases -----------------------------------------------------------

check('empty array', [], []);
check('single record', [{ id: 42, name: 'only' }], [{ id: 42, name: 'only' }]);
check('single negative id', [{ id: -7 }], [{ id: -7 }]);
check('id zero', [{ id: 0, v: 'zero' }], [{ id: 0, v: 'zero' }]);

check(
  'negative ids sort numerically, not lexicographically',
  [{ id: 10 }, { id: -2 }, { id: 3 }, { id: -100 }, { id: 0 }],
  [{ id: -100 }, { id: -2 }, { id: 0 }, { id: 3 }, { id: 10 }],
);

check(
  'duplicate id keeps first record, fields differ',
  [
    { id: 2, tag: 'first-2' },
    { id: 1, tag: 'first-1' },
    { id: 2, tag: 'second-2', extra: true },
    { id: 1, tag: 'second-1' },
    { id: 2, tag: 'third-2' },
  ],
  [
    { id: 1, tag: 'first-1' },
    { id: 2, tag: 'first-2' },
  ],
);

check(
  'all same id keeps only the first',
  [{ id: 5, n: 1 }, { id: 5, n: 2 }, { id: 5, n: 3 }],
  [{ id: 5, n: 1 }],
);

check(
  'already sorted stays sorted',
  [{ id: -3 }, { id: 0 }, { id: 4 }, { id: 9 }],
  [{ id: -3 }, { id: 0 }, { id: 4 }, { id: 9 }],
);

check(
  'reverse sorted gets sorted',
  [{ id: 9 }, { id: 4 }, { id: 0 }, { id: -3 }],
  [{ id: -3 }, { id: 0 }, { id: 4 }, { id: 9 }],
);

check(
  'safe-integer boundaries',
  [
    { id: MAX, tag: 'max' },
    { id: MIN, tag: 'min' },
    { id: MAX - 1, tag: 'max-1' },
    { id: MIN + 1, tag: 'min+1' },
    { id: 0, tag: 'zero' },
    { id: MAX, tag: 'max-dup' },
    { id: MIN, tag: 'min-dup' },
  ],
  [
    { id: MIN, tag: 'min' },
    { id: MIN + 1, tag: 'min+1' },
    { id: 0, tag: 'zero' },
    { id: MAX - 1, tag: 'max-1' },
    { id: MAX, tag: 'max' },
  ],
);

check(
  'all field types preserved verbatim',
  [
    {
      id: 2,
      text: 'héllo 世界 🚀',
      empty: '',
      int: -123,
      float: 3.14159,
      exp: 1e21,
      yes: true,
      no: false,
      nothing: null,
      list: [1, 'two', null, [3], { four: 4 }],
      nested: { deep: { deeper: { id: 999, keep: 'me' } }, arr: [] },
    },
    { id: 1, only: 'id-plus-this' },
    { id: 3 },
  ],
  [
    { id: 1, only: 'id-plus-this' },
    {
      id: 2,
      text: 'héllo 世界 🚀',
      empty: '',
      int: -123,
      float: 3.14159,
      exp: 1e21,
      yes: true,
      no: false,
      nothing: null,
      list: [1, 'two', null, [3], { four: 4 }],
      nested: { deep: { deeper: { id: 999, keep: 'me' } }, arr: [] },
    },
    { id: 3 },
  ],
);

check(
  'nested id fields do not affect dedupe/sort',
  [
    { id: 2, child: { id: 1 } },
    { id: 1, child: { id: 2 } },
  ],
  [
    { id: 1, child: { id: 2 } },
    { id: 2, child: { id: 1 } },
  ],
);

check(
  'string escapes and control characters round-trip',
  [{ id: 1, s: 'quote " backslash \\ newline \n tab \t' }],
  [{ id: 1, s: 'quote " backslash \\ newline \n tab \t' }],
);

// Pretty-printed / whitespace-padded input (still valid JSON).
try {
  const out = runProgram('  [\n  { "id": 2 },\n  { "id": 1 }\n]\n');
  assert.deepStrictEqual(JSON.parse(out), [{ id: 1 }, { id: 2 }]);
  passed++;
} catch (err) {
  failed++;
  console.error(`FAIL: whitespace-padded input\n  ${err.message}`);
}

// Empty stdin is treated like an empty array.
try {
  assert.deepStrictEqual(JSON.parse(runProgram('')), []);
  assert.deepStrictEqual(JSON.parse(runProgram('  \n')), []);
  passed++;
} catch (err) {
  failed++;
  console.error(`FAIL: empty stdin\n  ${err.message}`);
}

// Large input: 100k records, half duplicates, shuffled deterministically.
{
  const big = [];
  for (let i = 0; i < 100000; i++) {
    big.push({ id: ((i * 7919) % 50000) - 25000, seq: i, payload: 'x'.repeat(8) });
  }
  check('100k records with duplicates', big, reference(big));
}

// --- Fuzz -----------------------------------------------------------------

// Deterministic PRNG (mulberry32) so failures reproduce exactly.
function mulberry32(seed) {
  return function next() {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(0xc1ea4);
const idPool = [MIN, MIN + 1, -1000, -2, -1, 0, 1, 2, 3, 1000, MAX - 1, MAX];

function randomValue(depth) {
  const r = rand();
  if (depth > 2 || r < 0.35) {
    const scalars = [null, true, false, 0, -1.5, 1e10, '', 'text', '中文🚀', 'a"b\\c'];
    return scalars[Math.floor(rand() * scalars.length)];
  }
  if (r < 0.65) {
    return Array.from({ length: Math.floor(rand() * 4) }, () => randomValue(depth + 1));
  }
  const obj = {};
  const keys = ['a', 'b', 'nested', 'value'];
  for (let i = 0; i < Math.floor(rand() * 3); i++) {
    obj[keys[Math.floor(rand() * keys.length)] + i] = randomValue(depth + 1);
  }
  return obj;
}

const FUZZ_ROUNDS = 300;
for (let round = 0; round < FUZZ_ROUNDS; round++) {
  const size = Math.floor(rand() * 60); // includes 0
  const records = [];
  for (let i = 0; i < size; i++) {
    // Mix pooled ids (many collisions + boundaries) with fresh ids.
    const id =
      rand() < 0.6
        ? idPool[Math.floor(rand() * idPool.length)]
        : Math.floor(rand() * 2001) - 1000;
    records.push({ id, seq: i, data: randomValue(0) });
  }
  check(`fuzz round ${round} (size ${size})`, records, reference(records));
}

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed (${passed + failed} total)`);
process.exit(failed === 0 ? 0 : 1);
