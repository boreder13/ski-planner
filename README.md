# Ski Planner

A trail map, route planner and ride tracker for snowboarding and skiing, built as an iPhone app.

## How it started

This project began with one simple wish: a guided path from Breuil-Cervinia over the border to Zermatt and back in a single day, without getting lost or missing the last lift home.

That first version was a single interactive map with the route highlighted. It quickly grew. Taking a wrong turn meant I needed the whole trail network, not just one line, so the app now covers all of the Matterhorn Ski Paradise (Breuil-Cervinia, Valtournenche and Zermatt) in much more detail: every piste and lift, a real terrain map, live route guidance, run stats and safety alerts.

Because the maps and routing are built from open data for any chosen area, the app has since expanded to other resorts, starting with **Mont Tremblant** in Québec, each with the same level of detail.

## What it does

**Resorts**
- Matterhorn Ski Paradise (Breuil-Cervinia, Valtournenche, Zermatt) and Mont Tremblant (Québec)
- Each resort has its own trails, terrain map, trips, lift closing times and tips; switch from the Home screen
- North American resorts use green / blue / black trail colours, the Alps use blue / red / black

**Map**
- Every piste, lift and ski route from OpenStreetMap, coloured by difficulty
- Terrain base map with shaded relief, contour lines, glaciers, forest, rock, lakes, villages and place names, all stored in the app so it works offline
- 3D terrain view, plus a globe view that tracks you when you're away from the mountain
- Live lift status in the iPhone app: the real last lift home from Zermatt to Cervinia (it updates your key times) and a warning if the Zermatt link closes
- Tap any lift or piste to mark it closed, with links to the official status pages

**Plan and ride**
- Route planner with stops (hotel, lunch hut, the village across the border), drag to reorder and "arrive by" times
- Routing over the real lift and piste network, using terrain elevation so pistes only run downhill
- Ride mode with turn-by-turn directions, off-route detection, a "you're running late" warning and one-tap route home
- Step-by-step written guide with total time and distance
- Lock Screen and Dynamic Island view of your next turn, distance, ETA and lift closing countdown (iPhone app)

**Track**
- GPS run tracking: runs, lift rides, vertical, distance, top and average speed
- Run details with track, speed and elevation charts
- Run history on the Home screen

**Stay safe**
- Lift closing alerts with an adjustable warning time (default 30 minutes)
- Wind forecast alerts for lifts that may close in high wind
- Share your location with friends: a one-time Apple Maps / Google Maps link, or a live map they can open in any browser
- Group view: start a group, invite friends, and see everyone on your map. Friends without the app can watch and share their own spot from the group page in any phone browser

**Connections**
- Apple Health: save ski days as workouts and see heart rate per run
- Whoop: day strain and heart rate, plus strain for each workout
- Strava: share the day as a GPX file to upload

## Using it

- **On the web:** open [boreder13.github.io/ski-planner](https://boreder13.github.io/ski-planner/) in Safari, tap Share, then **Add to Home Screen**.
- **As a native iPhone app:** adds GPS that keeps tracking with the screen locked, notifications, Apple Health and haptics. See [ios-app/README.md](ios-app/README.md) for setup with Xcode and a free Apple ID.

## What's in this repository

| Path | What it is |
|---|---|
| `index.html` | The full app in a single file (web version) |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | Offline support and home-screen install |
| `live.html` | Live location page friends open from a shared link |
| `callback.html` | Sign-in return page for Whoop and Strava |
| `privacy.html` | Privacy policy |
| `ios-app/` | Native iPhone wrapper (Capacitor), with its own setup guide |
| `ios-app/live-activity/` | Lock Screen / Dynamic Island widget files, added with `add-live-activity.sh` |
| `src/` | App source: page layout (`shell.html`), app code (`app.js`) and resort settings (`resorts.js`) |
| `tools/` | `build.py` bundles `src/` into `index.html` and the iPhone app; the other scripts build a resort's trail, elevation and terrain data from OpenStreetMap |

## Building

Edit files in `src/`, then run `python3 tools/build.py`. It writes `index.html` (web) and `ios-app/www/index.html` (iPhone app). Large generated files (map libraries and resort data) aren't stored separately in git: the build recreates them from the current `index.html` the first time.

To add a resort, run the `tools/` scripts for its area (trails, elevation, terrain map), put the output in `src/resorts/<name>/`, and add its settings to `src/resorts.js`.

## Privacy

Everything stays on your phone: routes, ride history, and connection keys. There is no server. Live location and group sharing go through the free ntfy.sh relay on a random private channel and expire after 12 hours. See [privacy.html](https://boreder13.github.io/ski-planner/privacy.html).

## Credits

- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, available under the Open Database License (ODbL)
- Elevation data from Mapzen / AWS Terrain Tiles
- Wind forecasts from [Open-Meteo](https://open-meteo.com/)
- Built with [Leaflet](https://leafletjs.com/), [three.js](https://threejs.org/), [d3](https://d3js.org/) and [Capacitor](https://capacitorjs.com/)
