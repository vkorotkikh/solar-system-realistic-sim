# Pilot head movement

Read index.md for contract, owners, limits and reproduction. Log in input.md.
- 01 owns src/frontend/features/flight/pilotLook.ts. Add optional continuous pointer lock and API in index. Single user activation only, support promise and void forms. Preserve gestures and focus guards. No sticky lock after cancellation, error, blur, hidden tab, deactivation, abort or delayed grant. Leave other lock owners alone. Use wrapped yaw and clamped pitch, keep existing drag scale, comfortable continuous sensitivity. Keep code small and run existing pilotLook tests. Do not edit tests.
- 02 owns src/frontend/features/flight/pilotLookLock.test.ts only. Add focused realistic event-driven unit tests for new contract. Cover centered, kept, relative heading, denial, teardown and competing element. Coordinate with 01. Test file may wait until implementation arrives.
- 03 independently inspect lifecycle and input conflicts including Shift+drag and body/window key binding. No code edits. Flag concrete issues directly to root and 01.
