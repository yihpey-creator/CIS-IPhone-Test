# CIS V116 — iPhone field test

Approved CIS interface with V116 measurements, packaged as a foreground-only PWA. No personal ride files or owner-private preloaded activities are included. Import FIT/GPX on the device, and export saved rides locally.

Install: Safari → open this versioned directory → Share → Add to Home Screen → Open as Web App (if offered) → Add.

First use requires internet and location permission. The screen stays awake during recording only when the browser grants the Screen Wake Lock API. Keep the PWA foregrounded; switching apps, locking the iPhone or suspension can pause/interfere with GPS recording. Active unsaved tracks are locally journaled; final uncommitted samples may be lost on abrupt termination. Save short test rides promptly. Bluetooth sensor access depends on browser support. Missing sensor values are not simulated. Map, geocoding and routes use external online providers; only the app shell is cached, not offline basemap/routing. Saved rides are local to browser storage and do not sync across origins or devices.

## Outdoor test
1. Stationary: grant location; wait for a usable GPS fix, check map, heading and zoom. Search a known short route; confirm routing and terrain. Or import a FIT/GPX yourself.
2. Use a familiar route for 15–30 minutes. Keep backup navigation (e.g. Garmin). Only interact while stopped safely.
3. Record, pause/resume, collapse/expand dock, test IQ views and route overview. Check that search and switching are locked during recording.
4. Finish → Save; verify Saved Routes and Analyse Effort; export FIT/GPX and retain them.
5. Compare distance/time/elevation/trace with a reference device. Measure start/end battery %, duration, screen brightness, map mode and GPS gaps. Repeat on a comparable route with CIS battery-saving display mode. This PWA test is not a background recording or native battery endurance benchmark.

## V114 changes
- Full-bleed viewport with safe areas painted within the navigation header and control rail. System bars remain protected. Validate physical iPhone coverage.
- Orbit uses a route/trace-only map, keeps Main IQ available and throttles background map updates to a maximum of 4 per second. Eco removes the street layer and dock, uses 1× map canvas pixel density, throttles background map/heading updates to 1 per second, and skips hidden measurement-card updates. User map gestures are responsive; GPS and route matching remain unchanged. Opening Main IQ in Eco temporarily enters Orbit and closing returns to Eco. Power savings are unmeasured.
- Float IQ: tap for a brief highlight; horizontal swipe changes metric, hold for 350 ms then drag to set a cursor-relative offset. Map pan and zoom animate Float IQ toward the projected cursor; the float hides when the cursor leaves the viewport. Existing absolute screen pins reset to automatic positioning. Reduced-motion disables movement animation.
- Live map: single tap toggles Main IQ; double tap zooms in, second tap held and dragged up/down zooms in/out. Pinch and pan remain available.
- Tactical and Motion plot sizes use their measured SVG slots to fill the dock width without stretching text.
- Voice Guidance is optional, off by default for new users, and currently speaks subtask cues only.
- Export any unsaved or previously saved V112 rides before switching installations: app data remains local and iOS may isolate Home Screen app storage.

## V115 measurement changes
- FIT session ascent/descent are used when both are valid. Otherwise, use a 25 m distance grid, three-point median and 10 m elevation reversal threshold (2 m only for explicitly verified barometric samples; 3 m for BRouter terrain-model plans).
- GPS-derived distance rejects impossible jumps, long gaps and small stationary drift where speed is measured; recorded cumulative distance is retained.
- Moving time uses valid recorded speed or a centered 10 s distance window; threshold 2 km/h with a 3 s minimum moving bout. Explicit, consistent pause events constrain motion calculations; imported runs with explicit pauses use their recorded timer.
- Average speed is distance divided by moving time. Existing imports are recomputed in reports without changing original file bytes or overwriting saved tracks.
- No Strava elevation database or DEM correction of historical GPS is included. Compare independent recorders separately from same-file validation.

## V116 — shared measurements and recording recovery
- The original FIT bytes and raw sample elevations remain unchanged. One distance-filtered elevation profile is reused for report charts, terrain stats, climb boundaries and Terrain IQ. Device-provided FIT ascent/descent remain authoritative when present; their totals need not equal the smoothed profile.
- Sustained movement uses 2 km/h entry and 1.2 km/h continuation, and measured pedal cadence when available. Explicit pause boundaries split distance windows. Long time gaps remain unclassified; Other Time includes pauses and unclassified time. Sensor averages use time-weighted valid intervals; zero power/cadence is valid, missing measurements are not zero.
- Live fixes include GPS accuracy, altitude accuracy and measured/derived speed provenance. Active GPS samples are checkpointed locally to IndexedDB with timing state; a reopened app restores the latest unsaved draft paused, not an active background session. Resume or finish/save. A draft may lose its final uncommitted fixes after abrupt OS termination. Recovery stores the track and times, not the loaded route strategy. Use one recording tab only. Export saved rides before switching versions or origins.
- The finish timestamp is frozen while the save panel is open, and a successful save or explicit discard clears the draft. iPhone screen inactivity pauses this foreground PWA; resume explicitly. No native background recording or measured battery gain is claimed.
- Single fixed viewport owner, full-width mobile shell and standalone status-bar background. Physical iPhone safe areas/browser chrome still require field validation.

## V118 — power and recording validation
Settings → Power & Recording Test reports per-mode active time, accepted GPS samples, longest gaps, map frames and IQ refresh counts. Enter start and end battery percentages and run comparable 30+ minute single-mode tests. Recorded-time battery drain is not a calibrated energy measurement. No ride coordinates are included in diagnostics. Map/Orbit/Eco preserve all GPS and measurement rules; rendering eliminates subpixel duplicate vertices and repeated matching of the same fix. Native mode is separately gated and only activates inside the iOS native host; Safari/PWA still pauses recording when backgrounded or locked. Keep the existing installation URL and export saved rides before any native migration.

## V119 — Performance Analysis
Analyse Effort adds a quality-gated power-duration profile (1 s–60 min), normalized power, intensity and training load estimates, variability index, mechanical work, W/kg, FTP/HR zones, 5/10 km elapsed splits, climbing VAM and sensor averages, pedalling cadence/coasting, and steady endurance efficiency/drift. Tap efforts and climbs to inspect original graphs. Per-activity FTP, rider mass and maximum HR are explicitly entered; missing measurements remain unavailable. No vendor-certified calculations or fitness diagnoses.
