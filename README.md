[![make.fun](https://make.fun/badge/u-kiencx-json-cleanup-sprint-one-program-perfect-7c6c2a88.svg)](https://make.fun/bounty/u-kiencx-json-cleanup-sprint-one-program-perfect-7c6c2a88)
[![make.fun rank](https://make.fun/badge/u-kiencx-json-cleanup-sprint-one-program-perfect-7c6c2a88/nidieys9-cell/json-cleanup-01/rank.svg)](https://make.fun/bounty/u-kiencx-json-cleanup-sprint-one-program-perfect-7c6c2a88)
[![make.fun reward](https://make.fun/badge/u-kiencx-json-cleanup-sprint-one-program-perfect-7c6c2a88/nidieys9-cell/json-cleanup-01/reward.svg)](https://make.fun/bounty/u-kiencx-json-cleanup-sprint-one-program-perfect-7c6c2a88)

# JSON Cleanup Sprint

A small Node.js program (standard library only, Node 22+) that cleans up a
JSON array of records:

- reads a JSON array of objects from **stdin** (input is always valid;
  each record has an integer `id` within the safe-integer range, and the
  empty array is allowed),
- keeps only the **first** record for each `id`, dropping later duplicates,
- sorts the surviving records by `id` in ascending **numeric** order
  (negative ids sort by value, e.g. `-100 < -2 < 0 < 3 < 10`),
- writes the resulting JSON array to **stdout**, with every other field
  of each kept record preserved exactly as given.

## Entry form

The competition entry point is `main.py` at the repository root. Running
it writes one text, `entry.txt`, into the output directory
(`$MAKEFUN_OUTPUT_DIR` when set, otherwise `/output`; the directory is
created if needed). That text is the solution itself: the source code of
the Node.js 22 JavaScript program described below, 993 characters long
(within the 1–1000 character gate). The same source is kept verbatim in
`entry-source.js` for review and as `main.js` for direct running; the
test suite asserts all three copies are byte-for-byte identical.

## Run

```sh
node main.js < input.json
# or
echo '[{"id":2,"a":"first"},{"id":1},{"id":2,"a":"dup"},{"id":-5}]' | node main.js
# [{"id":-5},{"id":1},{"id":2,"a":"first"}]

# Generate the competition entry text:
MAKEFUN_OUTPUT_DIR=/tmp/out python3 -P -s main.py   # writes /tmp/out/entry.txt
```

## How it works

1. **Read** all of stdin in one synchronous call (`fs.readFileSync(0)`).
   The input has to be parsed as a whole anyway, so this avoids streamed
   chunk concatenation. Empty stdin is treated as an empty array.
2. **Dedupe** in a single pass with a `Map` keyed by `id`: the first
   record seen for an id is stored, later duplicates are ignored.
   Records themselves are never copied or rebuilt, so nested objects,
   arrays, unicode, booleans and `null`s pass through untouched.
3. **Sort** the distinct records by `id` with an explicit comparison
   (`a.id < b.id ? -1 : ...`) rather than subtraction, so ordering stays
   exact even at the safe-integer extremes
   (`±9007199254740991`), where `a.id - b.id` would leave the
   safe-integer range.
4. **Write** `JSON.stringify(result)` plus a trailing newline to stdout.

### Complexity

With `n` input records and `k` distinct ids:

- Time: `O(n + k log k)` — linear dedupe, one sort of the survivors.
- Extra space: `O(k)` beyond the parsed input and the output string.

In practice, end-to-end time on large inputs is dominated by JSON
parsing/serialization, not by the dedupe/sort core.

## Tests

```sh
node tests/run-tests.js   # edge cases + fuzzing, exits non-zero on failure
node tests/bench.js       # v1 vs v2 core benchmark + end-to-end timing
```

The test suite is black-box and end to end: it first runs
`python3 -P -s main.py` with `MAKEFUN_OUTPUT_DIR` pointing at a
not-yet-existing directory, asserts the written `entry.txt` is
1–1000 characters, not only whitespace, and byte-for-byte identical to
`entry-source.js` (and `main.js`), then runs that `entry.txt` itself as
the Node program and compares stdout. Coverage: empty array, empty
stdin, single record, negative ids, duplicate ids keeping the first
record with differing fields, already-sorted and reverse-sorted input,
safe-integer boundary ids, preservation of nested
objects/arrays/unicode/booleans/nulls/escapes, whitespace-padded input,
a 100k-record input, and 300 rounds of seeded randomized fuzzing
checked against a simple independent reference implementation
(320 checks in total).

## Iteration notes

- **v1** — streamed stdin chunks, `Set` + push dedupe, `a.id - b.id`
  comparator. Passed all tests.
- **v2** — one synchronous stdin read, single-pass
  `Map` dedupe (first-wins is self-documenting), explicit comparator
  for exact ordering at safe-integer extremes. A `Float64Array` id-sort
  variant was also benchmarked and discarded: it was slower than the
  plain comparator sort at every size tried. The v1/v2 cores benchmark
  within noise of each other (~±10% on a shared CPU); v2 was kept for
  correctness clarity and the simpler I/O path.
- **v3** (current entry) — the v2 algorithm unchanged, with the source
  polished to fit the competition's 1000-character entry-text gate:
  comments trimmed to the first-wins rule, the explicit comparator and
  the complexity, landing at 993 characters (`entry-source.js`, written
  out by `main.py` as `entry.txt`).

## License

MIT — see [LICENSE](LICENSE).
