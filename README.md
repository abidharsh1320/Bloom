# Bloom — Personal Wellness Companion

**Small steps. Consistent care. Your journey.**

Bloom is a premium, private, offline-first personal wellness and lifestyle PWA. It is a calm place to notice your everyday habits, understand your own patterns, and keep the notes you want to remember — meals, movement, water, sleep, moods, routines, reflections and optional personal observations.

Bloom is a **lifestyle journal, not a medical service**. It never diagnoses, never sells data, and never invents statistics. Missing records stay missing — they are not filled in or treated as zero. Nutrition values and cycle dates shown anywhere in the app are **estimates**.

- **Live app (GitHub Pages):** https://abidharsh1320.github.io/Bloom/
- **Source:** https://github.com/abidharsh1320/Bloom

---

## Highlights

- **Truly private & offline-first** — no backend, no accounts, no cloud, no API keys, no analytics, no tracking. Every record lives in your browser's IndexedDB on this device.
- **Installable PWA** — installable on desktop and mobile, works fully offline after the first visit, and updates itself automatically when a new version is deployed.
- **Honest by design** — charts and summaries use only recorded days; gaps stay blank. Every nutrition figure is labelled as an estimate, and every cycle projection is clearly marked as a rough estimate, never a prediction or diagnosis.
- **Gentle, judgment-free language** — no scores to chase, no guilt for missed days, rest days built into habit routines.
- **Your data, portable** — one-click JSON backup, merge or replace restore with a preview, per-tracker CSV exports, a printable yearly PDF review, and full data deletion.

---

## Features

### Daily care
- **Customisable dashboard** — a daily greeting, quick actions (log a meal, add water, mood check-in, reflection), daily reflection, today at a glance overview, and personalisable widgets (hydration, sleep, habits, nourishment, movement, mood, weekly rhythm, journal, observations, gentle insights).
- **Food & nutrition diary** — Indian and everyday food library (55+ built-in foods), custom foods, favourites, reusable meal combinations, duplicate a previous meal, meal templates, per-day history, personal protein/fibre references, and an estimated-energy/macro summary. Trends plot only days with records.
- **Hydration** — one-tap glass or bottle, custom amounts, configurable sizes, goal ring, weekly/monthly/yearly history, and monthly comparison.
- **Movement** — log sessions by category, duration, intensity and time, with gentle notes; weekly rhythm, goal progress and history.
- **Sleep & recovery** — bedtime/wake time across midnight, quality, morning energy, weekly rhythm, monthly and yearly overview, and a bedtime consistency score (only shown when enough nights are recorded).
- **Mood & emotions** — quick "how are you, truly?" check-ins with six moods, optional notes, and self-reported happiness/stress/energy scales. Never framed as a clinical score.

### Understanding yourself
- **Habits & routines** — daily, weekly or custom-weekday schedules, rest days, streaks, completion percentages, and a gentle weekly grid.
- **Personal journal** — private entries with titles, tags, search and reflection prompts.
- **Daily reflection** — one short prompt on the dashboard, saved locally.
- **Personal observations (optional)** — your own notes on skin, hair, bloating, fatigue or anything you choose, with categories and intensity. Private notes, never diagnoses.
- **Personal calendar (optional, discreet)** — period days, flow and symptoms in your own words, with an estimated next window. Estimates use the average gap between recorded starts or your typical cycle length, are shown with clear caveats, and can be hidden behind a discreet view and discreet mode.
- **Appointment journal (optional)** — collect questions, context and observations before a visit, and notes afterwards. Your notebook, not a medical record.
- **Analytics** — compare periods (week, month, quarter, year or custom), see trends from recorded days only, a tracking heatmap, and breakdowns for nutrition, hydration, movement, sleep, mood, habits, observations and calendar.
- **Gentle insights** — transparent, local, rule-based reflections generated on your device. No AI service and no diagnosis.
- **Yearly report** — a printable, keepsake PDF review plus a summary CSV with month-by-month rows, honest empty states, estimates labelled, and a medical disclaimer.

### Privacy, data & settings
- **Reminders** — in-app reminders appear while Bloom is open. Optional browser notifications are best-effort and clearly explained when blocked or unsupported.
- **Backup & restore** — download a readable `bloom-backup-YYYY-MM-DD.json` with every record and preference; restore shows a preview first, then lets you **merge** (adds only new records, skips duplicates by ID and content) or **replace** (clears current records and restores the backup). Older v1 backups are migrated automatically.
- **Exports** — per-tracker CSV exports for a chosen year or all time.
- **Deletion** — clear wellness records while keeping preferences, or delete everything and restart at the welcome screen.
- **Settings** — profile name, light/dark/system theme, week start, metric/imperial units, personal reference goals, module toggles, dashboard widgets, reminders and discreet mode.
- **Onboarding** — a short, warm four-step welcome covering name, focus areas, optional modules and personal reference points.

---

## Tech stack

