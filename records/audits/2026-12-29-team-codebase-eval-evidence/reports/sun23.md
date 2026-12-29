SUN23 / SUN-S6 / solar_time.py UTC/TDB/leap seconds
REVISION: working tree on 1c7da2f (dirty)
FILES READ
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-common-protocol.md
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-s6-backend-physics.md
- records/audits/2026-12-29-team-codebase-eval-tracker.md
- backend/sim/solar_time.py (complete)
- backend/tests/test_solar_time_contract.py (complete)
- backend/tests/test_solar_time_precision_evidence.py (complete)
- backend/tests/test_solar_time_offline_leap_seconds.py (complete)
- backend/tests/test_solar_time_ingress.py (complete)
- backend/tests/test_carrington_semantics.py (complete)
- Call sites followed only as needed: backend/server.py (`_resolve_aia_time_query`, `/solar/realtime/aia-tile`, `/solar/physics` JD bounds), backend/sim/solar_realtime_data.py (`jd_tdb_to_utc_datetime`, Helioviewer `replace(microsecond=0)`), backend/sim/gong_magnetogram.py (`acquire`, `_discover` day folder), scripts/observed_pfss_probe.py (`current_jd_tdb` → `acquire`), src/frontend/features/solar/solarObservationTexture.ts (AIA tile URL), src/frontend/features/solar/solarPhysicsClient.ts (`jd_tdb` query), src/constants.ts (frontend leap table / TDB), backend/sim/solar_physics.py (`current_jd_tdb` delegate), backend/tests/test_gong_archive.py (midnight acquire fixture), backend/tests/conftest.py
- Prior records consulted, not copied: records/audits/2026-12-17-sun-model-cf6935d.md, records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md, docs/prompts/sun-review-pr136/, records/issue-register.md N0401, records/audits/2026-12-29-team-codebase-eval-evidence/reports/a04.md (frontend TDB only)

Owned tests run: `backend/tests/test_solar_time_contract.py`, `test_solar_time_precision_evidence.py`, `test_solar_time_offline_leap_seconds.py`, `test_solar_time_ingress.py`, `test_carrington_semantics.py` — 149 passed. Independent probes used `~/.venvs/solar-sim/bin/python` (CPython 3.12.13, astropy 8.0.1, astropy-iers-data 0.2026.9.21.0.56.25).

FINDINGS:

[P1] Scalar JDTDB of an ordinary UTC whole second queries AIA one second early — backend/sim/solar_time.py:123
Scenario: `GET /solar/realtime/aia-tile?jd_tdb=<float(Time("2020-01-01T12:00:00", scale="utc").tdb.jd)>`. Expected Helioviewer `date=2020-01-01T12:00:00Z`. Actual conversion `Time(scalar, format="jd", scale="tdb")` yields `2020-01-01T11:59:59.999980+00:00`; `_fetch_helioviewer_closest` then `replace(microsecond=0)` (`backend/sim/solar_realtime_data.py:2769-2770`) and the live TestClient request recorded `date=2020-01-01T11:59:59Z` with `X-Solar-AIA-Image-Date: 2020-01-01T11:59:59Z` and HTTP 200. The same scalar built as `TwoPartJD(jd1, jd2)` queried `2020-01-01T12:00:00Z`. Ordinary midnight `2020-01-01T00:00:00Z` as scalar queried `2019-12-31T23:59:59Z`; two-part queried `2020-01-01T00:00:00Z`. Today `2026-12-29T00:00:00Z` as scalar queried `2026-12-28T23:59:59Z`. Over 2026-12-28..29, 1404 of 2880 exact UTC minutes decoded into the previous second after that truncation. The documented scalar AIA path is supposed to keep ordinary UTC identity; only leap-boundary bins are specified to 400.
Reachability: live `/solar/realtime/aia-tile` accepts scalar `jd_tdb` / deprecated `jd` (`backend/server.py:3550-3581`, `:2268-2270`, `solar_realtime_data.py:2845-2848`). Probe used the same TestClient ingress as `test_solar_time_ingress.py`. First-party browser tiles omit `jd_tdb` (`solarObservationTexture.ts:212-226`) and `/solar/realtime` uses `datetime.now`, so the default UI clock is a separate path. Direct API callers that pass the documented scalar TDB of a UTC whole second hit this.

[P1] Scalar UTC midnight makes GONG archive discovery skip the requested day — backend/sim/solar_time.py:280
Scenario: `current_jd_tdb(2026-12-29T00:00:00Z)` returns scalar `2461403.5008007386`. `GongArchiveProvider.acquire` converts that float through `jd_tdb_to_utc_datetime` (`backend/sim/gong_magnetogram.py:1627`) to `2026-12-28T23:59:59.999981+00:00`. `_discover` then sets `day = request_utc.date()` (`gong_magnetogram.py:1688`) and walks backward only. Expected listing of `.../202612/mrzqs261229/` and selection of a `t0000` map at the requested midnight. Actual transport calls were only `.../202612/mrzqs261228/` and the previous-day `t2300` file; the 29 December folder was never requested. Control request `2026-12-29T00:14:00Z` listed the 29 December folder and selected `t0014`. Daily scan 2017-01-02 through 2026-12-29: 1788 of 3649 UTC midnights decoded onto the previous calendar date (max −20 µs). The 1 ms `_JD_ROUNDTRIP_TOLERANCE` does not open the next day folder.
Reachability: `scripts/observed_pfss_probe.py:185` passes `current_jd_tdb(requested)` into `acquire`. `--at 2026-12-29T00:00:00Z` is a documented UTC input. Fake-transport probe, no network. `test_gong_archive.py:318` uses `2026-09-26T00:00:00`, whose scalar happens to decode forward onto 26 September, so that fixture does not catch the rollback.

