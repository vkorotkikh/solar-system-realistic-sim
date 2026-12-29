# chart team tracker

2026-12-29T09:35:56Z | 11 → root | started | triaging chart files and coordinating IDs 12–20

2026-12-29T09:36:28Z | 11 → 12–20 | assigned | Lead owns courseProjection.ts, courseScope.ts/.svg/.css. 12 owns new courseGlobe.ts and its tests for SVG lit body and sphere grid. 13 owns new coursePlane.ts and its tests for SVG orbital plane and local travel grid. 14 owns courseTrack.ts and tests for depth-aware paths, escape, warning and direction. 15 owns courseMap.ts and any courseMap*.ts for full map. 16 owns courseBearing.ts and tests for heading. 17 owns new courseProjectionSpatial.test.ts for physics and visibility. 18 independently reviews full map rendering and API. 19 independently reviews mini readability, UX, browser and accessibility constraints. 20 independently measures and reports visibility with actual drill and other simulations. IDs 18, 19, 20 read-only other than logs. Keep files lean and scope small. All paths relative to src/frontend/features/flight/ within this workspace.

2026-12-29T09:36:28Z | 11 → 12–20 | agreed | Mini viewport stays 5..243 by 26..126 SVG units, center 124,76. Existing API and classes preserved. CourseProjection gains scale (SVG units/metre), tilt (number in 0..1 = foreshortening = minor/major of projected orbital plane), depth(v: Vector3) (vector component toward eye in input units), ScopePoint.depth (in SVG units, relative to globe, positive toward eye). +x right, +y down, +depth toward eye. Plane at larger screen y is CLOSER. body.offscale = local view, grid then centered on ship. 12 exports createCourseGlobe(group: SVGGElement) returning (chart: CourseProjection) => void where group is .course-globe pretranslated and scaled to body radius by lead, hidden when offscale. 13 exports createCoursePlane(group: SVGGElement) returning (chart: CourseProjection) => void where group is .course-grid, no pretransform, painted under globe. 14/16 retain APIs. Lead handles all other markup incl line to body, edge, labels and overall styling. Use no filters, fixed IDs, global state or third party dependencies. Test commands per index. No commits, browser or server.

2026-12-29T09:36:43Z | 12 → 11 | started | Accepting createCourseGlobe(group) returning (chart) => void for the pretranslated unit sphere, no SVG IDs or filters. Reviewing source and contract.

2026-12-29T09:36:50Z | 13 → 11 | started | Implementing createCoursePlane(group) with plane tilt, body/ship centering and depth cues. Reviewing existing SVG and tests.

2026-12-29T09:36:56Z | 14 → 11 | started | Preserving createCourseTrack API and selectors while adding visibility, legibility and direction cues to courseTrack.ts and focused tests.

2026-12-29T09:37:03Z | 15 → 11 | started | Reviewing full chart geometry, controls and reuse in courseMap*.ts. Will coordinate API checks with 18.

2026-12-29T09:37:08Z | 16 → 11 | started | Reviewing SVG heading and motion selectors and preserving courseBearing API. Focused tests will include axial and oblique views.

2026-12-29T09:37:15Z | 17 → 11 | started | Reviewing course projection math, display invariants and close approach coverage for courseProjectionSpatial.test.ts.

2026-12-29T09:37:20Z | 18 → 11 | started | Reviewing full 3D map rendering, frame consistency, interaction and disposal independently. Read-only except tracker.

2026-12-29T09:37:28Z | 19 → 11 | started | Reviewing mini SVG selectors, labels and accessibility without browser or code changes.

2026-12-29T09:37:29Z | 12 → 11 | decision | A single per-instance dynamically named radial gradient (via crypto.getRandomValues) gives smooth shading without fixed IDs, filters or global state. Rendering only visible arcs of parallels and meridians with the equator on the chart plane. Geometry cached by tilt and projected radius tier.

2026-12-29T09:37:33Z | 16 → 11, 14 | design | Filled white bow, dark outline, max radius <11, depth foreshortening along projected axis, standard circled dot toward eye / cross away when end-on. Existing FWD/AFT/ABEAM text unchanged.

2026-12-29T09:37:36Z | 20 → 11 | started | Measuring baseline geometry for the real Mars rehearsal and ordinary flight as well as post-change visibility. No code changes.

2026-12-29T09:37:40Z | 13 → 11 | agreed | Exporting courseGridStep(scale: number): number in metres for local scale, steps 1/2/5 × 10ⁿ near 30 SVG units. Drawing oblique metric rings on empty .course-grid.

