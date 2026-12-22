# CIS V114 — iPhone field test

Approved V114 interface, packaged as a foreground-only PWA. No personal ride files or owner-private preloaded activities are included. Import FIT/GPX on the device, and export saved rides locally.

Install: Safari → open this versioned directory → Share → Add to Home Screen → Open as Web App (if offered) → Add.

First use requires internet and location permission. The screen stays awake during recording only when the browser grants the Screen Wake Lock API. Keep the PWA foregrounded; switching apps, locking the iPhone or suspension can pause/interfere with GPS recording. Active unsaved tracks are held in memory and can be lost by reload or system termination. Save short test rides promptly. Bluetooth sensor access depends on browser support. Missing sensor values are not simulated. Map, geocoding and routes use external online providers; only the app shell is cached, not offline basemap/routing. Saved rides are local to browser storage and do not sync across origins or devices.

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
