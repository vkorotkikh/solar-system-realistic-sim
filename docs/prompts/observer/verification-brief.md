# Independent proof of looking around

Read index.md for API, constraints and reproduction. Log in verification.md.
- 07 owns src/frontend/features/flight/pilotObserver.test.ts only. Build an independent regression test around real look pose and/or flight camera for moving ship, rolled hull, full aft and above, centering, fixed eye point and independence of guidance state. Avoid duplicating existing assertions. No production changes. Run focused tests.
- 08 inspect existing browser harness to recommend stable end-to-end tests of real lock, keystrokes and rejected requests. Read-only.
- 09 inspect available branch and launch paths for why a user might not have free look, verify fleet coverage. Read only, no git writes.
- 10 audit free-look trip through Orbit map, switching tabs, leaving flight and returning. Identify whether view is kept, if it should be, and how best to support requested look hold. Read only.