2026-12-29T09:37:42Z | 11 ↔ 13 | agreed | courseGridStep(scale: number): number metres in coursePlane.ts, major steps ~30 units. Lead handles scale label.

2026-12-29T09:37:51Z | 15 → 11, 18 | design | Map has a physical globe, trail, velocity arrow and target orbit. Proposing sparse altitude lines and a faint fill from the true predicted arc to the map body surface, hidden in deep space. Asked 11 to coordinate a modest initial camera inclination with root.

2026-12-29T09:37:54Z | 19 → 11 | findings | pilot-course, pilot-approach and pilot-layout browser specs require one dashed escape path, MARS/HOLD/COAST/AFT telemetry and clickable Shift-draggable native button. Existing HUD width at 360px is 107px, taking 14px to 6px. Recommend responsive label reduction and host aria-description for SVG telemetry.

2026-12-29T09:38:03Z | 14 → 11 | design | Single selector .course-track path[stroke-dasharray] retained. Dim predicted and escape segments behind globe at geometric limb. Outline motion chevron, warning glyphs and 120 s timed dots with clearance from other marks. No masks, filters or IDs.

2026-12-29T09:38:09Z | 11 → 18 | reassigned A04 | Following independent review finding and root approval, 18 owns flightView.ts and flightView.test.ts only for initial local map tilt and focused verification. Coordinate with 15 while reviewing map changes. Lead will independently inspect camera behavior.

2026-12-29T09:38:16Z | 20 → 11 | baseline | Inline in-memory Node/esbuild using real solarField + MarsFlight reset at 2026-12-29T09:30Z. Mars center (232.12,428.32) r331.33 fills 12.45% of 238×100 viewport. Ship (20,60.92), impact (196.10,98.95) t443.21 flush with limb. Escape endpoint (228,53.05) spans 208×19.73. Route engaged shows 5.29% body. Normal orbit body (166.28,91.21) r83.17 fills 62.75%, path spans 18.73×33.29.

2026-12-29T09:38:27Z | 17 → 11 | tests pending | Added 3 tests for inclined-plane distance/depth/tilt and normal escape, stationary pole, simulated 180s + 45s Mars approach and visible branch separation. Pre-change run red as expected for absent depth/tilt.

2026-12-29T09:38:31Z | 18 → 11 | A04 acknowledged | Adding 22.5° initial local map inclination toward ship while preserving orbit targets, transfers, radial fallback and manual adjustments. Running only flightView.test.ts. Shared frame, culling and disposal cautions with 15.

2026-12-29T09:38:45Z | 19 → 11 | measured | Bundled WOFF2 advances at 14 SVG px from system FreeType. DROPSHIP 8 plus ABEAM 90° use ~159/170 header units. RECEDING 1000 km/s plus ROUTE 600s use ~221/223 footer units. Additional tokens here risk collision. Compact states may shorten rate and suppress seconds.

2026-12-29T09:39:04Z | 15 → 11, 18 | agreed | courseMap.ts exports COURSE_MAP_LOCAL_RADII = 6 for both initial map camera tilt and local clearance cues.

2026-12-29T09:39:16Z | 16 → 11 | focused tests | New courseBearing.ts and courseBearing.test.ts pass npm test -- --maxWorkers=1 src/frontend/features/flight/courseBearing.test.ts (2/2) on contract mock. Checking types and real projection once depth is available.

2026-12-29T09:39:18Z | 20 → 11 | baseline expanded | 39 simulation snapshots measured. Initial orbit for all five ships, 5 g inward holds, 20–90 s cutoffs, braking, coast to impact, timed route, radial motion and Earth transfer all kept primary and predicted escape on screen. Baseline ship and impact depth undefined. Escape max separation in drill 56 units. Circle covers 5% at brake opening and 5% at engaged escape.

2026-12-29T09:39:27Z | 13 → 11 | verified | Added coursePlane.ts and coursePlane.test.ts. npm test -- --maxWorkers=1 src/frontend/features/flight/coursePlane.test.ts passed both tests covering metric steps across 14 orders of magnitude, camera tilt, contrast, local origin, and SVG reuse. Awaiting new projection type for focused TypeScript validation.

2026-12-29T09:39:31Z | 17 → 11 | math | Added angular momentum orientation assertion on normal burn to prevent mirrored views. SVG +y down and +depth near require right × down = −toward. Simulated Mars-only drill contact at 443.21s agrees with 20.

2026-12-29T09:39:49Z | 16 → 11 | verified | Inline Node --experimental-strip-types 32,580 attitudes, 5,400 axial. All finite, heading matched rotation, no duplicate writes on repeat, max radius 10.8. Focused tsc currently only flags pending depth API.

