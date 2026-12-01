# 🃏 PocketDeck

A personal Android app that hosts a list of small built-in apps ("mini apps").

The APK is a thin [Capacitor](https://capacitorjs.com) shell that loads the web app from GitHub Pages (`https://kola93.github.io/toolbox/`). Pushing to `main` updates the app on your phone with no reinstall needed. The APK only needs rebuilding when the native Android side changes.

## Mini apps

### 🗺️ Review Radar

A map search that finds places whose **reviews mention your keywords**, e.g. `gluten free, quiet`.

- **Map and list views** with sorting by best match, mentions, rating, number of reviews or distance.
- **Match badges:**
  - ✔ *n/5 reviews*: confirmed in reviews.
  - *in summary*: mentioned in Google's AI review summary.
  - *likely*: no matching review, but the place fits the search.

  Google only shares up to 5 reviews per place, so "likely" places may still mention the keyword in older reviews.
- **Keyword matching** ignores case, accents, hyphens and spacing, and handles plurals ("gluten-free", "glutenfree", "vegans", "bakeries").
- **Review tone** (👍/👎) of each mention, based on the wording and star rating.
- **Place details:**
  - photos, rating, price level and price range
  - open now / closing soon / next opening, opening and kitchen hours
  - review summary, rating histogram, all reviews with highlights
  - amenities: service, food and drink, atmosphere, accessibility, parking, payments, EV charging and fuel
  - contact details
- **Walking and driving time** (Google Routes when available, otherwise estimates).
- **Compare** up to 3 places side by side (🏆 marks the best value).
- **Saved lists** and **search history** (stored on the device).
- **Where?:** type a city, neighbourhood or address to search there; leave it empty to search the visible map. The map frames the results, not your own location.
- **Filters:** a filter sheet with sort, minimum rating, price levels, minimum review count, distance from you, open now, hide closed places, must-have features (vegetarian, outdoor seating, dogs, kids, accessible entrance and more), confirmed-only / all-keywords, search scope and wide scan. Filters apply instantly and are remembered; active ones show as removable chips.
- **Demo mode** with sample places to try everything without an API key.
- **🍽️ Dish Radar:** finds dishes and drinks mentioned in reviews, with 👍/👎 per dish. Place details list every dish with quotes, cards show the most-praised dishes, and the List tab summarises the top dishes across results (tap 🔎 to search reviews for one). It uses reviews already loaded, so no extra Google requests.
- **👥 Meet Fair:** enter 2–5 people with their own starting point and travel mode (walk, bike, transit, car). It searches around a fair middle point and ranks places by the longest trip and the difference between trips, showing everyone's travel time. Review keywords and filters apply. It uses 1 place search plus travel times for up to 10 places per person; starting points are saved only on the device.

### 🛒 Shelf Math

Snap shelf labels in a shop and see which product is really cheaper.

- Reads the **price, size, multipack** ("6 x 330 ml") and **offers** ("3 for 2", "2 for €5", "1+1 free", "2nd half price", "-25%") from a photo; tap suggestions or correct anything it misread.
- Ranks products **per kg, litre or item** (or per 100 g / 100 ml), including offers, and says how much more the others cost.
- Cross-checks against the unit price printed on the label.
- Text recognition runs **on the phone** ([Tesseract.js](https://github.com/naptha/tesseract.js)); photos are never uploaded. The first scan downloads the engine and English language data (~5 MB) from a CDN.

### 🧭 Booth Scout (I/ITSEC 2026)

**Shareable link (no install):** https://kola93.github.io/toolbox/scout/ opens Booth Scout on its own in any phone or laptop browser. Each person's plan and notes stay in their own browser, and after the first visit it keeps working without signal. "Add to Home Screen" is optional.

An offline map and planner for the I/ITSEC 2026 exhibit hall, focused on your topics.

- **Hall map** drawn from the official floor plan (440 booths, pavilions, entrances): pinch/scroll zoom, booth numbers and names when zoomed in, booths coloured by topic, with a "Matches only" toggle.
- **Choose what to see:** 21 built-in topics (AI, procedural generation, open world, digital/world twins, Unreal, XR, LVC, displays, computing, motion & haptics, after-action, flight, vehicles, maritime, weapons, medical, drones, space, cyber, training design, small business), any of the 60 official I/ITSEC categories, and named **custom searches** (comma-separated keywords matched in names, descriptions and categories), each with a live booth count.
- **Daily plans:** matching booths are split over the remaining show days by hall area and sized to each day's exhibit hours (minus time you keep free). Each day is ordered into a walking route through the aisles, shown on the map with numbered stops, arrival times, walking distance and a short description of every stop. Reorder, move stops between days, re-optimise from where you are.
- **Booth details:** exhibitors and co-exhibitors, description with topic words highlighted, categories, website and official profile; mark visited, must-see / maybe / skip, notes, 1–5 rating, follow-up flag, "Route here" and "I'm here".
- **Next stop** card with distance from your position; marking a booth visited updates your position.
- **Exhibitors** search (name, booth, description, categories, your notes) with filters for topic, booth size, location (main floor, pavilions, meeting rooms), US/international and official category; **Notes** with topic coverage and export (share, copy, CSV).
- Data is bundled; refresh it with `node scripts/fetch-iitsec.mjs` (public floor-plan API and booth profiles).

### 🔥 BodyBurn

No-equipment home workouts aimed at weight loss, on a weekly schedule you control.

- **Customizable week:** pick a workout type (HIIT, full body, legs & glutes, upper body & core, core, cardio, stretch) and length (10–45 min) for each day, or rest. Templates for 3, 4, 5 or 7 days a week, plus your own **custom workouts** (choose exercises, order, work/rest time and rounds).
- **61 bodyweight exercises** with an **animated demonstration** of each (original stick-figure animations, work offline, with pause and slow motion), step-by-step cues, muscles worked, difficulty, easier/harder alternatives and a button that searches YouTube for video examples. The animation also plays inside the workout timer. A wall helps for a few; nothing else is needed.
- **Workouts are generated** for your level (beginner 30s/30s, intermediate 40s/20s, advanced 45s/15s), fit the chosen length within about a minute, and include a warm-up and cool-down. Shuffle for different moves; the same day keeps the same workout otherwise.
- **Low-impact mode** swaps jumping for quiet, knee-friendly versions.
- **Guided player:** colour-coded work/rest/warm-up phases, countdown beeps, “switch sides” cue, next-up preview, pause/skip/back, and the screen stays on.
- **Progress:** weekly stats, day streak (scheduled rest days don't break it), 8-week activity chart, calorie estimates (MET × body weight), weight log with a 7-entry trend line, and history. After a run of “too easy” or “too hard” ratings it suggests changing level.
- All data stays on the device.

## Setup

### 1. Google Maps API key

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create a project. Billing must be enabled; Google includes a free monthly allowance.
2. Enable **Maps JavaScript API**, **Places API (New)** and, optionally, **Routes API** for real travel times.
3. Create an API key under **APIs & Services → Credentials**, then restrict it:
   - Application restriction: **Websites**, add `https://kola93.github.io/*` and `http://localhost:5173/*`.
   - API restriction: the APIs above.
4. In the app, open **⚙️ Settings** and paste the key. It is stored only on your device, never in the code.

### 2. GitHub Pages (one time)

Repo **Settings → Pages → Build and deployment → Source: GitHub Actions**.

### 3. Install the APK

Download `toolbox.apk` on your phone from the [latest release](https://github.com/Kola93/toolbox/releases/tag/apk-latest), open it, and allow "Install unknown apps" when asked.

> Every CI build is signed with a new debug key, so to install a newer APK you need to uninstall the old one first. To avoid this, create a keystore once with
> `keytool -genkey -v -keystore debug.keystore -storepass android -alias androiddebugkey -keypass android -keyalg RSA -validity 10000 -dname "CN=Android Debug"`,
> then save its base64 contents as the repo secret `DEBUG_KEYSTORE_B64`.

## Development

Requires Node 22+. On Windows, if PowerShell blocks `npm`, use `npm.cmd`.

```sh
npm install
npm run dev        # http://localhost:5173/toolbox/
npm test           # unit tests (vitest)
npm run build      # typecheck + production build into dist/
```

### Workflows

| Workflow | Trigger | What it does |
| --- | --- | --- |
| `deploy.yml` | push to `main` | tests, builds and publishes the web app to GitHub Pages |
| `apk.yml` | changes to `android/`, Capacitor config or dependencies, or manual run | builds the APK and publishes it as the `apk-latest` release |

### Adding a mini app

1. Create `src/apps/<id>/` with a default-exported React component.
2. Register it in `src/registry.ts`. It appears in the launcher at `#/app/<id>`.

Mini apps can use sub-routes under `#/app/<id>/...` (see `nav.ts`), so the Android back button works naturally.
