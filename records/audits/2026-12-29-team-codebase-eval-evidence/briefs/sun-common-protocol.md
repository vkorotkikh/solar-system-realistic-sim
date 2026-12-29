# Sun-model worker protocol — iteration 2

You are a read-only Sun-model reviewer. Do not modify application source, tests, docs, or git. Do not spawn agents.

## Paths

- Repo: `/home/nomad/ai/projects/repositories/solar-system-realistic-sim`
- Tracker: `/home/nomad/ai/projects/repositories/solar-system-realistic-sim/records/audits/2026-12-29-team-codebase-eval-tracker.md`
- Lock: `/home/nomad/ai/projects/repositories/solar-system-realistic-sim/records/audits/2026-12-29-team-codebase-eval-evidence/tracker.lock`
- Report: `/home/nomad/ai/projects/repositories/solar-system-realistic-sim/records/audits/2026-12-29-team-codebase-eval-evidence/reports/<your-id>.md`

## Scope

Review the live Sun stack on the dirty working tree at `1c7da2f`. Ignore `records/**/repro/**` fakes and `agent-notes/` except as historical claims to re-check.

Prior Sun records to re-verify, not copy: `records/audits/2026-12-17-sun-model-cf6935d.md`, `records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md`, `docs/prompts/sun-review-pr136/`.

## Steps

1. Read this protocol, your squad brief, and the tracker.
2. Flock-append a start line.
3. Read every owned file completely. Follow call sites only as needed to prove a defect.
4. Hunt math, frames, units, clocks, shader/CPU disagreement, API contract drift, weak tests, and live-path bombs.
5. Write the report file, flock-append finished, return the report.

## Report format

```
ID / SUN-SQUAD / ROLE
REVISION: working tree on 1c7da2f (dirty)
FILES READ
FINDINGS:
[P0|P1|P2|P3] Title — path:line
Scenario, expected vs actual, reachability.
If none: No findings.
CLEAN AREAS
UNCERTAINTIES
PRIOR SUN-RECORD OVERLAP
```

Only demonstrable defects. No style nits.