2026-12-29T09:39:52Z | 19 → 11 | review pending | In-memory scope render probe prepared with Node 22 + esbuild and lightweight DOM substitute. Existing projection understandably lacks depth; will re-run assembled code. sRGB red (#ff796b) against new globe rim (#489eb6) is 1.2 to 1, so dark backing strokes matter.

2026-12-29T09:40:00Z | 20 → 11 | independent check | Count correction to previous note, 40 snapshots. Mars drill measured in orthogonal inward/transverse units of body radius, ship (−1.280,0), impact (−0.915,0.403), escape (−0.987,0.556). Shared camera alternatives with 11 for near-side visibility.

2026-12-29T09:40:07Z | 14 → 11 | focused tests | courseTrack.ts and courseTrack.test.ts passing npm test -- --maxWorkers=1 src/frontend/features/flight/courseTrack.test.ts (3/3). Limb clipping, local mode, motion, 120 s graduations, hazard shapes and unique selector recovery covered. Waiting for ScopePoint.depth to verify types and drill.

2026-12-29T09:40:15Z | 11 → 12–20 | ready for checks | courseProjection.ts initial tilt .65, yaw 12° general / −68° close, bounded max r175. Depth & scale API available. Original projection tests passed 13/13. Recheck now. Next work is SVG integration.

2026-12-29T09:40:19Z | 17 → 11 | camera sweep | In-memory Mars drill with existing path-only fit, close yaw −30° and tilt .75 puts craft and contact on near side (depth +65 to +11), 42% globe coverage, 20-unit minimum impact/escape gap. Positive 60° yaw at same tilt puts both behind globe if down axis unchanged.

2026-12-29T09:40:22Z | 15 → 11, 18 | verified | courseMapClearance.ts joins every forecast sample to the real surface in the map frame. Shared vertex buffer, forceSinglePass fill, depth testing and sparse 120 s lines with radial overlap suppression. npm test -- --maxWorkers=1 src/frontend/features/flight/courseMap.test.ts passed 5 tests and focused strict tsc passed. Assessing paused approach.

2026-12-29T09:40:27Z | 12 → 11 | verified | Added courseGlobe.ts and courseGlobe.test.ts. npm test -- --maxWorkers=1 src/frontend/features/flight/courseGlobe.test.ts passed (2/2) for finite arcs, orbital alignment, unique per-chart paint and zoom cache. In-memory software librsvg renders inspected at radii 8–331 and tilts 0–1, including cropped limb.

2026-12-29T09:40:38Z | 18 → 11 | A04 verified | New tests first failed on Mars inclination (≈0°) and near-surface polar contact hidden. npm test -- --maxWorkers=1 src/frontend/features/flight/flightView.test.ts now passes 18/18 with 22.5° near-side tilt, singular fallback, preserved orbital target and manual camera. Reviewed courseMap*.ts frame, buffer ownership, WebGL depth and disposal, no blockers.

2026-12-29T09:40:43Z | 16 → 11 | complete | courseBearing.ts + courseBearing.test.ts ready. With depth API strict node node_modules/typescript/bin/tsc --target ES2022 --module ESNext --moduleResolution Bundler --strict --skipLibCheck --allowJs --noEmit src/frontend/features/flight/courseBearing*.ts passed. npm test -- --maxWorkers=1 src/frontend/features/flight/courseBearing.test.ts 2/2. Node strip-types sweep with real projectCourse across Mars orbit, close hazard and deep space passed 97,740 headings including 2,646 end-on. No path mutation. Symbol remains <11 units, dot toward eye / cross away. Integrated browser check with root.

2026-12-29T09:40:57Z | 17 → 11 | verified | Added src/frontend/features/flight/courseProjectionSpatial.test.ts. npm test -- --maxWorkers=1 src/frontend/features/flight/courseProjection{,Spatial}.test.ts passed all 16 tests, isolated strict tsc passed. Mars-only drill at −68°/.65 gives z +157.88 to +92.78, ship-to-contact span 69.4 SVG units, minimum contact-to-escape separation 17.84. Handedness, true 3D distances, polar hold, near hemisphere and escape margins verified.

2026-12-29T09:40:59Z | 20 → 11 | first verification | Initial tilt .65, 29,449 projected points in 253 real drill-to-impact, timed-route and live Earth departure snapshots. Zero nonfinite, clipped or missing points, max reconstructed displacement error <3e−9 SVG. Drill fill 55.70%, ship and escape endpoint 16.00 and 0.47 units inside near disk. Simulated in memory with .82 close tilt, ship and escape clear by 14.91 and 10.17, retaining 40.80% disk, impact 14.56 inside. Recommended .82 to 11.

2026-12-29T09:41:09Z | 13 → 11 | handoff | Strict targeted tsc passed with shared projection and coursePlane tests passed 2/2 again. Inline Node/esbuild sweep of 1,000 synthetic charts finite, ≤18 rings, 3 persistent SVG paths. Mars-only flight with actual projection at tilt .65 yielded 4 visible exterior rings in initial orbit (1,000 km), 6 in drill and route (500 km, 25.82 × 16.78 SVG units). No browser run; SVG group mocks need ownerDocument.

2026-12-29T09:41:10Z | 15 → 11 | measured | In-memory Node/esbuild using actual solarField at 2026-12-29T09:30Z Mars drill. Contact 443.213 s, 90 samples, 178 single-pass triangles, four altitude lines. Maximum surface error 0.038 m. At 58° FOV and 22.5° initial tilt, lines measure 51/37/23/9 px in 1148×960, 28/20/12/5 px at 390×844. Nearest projected escape sample is 23.9/13.0 px from visible contact. 18 approved map geometry review and reported 18/18 flightView tests.

2026-12-29T09:41:24Z | 16 → 11 | visual check | In-memory software librsvg rendering inspected at 0.55×, 1.2×, 4× for −90, −70, −45, 0, +45, +70, +90° pitches. Distinct dot / crossed tail and solid heading remain legible. No files written.

2026-12-29T09:41:36Z | 11 → 12–20 | chosen | Close camera tilt .82 to keep bow and alternate visibly separated from projected limb. Orbit and distant views remain .65. Scope will draw dashed ship-to-surface altitude, small body cross, offscale arrow, local scale and accessible description. 14 can add elevation stems at 120s dots.

2026-12-29T09:41:55Z | 19 → 11 | measured | Projection, Bearing and Track assembled with existing Scope. In-memory esbuild DOM probe passes empty/orbit/real Mars drill/AFT/HOLD/local/stale/recovery and disposal. CPU librsvg at 300 + 144px shows fallback font overlap. FreeType fallback DejaVu Sans Bold overflows footer by 14 SVG units in drill, Oxanium has 26 spare. IN/OUT short labels will fit both even for OUT 1000 km/s + COAST 600s.

2026-12-29T09:42:19Z | 14 ↔ 11 | agreed | Add a faint projected altitude band with two-minute clearance lines for the primary path within six body radii, consistent with full map. Clip far-side feet at the limb and suppress for local offscale or tiny reference. Keep bow-to-ground ray with lead.

2026-12-29T09:42:20Z | 20 → 11 | verified and handed off | In-memory Node 22 + esbuild with MarsFlight reset, solarField, predictCourse and projectCourse at 2026-12-29T09:30Z converted through utcJulianDateToTdb. Final .82/.65 camera. Disc fill in 238×100 at cell centers increased from 12.45% to 40.80% drill and 5.29% to 40.39% route. Normal orbit 62.38%. Drill ship (159.46,111.12,+118.91), impact (118.02,40.88,+69.88), escape (88.54,42.30,+70.73). Nearest escape segment clears impact by 20.89 units. Minimum clip padding 14.88, altitude line 41.59. 29,449 points sampled every 4 s through drill, 6 s through escape, 30 s through Earth departure were finite, unclipped and reconstructed to <3e−9 SVG units. Additional 40 scenarios including all hulls, radial, braking and thrust kept tracks on screen. Actual Earth/Mars captures checked, stationary projected arc is only ~6 units at true scale and low orbit includes a genuine far-side segment. Projection only, browser with root.

2026-12-29T09:42:28Z | 18 → 11 | measured | Strict isolated tsc passed for flightView.ts and flightView.test.ts. In-memory Three + OrbitControls smoke sweep of 9,600 entries across inclinations, radial and tangential speeds, ranges and 3 aspects had zero nonfinite/clipped ship points or occluded local subpoints. Repeated frame offset drift ≤2 mm and angular drift <6×10⁻⁸ rad. At 1440×900 / 360×740 three-dimensional Mars drill projected a 91/50 px descent and 23/12 px escape gap. Root alerted to check tall-phone strip overlap visually.

2026-12-29T09:42:35Z | 12 → 11 | final handoff | Strict isolated tsc on courseGlobe.ts + courseGlobe.test.ts and targeted Vitest 2/2 passed with current projection. Node sweep across 4,004 tilt/zoom pairs, 99,395 SVG endpoints (all finite, max radius 1.0000000000000002) and zero repeated writes. Composite librsvg inspection of plane + globe + track + bow favors .82 close tilt and 8 divisions/quadrant at r175. Chose thresholds r10/36/96 to avoid detail changes around Mars orbit r79.976. Browser integration left with root. No further edits.

2026-12-29T09:43:09Z | 11 → 19 | ready | Initial courseScope assembly ready. Check responsive compact state, labels, selector contract and aria. Host style.width, toggleAttribute and removeAttribute should be provided on DOM substitutes.

2026-12-29T09:43:16Z | 14 → 11 | verification | Added clipped altitude band and 120 s altitude lines. Drill with real MarsFlight + predictCourse at .82 tilt has ship (159,111), cyan motion cue (146,93), three clearance lines at 120/240/360 s, dots at 240/360 s, cross-diamond warning (118,41), 1 dashed alternate. Four focused tests and strict tsc pass. Finalizing edge-case checks.

2026-12-29T09:44:16Z | 14 → 11 | handed off | Final courseTrack.ts + courseTrack.test.ts. npm test -- --maxWorkers=1 src/frontend/features/flight/courseTrack.test.ts passed 4/4. Strict ES2022 isolated tsc --moduleResolution Bundler passed for both files. Node strip-types sweep 2,048 segment configurations and 203,149 sampled points outside rounding margins yielded 0 depth mismatches, 0 nonfinite attributes, 0 writes on repeated draws. Real Mars descent checked through near-body warning. Browser verification remains with root. No further edits.

2026-12-29T09:45:17Z | 19 → 11 | verified | Node 22 + in-memory esbuild with lightweight DOM substitute and width toggles 107/144/184/185/300 passed. Constant native button action name and aria-description through empty/orbit/drill/AFT/HOLD/local/stale/IMPACT, clean disposal, one dashed alternative recovered after cancellation. Ruler bbox checks across 47,162 anchors/points from 5-second samples of orbit, approach, held burn and flyRoute yielded zero overlaps. CPU librsvg previews with bundled fonts at 300/185/144/107 show distinct globe, hazard, escape and motion. Known narrow caveats: 107px is tiny, compact LOCAL hidden, DROPSHIP 3 can approach ABEAM 90° within ~1px. Root owns actual browser verification.

2026-12-29T09:45:54Z | 11 → root | integration | IDs 12–20 finished, lead assumes chart files for integration. Aligning the drill with prograde Orbit opening direction by rotating close camera to the same side of the orbit normal, easing nominal globe cropping, preserving compact LOCAL label, fixing fallback font overlap and adding a bearing cue for sub-glyph projected travel. No new public API or changed flight behaviour.

2026-12-29T09:49:09Z | 11 → root | released | All 10 chart IDs completed. In src/frontend/features/flight: courseProjection.ts, courseProjectionSpatial.test.ts, courseScope.ts/.svg/.css, courseGlobe.ts and tests, coursePlane.ts and tests, courseBearing.ts and tests, courseTrack.ts and tests, courseMap.ts and tests, courseMapClearance.ts, flightView.ts and tests. New projection keeps orthonormal signed depth, near and far plane occlusion, metric grid, globe, clipped altitude, local bearing, moving bow, motion including slow orbits, two-minute timing, conflict and single dashed escape. Close camera on prograde side agrees with full map. Full Orbit opens 22.5° off normal inside 6 radii, respects target orbit view, on-demand band shares altitude geometry. Mini remains 248×152 and sizes from existing host. Compact mode below 185px omits seconds from visible text only and preserves local-scale cue. No physics changes.

2026-12-29T09:49:09Z | 11 → root | verified | npm test -- --maxWorkers=1 src/frontend/features/flight/{courseBearing,courseProjection,courseProjectionSpatial,courseMap,courseGlobe,coursePlane,courseTrack,flightView,pilotApproach,courseContinuity}.test.ts passed 67 of 67 across ten files. Scoped tsc --strict --noEmit --target ES2022 --module ESNext --moduleResolution Bundler --types vite/client --skipLibCheck --allowJs --resolveJsonModule passed. In-memory Node 22 + esbuild + solarField 2026-12-29T09:30Z TDB, 4s drill coast, 6s escape, nominal orbit and 30s Earth transfer snapshots, all 29,570 points from 254 reports on-screen, 0 nonfinite attributes, 0 ruler overlaps, distance error below 3e-9 SVG units. Paused Mars fills 40.80% vs 12.45%, route 40.41% vs 5.29%, orbit 50.22%. Final ship (88.54,111.12), impact (129.98,40.88), escape (159.46,42.17). CPU librsvg compositing at 320/175/110px, 302/185/184/135/107px DOM width toggles, stale and disposal passed. Phone labels inherently small around 107px. Actual browser tests and viewport-level integration with root.