[P2] Leap-insertion ordinary midnight cannot round-trip the scalar helpers GONG uses — backend/sim/solar_time.py:150
Scenario: `current_jd_tdb(2017-01-01T00:00:00Z)` is ordinary UTC midnight, not second 60. Expected `acquire` to search 2017-01-01. Actual `jd_tdb_to_utc_datetime(float)` raises `AmbiguousScalarJD` before any archive I/O (`calls=[]`). The same failure occurred for all 27 positive leap-insertion midnights from 1972-07-01 through 2017-01-01. Two-part conversion of those midnights returned the ordinary midnight datetime. AIA HTTP scalar leap midnight correctly 400s `ambiguous_scalar_jd`; two-part AIA midnight still queried `2017-01-01T00:00:00Z`.
Reachability: observed-PFSS probe `--at` of a leap-insertion midnight, and any `GongArchiveProvider.acquire(float)` of that scalar. `acquire` accepts only `float` (`gong_magnetogram.py:1622`). Last leap midnight is historical, but `--at` still accepts those UTC tags.

[P3] Ordinary AIA/GONG time tests do not assert UTC identity after scalar decode — backend/tests/test_solar_time_ingress.py:177
Scenario: `test_ordinary_http_scalar_and_equal_legacy_alias_still_work` builds the scalar of `2020-01-01T12:00:00Z` and asserts HTTP 200 and query count. Expected the recorded Helioviewer `date` to be noon. Actual live probe of that same scalar queried `2020-01-01T11:59:59Z` while the test still passes. Precision evidence allows half-ULP + 0.5 µs (`test_solar_time_precision_evidence.py:90-93`) and never checks that a whole-second UTC identity survives provider truncation. GONG midnight coverage uses a date that does not roll back.
Reachability: these are the owned/adjacent gates for the P1 paths above.

CLEAN AREAS
- Two-part JDTDB keeps ordinary midnight, ordinary noon, and leap-insertion midnight distinct from genuine second 60. All 27 leap interiors and leap starts raise `UnsupportedUTCInstant` on the two-part path. Leap-boundary scalar bins raise `AmbiguousScalarJD`. Ingress two-part midnight tests still match this.
- ERFA/IERS table in this process: 27 positive leaps, last step 2017-01-01 TAI−UTC=37. Matches the frontend post-1972 table in `src/constants.ts`. 2026 TDB−UTC is ~69.18 s. `current_jd_tdb` of aware UTC 2024-01-01 is `2460310.5008007395`; naive datetime is rejected; +05:00 converts through UTC.
- `iers.conf.auto_download = False` is set at import (`solar_time.py:25`). Bundled table expires 2027-06-28. Offline leap-second tests passed, including the expired-table case.
- Carrington rotation 1 epoch is TT JD 2398167.4; mean synodic 27.2753 d vs sidereal 14.1844 deg/day; floor numbering; CRNOW authoritative longitude. `test_carrington_semantics.py` passed.
- Pre-1972 sample `1965-01-01T00:00:00Z` scalar-round-tripped within 10 µs. Non-finite JD and non-finite `TwoPartJD` components are rejected. Microsecond UTC inputs survive the two-part path.
- Frontend Fairhead TDB vs this module’s astropy TDB differed by 0.00–0.04 ms on sampled dates; that is below the AIA 1 s truncation defect and is not a solar_time leap-table mismatch.

UNCERTAINTIES
- Whether a 1 s Helioviewer `date` shift changes the closest AIA frame depends on archive cadence (often 12 s). The requested UTC identity, query tag, and image-date header are already wrong.
- Live browser AIA tiles omit `jd_tdb`. This review did not start the UI. Default `/solar/realtime` uses wall-clock `datetime.now`.
- After 2027-06-28 the bundled table keeps TAI−UTC=37. A future leap insertion would be missed until `astropy-iers-data` is updated. None is in the current table.
- Two-part ordinary instants from `2016-12-31T23:59:59.9999995Z` through `.9999999Z` raise `UnsupportedUTCInstant` because Astropy `to_datetime` rounds them into the leap second. That is fail-closed at datetime resolution; not filed as a remapping bug.
- `/solar/physics` still takes scalar `jd_tdb` only. Physics does not convert that epoch through `jd_tdb_to_utc_datetime`. Observed forcing on that route remains disabled.
- Full `python3 -m pytest backend/tests` was not run. Conclusions rest on owned tests plus the probes above.
- SUN28 owns `gong_magnetogram.py`; SUN29 owns `solar_realtime_data.py`. Folder walk and microsecond truncation are cited only as the live consumers of this scalar UTC decode.

PRIOR SUN-RECORD OVERLAP
- N0401 (scalar JDTDB of leap-insertion midnight rounds into the preceding leap second): re-verified. Leap midnight scalars now raise typed `ambiguous_scalar_jd` instead of a generic `ValueError`. Two-part AIA HTTP preserves ordinary midnight. The GONG/`current_jd_tdb` scalar round-trip of those same ordinary midnights still fails. Ordinary non-leap whole seconds still lose UTC identity after scalar decode; N0401 did not claim that second class.
- `test_solar_aia_epoch_coverage.py:106-108` still uses 1990 noon because midnight conversion was treated as a parent handoff. Leap midnight is now a typed rejection; ordinary midnight/noon scalar identity is the remaining live miss.
- 2026-12-17 sun-model record and 2026-12-19 upgrade review: no UTC/TDB/leap finding to re-open. PR136 prompts did not cover `solar_time.py`.
- A04 frontend `formatJulianAsDate` previous-day truncation is a separate HUD formatter defect, not this backend converter.
- PFSS-037..040 Carrington scale/floor/synodic labels remain fixed on this tree; owned Carrington tests passed.