- **React 19 + TypeScript + Vite** with **React Router** (`HashRouter`, ideal for static hosting such as GitHub Pages)
- **Tailwind CSS** with a custom lavender / blush / sage / cream / peach design system, light and dark themes
- **Recharts** for charts, **Lucide** for icons, **date-fns** for dates
- **Dexie / IndexedDB** for local data, with versioned schema and migrations
- **Zod** for backup validation, **jsPDF** for the yearly PDF review, **vite-plugin-pwa** (Workbox) for offline support
- Local variable fonts via `@fontsource-variable` (DM Sans and Fraunces) — no external font requests
- **oxlint** for linting

---

## Getting started

Requirements: **Node.js 22+** and npm.

```bash
npm install
npm run dev
```

Open the URL Vite prints (by default `http://localhost:5173`).

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Type-check (`tsc -b`) and build the production PWA into `dist/` |
| `npm run preview` | Serve the production build locally (use this to try install/offline behaviour) |
| `npm run lint` | Run oxlint |
| `npm run icons` | Regenerate PWA icons in `public/` from `public/favicon.svg` (uses sharp) |

### Build & try offline

```bash
npm run build
npm run preview
```

Open the preview URL, let the page load once, then stop the preview server and reload — the app still opens and works from the service worker cache. Use your browser's "Install app" option to add Bloom to your device.

---

## Deploying to GitHub Pages

The repository includes a workflow at `.github/workflows/deploy.yml` that builds and deploys Bloom on every push to `main`.

1. Push this project to the `main` branch of https://github.com/abidharsh1320/Bloom.
2. In the repository, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**.
3. The workflow runs `npm ci`, `npm run build`, and deploys `dist/` to Pages. When `GITHUB_ACTIONS=true` (set automatically by GitHub), Vite builds with the `/Bloom/` base path so assets resolve correctly under the project site.
4. Your app is available at https://abidharsh1320.github.io/Bloom/.

Local builds use the relative base `./`, so `npm run preview` and sub-path hosting work without extra configuration. Routing uses hash URLs (`/#/nutrition`), and the service worker's navigation fallback makes deep links work offline.

### Updating the live app

Make your changes, bump the version if you like, commit and push to `main`. The workflow redeploys automatically, and installed PWAs pick up the new version on their next visit thanks to `autoUpdate` + Workbox precache cleanup.

---

## Project structure

```
src/
  App.tsx                 Routing, onboarding gate, module gates
  context/AppContext.tsx  Settings, theme, toasts, in-app reminders
  components/             Layout, UI primitives, nav, Quick Add, ModuleGate
  pages/                  Dashboard, Nutrition, Hydration, Activity, Sleep, Mood,
                          Habits, Journal, Observations, Calendar, Appointments,
                          Analytics, Insights, Reports, Settings, Privacy, More, Onboarding
  features/nutrition/     Food entry/library modals, meal templates & combos
  services/               Analytics, insights, backup, exports, reports, downloads
  database/               Dexie schema, seed data, repositories, migrations
  utils/                  Dates, constants, habit helpers
  types/                  Data models
public/                   Icons, .nojekyll
scripts/generate-icons.mjs
.github/workflows/deploy.yml
```

---

## Data, backups & privacy model

- All wellness records, custom foods, templates, habits, notes, settings and reminders are stored in this browser profile in the IndexedDB database `bloom-wellness` (via Dexie). Nothing is sent to a server.
- Because data lives only in this browser, **clearing site data or using another device/browser means it will not be there**. Download a JSON backup regularly from **Privacy & data** and keep it somewhere safe. Bloom cannot recover a lost backup.
- **Merge restore** never deletes current records; **Replace restore** clears current records first and restores the backup exactly. A confirmation step is required for destructive actions, and full deletion asks you to type `DELETE`.
- Custom observations, the personal calendar and appointment notes are optional and hidden by default until you turn them on. **Discreet mode** hides sensitive modules from navigation and dashboard; they remain reachable by direct link, so use a device passcode or browser profile if you need stronger privacy.
- Exported CSVs are for reading/spreadsheets and cannot be re-imported; use JSON backups for complete restores.

## Estimates, limitations & disclaimer

- Bloom is a **personal wellness journal for general lifestyle use**, not a medical device or service. It does not diagnose, treat, prevent or monitor any condition or disease. Nothing in the app is medical advice.
- **Nutrition values are estimates** based on the foods and portion sizes you enter; built-in food values are typical approximations and may be edited to match how you prepare food.
- **Cycle projections are rough estimates** based on your typical cycle length or the average gap between recorded starts. They are not predictions you should rely on, and they are never a substitute for professional advice.
- Sleep consistency and mood/observation figures are self-reported reflections of your own records, never clinical scores.
- Browser reminders and notifications are best-effort: in-app reminders only appear while Bloom is open, and browser notifications depend on your browser, operating system and permissions. They may not arrive when Bloom is closed or the device is asleep.
- Only days with records are used in averages and charts. Where there are no records, Bloom shows empty states and dashes rather than inventing values.

If you have questions or concerns about your health, speak with a qualified professional.
