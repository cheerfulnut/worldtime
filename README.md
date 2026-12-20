# WorldTime

A world clock for Windows. See the time everywhere at a glance, then drag across the day to see what time it will be for everyone.

![WorldTime expanded view](docs/expanded.png)

It folds down to a slim strip you can park anywhere, on any monitor:

![WorldTime strip](docs/strip.png)
![WorldTime strip, dark](docs/strip-dark.png)

## Install

1. Download **[WorldTime-Setup.exe](https://github.com/cheerfulnut/worldtime/releases/latest/download/WorldTime-Setup.exe)**.
2. Open the downloaded file.
   - If your browser asks whether to keep it, choose **Keep**.
   - If Windows says **“Windows protected your PC”**, click **More info**, then **Run anyway**. This appears because WorldTime is a small personal app, not one from a big software company.
3. WorldTime opens. You're done.

WorldTime keeps itself up to date. When a new version is ready, an **Update** button appears at the top of the window, and on the strip. Click it and WorldTime restarts with the new version. Your places and settings are kept.

## Using it

**Look ahead.** Point at any hour and every clock follows along. Click to hold that time, then scroll with the mouse wheel or use the ← → keys to fine-tune. Press **Esc** or click **Now** to return to the present. Pick another day with the tabs at the top.

**Plan a call.** Press and drag across the hours to select a stretch of time. Each place shows what that stretch is for them, such as “9:00 – 11:30 am”. Drag either end to adjust it, or use ← → to slide it along. **Copy** puts everyone's times on the clipboard, ready to paste into a message.

![Selecting 2:00 – 4:30 pm UTC shows each place's local times](docs/span.png)

**Add a place.** Type in the box at the top left: a city (“Austin”), a state or country (“Louisiana”, “Japan”) or a time zone (“EST”, “JST”, “UTC”).

**Change a place.** Right-click it, or hover over its row:

- ✎ renames it (or double-click the name). Handy when two places look alike.
- ⌂ makes it **home**. Every other row then shows how many hours ahead or behind it is.
- × removes it.
- Drag the handle on the far left to reorder.

**Sort places.** Right-click anywhere in the list, or click ⇅ next to the search box, and choose **Sort west to east** or **Sort east to west**. The list stays sorted as you add places and as clocks change for daylight saving. **Keep my own order** puts your arrangement back. The same choice is under **Places** in Settings, and in the strip's right-click menu.

**Weather.** Each place shows its weather beside the clock: an icon, the temperature, and the chance of rain when it's worth knowing. Point at a later hour and it shows the forecast for then (up to about a week ahead). Select a stretch of time and it shows the temperature range and the wettest weather expected across it. Hover over the weather for a description, including what it feels like when that's noticeably warmer or colder. Places without a location, such as UTC, show none.

**The strip.** Click **Strip** at the top, or press **Ctrl + Alt + T** from any app.

- Each tile is colored like the sky there right now, shading from a little before to a little after, so you can see dawn or dusk arriving. A small icon shows the weather, with the temperature underneath. On a clear day it names the part of the day instead: sunrise, sun, sunset or moon.
- **Clocks changing soon.** In the week before a place's clocks change for daylight saving, its tile says so next to the time: **+1h Sun** means they go forward an hour on Sunday, **−1h Sun** back. On the day itself it says **today**. Hover over the tile for the exact time, and how far ahead or behind your home place it will be afterwards.
- **Public holidays.** On a public holiday there, the tile shows **Holiday** next to the name. Hover over it for which one. State holidays count too where the holiday data has them (Mardi Gras in Louisiana, Prince Kūhiō Day in Hawaii).
- Hover over a tile for more: the day's high and low, what the weather feels like, and the holiday or clock change in words.
- Drag the strip anywhere, including onto another monitor. It remembers where you left it.
- It always shows the time now. To look ahead or back, open the full view.
- Double-click it to open the full view again.
- Right-click it for Settings, to sort the places or for more options.

**A small screen just for the clocks.** If you have a little monitor to spare, the strip can cover all of it with large clocks. Open **Settings** (⚙), find **Fill a screen with large clocks** under **Strip**, and pick the monitor. Or right-click the strip while it's on that monitor and choose **Fill this screen with large clocks**; choose it again to go back to the bar. The clocks are made as large as will fit, whether the screen is wide or tall. If the monitor is unplugged, the strip floats as usual and fills it again once it's back.

![The strip filling a small 1280 × 400 monitor with eight large clocks](docs/strip-fill.png)

**Settings** (⚙): light or dark look, colors, larger text, 12- or 24-hour clock, a screen for the strip to fill, weather on or off, °F, °C or both (whichever you like on top), and whether WorldTime opens when Windows starts (on unless you switch it off).

The colors follow the real sunrise and sunset in each city, and change through the day: morning, midday and afternoon each have their own shade. Pick a color scheme in Settings:

- **Sky** (the default): soft blues at night, rose at dawn and dusk, cream by day.
- **Daylight**: a blue midday sky and indigo nights.
- **Sunset**: warm golds and coral, plum nights.
- **Ocean**: aqua days and deep-sea nights.
- **Lavender**: blush pinks and lilac.
- **Vivid**: a bold color for each part of the day.

If those nights are too dark for you, these are softer, with lighter nights:

- **Garden**: fresh greens and pale sage nights.
- **Blossom**: cherry-blossom pinks and rose nights.
- **Porcelain**: only blue and white.
- **Coffee**: cream days and latte nights.
- **Maple**: golden days, apricot dusk and misty nights.
- **Sherbet**: mint, lemon, peach and raspberry.

If colors are hard to tell apart, the **Easier to see** schemes help:

- **Soft**: pale pastels with the least glare.
- **High contrast**: dark nights and bright days, for low vision. Strip tiles are a single solid color.
- **Color-blind friendly**: blue, orange and yellow only.
- **Grayscale**: light and dark only.

![All sixteen color schemes, each as a day of hours and as strip tiles from dawn to night](docs/schemes.png)

The hour numbers stay readable in every scheme (at least 4.5:1 contrast; 7:1 in High contrast). Strip tiles that shade across sunrise or sunset can dip below that for a few minutes; their lettering then gets a soft outline.

---

## For developers

Requires Node 24+, Rust (stable), the Visual Studio C++ Build Tools, and WebView2 (built into Windows 11).

```sh
npm install
npm run app:dev     # desktop app with hot reload
npm test            # unit tests
npm run check       # type check
npm run app:build   # local installer (without update signing)
```

`npm run dev` also serves the UI in a normal browser at http://localhost:1420. These URL parameters help with previews: `view=strip`, `theme=dark`, `hour12=1`, `size=large`, `home=UTC`, `now=2026-12-13T03:28:00Z`, `scrub=<ISO time>`, `span=<ISO time>/<ISO time>`, `palette=sky|daylight|sunset|ocean|lavender|vivid|garden|blossom|porcelain|coffee|maple|sherbet|soft|contrast|colorblind|mono`, `order=manual|west|east`, `settings=1`, `weather=demo|off` (made-up weather for any date, or none), `temp=f|c|fc|cf`, `fill=1` (with `view=strip`: large clocks filling the window). `view=gallery` shows every color scheme side by side.

### How it fits together

- `src/lib/time.ts`: time-zone math on the browser's built-in IANA database (`Intl`), so daylight saving is handled offline.
- `src/lib/sun.ts`, `src/lib/sky.ts`: the sun's position, the part of the day, and the color for every hour cell and strip tile, in sixteen palettes. Colors blend by the sun's height near sunrise and sunset and by how far through the day it is in between, all in OKLab. Lettering is chosen by measured WCAG contrast, and `sky.test.ts` checks every palette against real suns from 66°S to 66°N through the year.
- `src/lib/screens.ts`: recognizing the monitor picked for the strip to fill, and the grid that gives its clocks the largest lettering. `Strip.svelte` sizes the window in physical pixels from the page's own pixel ratio, because that includes the text size set in Windows' accessibility settings and the window's scale factor doesn't.
- `src/lib/catalog.ts`: offline place search over ~12,500 cities and common zone abbreviations.
- `src/lib/weather.ts`, `src/lib/weather.svelte.ts`: weather from [Open-Meteo](https://open-meteo.com/). One request covers every place (current conditions plus hourly from two days back to a week ahead). The result is kept in `localStorage`, shared by both windows, and refreshed about every 30 minutes, well inside the free tier's limit of 10,000 calls a day. Open-Meteo's free API is for non-commercial use only.
- `src/lib/notices.ts`: the strip's notices. Clock changes are found offline from the same `Intl` time-zone data (`clockChanges` in `time.ts`).
- `src/lib/holidays.ts`, `src/lib/holidays.svelte.ts`: public holidays, worked out offline by [date-holidays](https://github.com/commenthol/date-holidays). A place's country and state come from the catalogued city nearest its coordinates, so a renamed place keeps its holidays. Both the holiday rules and the city list are large, so they load in the background after start-up. date-holidays' browser build expects the Temporal API, so it is given a small time-zone adapter built on `Intl` instead.
- `src/lib/store.svelte.ts`: settings, saved per machine and kept in sync between the two windows. Sorting is applied when showing places, so your own order is kept underneath.
- `src-tauri/src/lib.rs`: the desktop shell (two windows, tray icon, global shortcut, remembered positions, Start with Windows). It also opens the Save and Load dialogs for place lists itself, so the page never handles file paths.
- `src-tauri/capabilities/`: what each window may ask the shell to do, kept to what that window uses.

### Releasing a new version

```sh
node scripts/bump-version.mjs 0.4.0
git commit -am "Release 0.4.0"
git tag v0.4.0
git push origin main --tags
```

GitHub Actions builds the installer, signs the update, and publishes a release. Installed copies notice it within a few hours. The workflow stops if the tag doesn't match the version in the app's files, so always set it with `bump-version.mjs` (which also updates `Cargo.lock`).

The workflow signs updates with a private key held in the repository secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Keep an offline backup of that key. If it is lost, installed copies can't verify new versions and need a one-time manual reinstall.

### City, weather and holiday data

`src/lib/data/cities.json` is generated by `scripts/build-cities.mjs` from [GeoNames](https://www.geonames.org/) (CC BY 4.0).

[Weather data by Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0). The app credits it in the full view's footer, in Settings, in the strip's tooltips and in the strip's right-click menu.

Public holidays come from [date-holidays](https://github.com/commenthol/date-holidays) by commenthol and contributors: code under the ISC license, holiday data under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). It is bundled unchanged.

## License

The code is under the [MIT License](LICENSE).

The data the app relies on keeps its own license. The city list (`src/lib/data/cities.json`) is built from [GeoNames](https://www.geonames.org/), and weather comes from [Open-Meteo](https://open-meteo.com/); both are [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The libraries and the Inter font bundled into the app keep their own licenses too.
