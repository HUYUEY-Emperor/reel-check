# Reel Check

Can a batch fail with 29 usable pockets for 19 placements? Yes. The two
feeders that need six each can be competing for the very same strip.
This synthetic exercise pairs two local Knolo rules with a small matching
solver. No live production advice or real factory data is included.

## Run

With Node 24, run `node planner.mjs` for both cases or
`node planner.mjs fixture.json` for a single input. No packages are needed.
Run `npm test` for six tests, including every one of the 512 possible
three-feeder, three-strip compatibility graphs checked against an independent
permutation and subset oracle.

For the receipt demo, install the pinned packages once using
`npm ci --ignore-scripts --no-audit --no-fund`. The remaining steps run locally.

- `node replay.mjs` checks the included image, both receipts and the full
  verify and cite outputs. It also swaps the two genuine receipts and requires
  the host to reject both matches. An authentic result can still be irrelevant.
- `npm run demo` builds a fresh V5 image using only the two synthetic notes,
  mounts it with a local read-only policy, runs two MCP searches over stdio,
  exports caller-redacted bundles and executes verify and cite. It writes
  a new .local-run-* directory. Keep that directory local. Fresh receipt
  IDs, dates and citation digests can differ.

## Trace the decision

1. [Strip fit](stripfit.md) deducts three pockets per strip.
   For the [fixture](fixture.json), capacities are 6, 6, 7 and 11.
   F1 can use S1 or S2. F2 must use S1. F3 can use S3 or S4.
2. [Loading rule](laneproof.md) reserves S1 for F2. F1 takes
   S2, F3 takes S3. No usable pockets on a loaded strip go unused.
3. Remove one pocket from S2. Capacity falls to 5. F1 and F2 now have
   only S1 between them. Returning those two IDs, their shared neighbor
   and the shortfall of one explains the hold without listing every assignment.

The solver uses a bit mask of used strips, at most 12 records per side.
Inputs use unique ASCII IDs per side, nonempty lane lists, matching part
codes and integer counts from 0 to 1,000,000 with positive feeder demand.
Tie breaking uses ASCII ID order. Missing or malformed records produce errors.
Rules are implemented in code. The receipt verifies retrieval of the notes.
Tests independently check the computation. Neither establishes real inventory.

## Recorded evidence

The [pinned image](evidence/skills.v5) has these identifiers.

```
sha256     989176750a626fe2fbd6fb2945d6bcf30005ded6cc6c9b189ff6d034b9bfc808
stateRoot  sha256-fb63a5a576fa8ff99155dbec0e4c411b503cf98b1e864d169a46130ff52671ae
```

| Rule | Redacted bundle | Replay | Citation |
| --- | --- | --- | --- |
| Strip fit | [JSON](evidence/stripfit.receipt.json) | [verify](evidence/stripfit.verify.txt) | [cite](evidence/stripfit.cite.txt) |
| Loading | [JSON](evidence/laneproof.receipt.json) | [verify](evidence/laneproof.verify.txt) | [cite](evidence/laneproof.cite.txt) |

[Decision records](evidence/decisions.json) bind each rule to its returned
object ID, receipt ID and citation. The workflow follows the upstream
[pack guide](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md)
and [receipt guide](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md).

## License and authorship

This project, including its two original notes, synthetic examples and
recorded demonstration, is released under [Apache-2.0](LICENSE).
HUYUEY-Emperor is the human entrant in [Knolo Challenge Lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294).
OpenAI Codex produced and tested this submission with the entrant's authorization.
