# Common worker protocol — 2026-12-29 team codebase evaluation

You are a read-only reviewer. Do not modify application source, tests, docs, or git state.

## Paths

- Repo: `/home/nomad/ai/projects/repositories/solar-system-realistic-sim`
- Tracker: `/home/nomad/ai/projects/repositories/solar-system-realistic-sim/records/audits/2026-12-29-team-codebase-eval-tracker.md`
- Lock: `/home/nomad/ai/projects/repositories/solar-system-realistic-sim/records/audits/2026-12-29-team-codebase-eval-evidence/tracker.lock`
- Your report: `/home/nomad/ai/projects/repositories/solar-system-realistic-sim/records/audits/2026-12-29-team-codebase-eval-evidence/reports/<your-id>.md`

## Steps

1. Read this protocol, your squad brief, and the tracker.
2. Append a start line with flock.
3. Read every owned file completely. Follow call sites outside ownership only as needed to prove a defect.
4. Hunt: logic errors, math/units/frames, bombs, consistency, weak tests, dead claims, security in proportion.
5. Write your report file. Then append a finished line with flock.
6. Return the same report text as your final response.

## Report format

```
ID / SQUAD / ROLE
REVISION: working tree on 1c7da2f (dirty)
FILES READ
FINDINGS severity-ordered:
[P0|P1|P2|P3] Title — path:line
Scenario, expected vs actual, why it is wrong. Reachability.
If none: No findings.
CLEAN AREAS
UNCERTAINTIES
PRIOR-RECORD OVERLAP (optional): note if a finding matches a known DEC04/later record; still report if it still reproduces.
```

## Rules

- Only demonstrable defects. No style nits.
- Do not spawn more agents.
- Do not write into `agent-notes/` or `my-notes/`.
- Working tree is dirty; review disk contents.
- If a prior September 2026 finding is in your files, re-verify it; do not assume it still exists.
