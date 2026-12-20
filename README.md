# EV Charge & Walk Planner

Tells you when to leave home so you reach your charging EV while its battery is inside the range you want, for example 80–90%.

It is a static page: plain HTML, CSS and JavaScript with no dependencies, build step, backend or external services. All calculations run in the browser, and it works offline after the first visit.

## Run it locally

Requires Node.js 20 or newer. There is nothing to install.

```sh
npm start   # http://localhost:8080/ev-charge-walk-planner/
npm test
```

The development server uses a subpath on purpose, to match GitHub Pages. Opening `site/index.html` directly from disk does not work, because browsers block JavaScript modules on `file://`.

## How it calculates

For each target charge level (SOC):

| Step | Formula |
| --- | --- |
| Energy needed (kWh) | battery capacity × (target − current) / 100 |
| Effective power (kW) | station power × efficiency / 100 |
| Charging time (h) | energy needed / effective power |
| Reached at | start + charging time |
| Leave home at | reached at − walking time |

The departure window runs from the minimum target's departure time to the maximum target's.

With the defaults (38 kWh, 30% now, 7.2 kW at 85%, 30 min walk), a charge started at 14:00 gives:

| | 80% | 90% |
| --- | --- | --- |
| Energy needed | 19 kWh | 22.8 kWh |
| Charging time | 3 h 6 min | 3 h 44 min |
| Reached at | 17:06 | 17:44 |
| Leave home at | 16:36 | 17:14 |

Times are kept exact internally and rounded to the nearest minute for display. Durations are added as elapsed time in your device's timezone, so midnight, month ends and daylight saving changes are handled.

### Special cases

| Situation | Result |
| --- | --- |
| Already at or above the maximum | No need to wait |
| Already inside the range | Only a "leave by" time |
| Minimum reached in less time than the walk | Only a "leave by" time; the window never opens before plug-in |
| Maximum reached in less time than the walk | No window; stay near the car |
| Targets less than 10, 5 or 2 minutes apart | Increasingly strong warnings |

Walking time never affects the narrow-window warning, because it moves both departure times equally.

## Assumptions and limits

- **Constant power.** This is a reasonable approximation for AC charging around 7 kW. It does not hold for DC fast charging, and the last few percent before 100% can be slower than shown.
- **Power is what the car actually draws.** If the car accepts less than the station offers, enter the car's limit.
- Station behaviour, temperature, the battery management system and charging losses all change real charging times. Treat the results as estimates.
- The page has no connection to the car or the station, and it does not send notifications.
- Inputs are kept in the browser tab so that a phone reloading the page does not lose the start time. A new tab starts from the defaults.

## Structure

```
site/                        everything that gets deployed
  index.html
  sw.js                      offline support
  manifest.webmanifest
  css/styles.css
  icons/icon.svg
  js/
    main.js                  reads the form, handles events
    view.js                  renders results
    timeline.js              draws the timeline
    messages.js              recommendation, warnings and countdown text
    datetime.js              local time parsing and formatting
    config.js                default values (tests use their own, in tests/reference.js)
    engine/                  calculations only, no UI code
      charging-model.js      energy and time between two charge levels
      planner.js             milestones and departure window
      validation.js          input limits and error messages
tests/
scripts/serve.js             development server
.github/workflows/deploy.yml tests every push, deploys main
```

### Adding another charging model

`createPlan(input, createModel)` accepts any function returning `{ effectivePowerKw, energyKwh(from, to), minutes(from, to) }`. A charging curve or SOC-dependent efficiency goes inside `minutes()`; the planner and the UI stay the same. `tests/planner.test.js` has a small example.

### Adding files to the site

List new files in `ASSETS` in `site/sw.js`. A test fails if one is missing.

## Publish to GitHub Pages

1. Make the first commit:

   ```sh
   git add .
   git commit -m "Add EV Charge & Walk Planner"
   ```

2. Create the repository and push. With the GitHub CLI:

   ```sh
   gh repo create ev-charge-walk-planner --public --source=. --push
   ```

   Or create an empty repository on github.com, then:

   ```sh
   git remote add origin https://github.com/YOUR-USERNAME/ev-charge-walk-planner.git
   git push -u origin main
   ```

3. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.

4. Open **Actions → Test and deploy → Run workflow**. The run started by the first push fails at the deploy step if Pages was not enabled yet.

The site is then at `https://YOUR-USERNAME.github.io/ev-charge-walk-planner/`. Every later push to `main` runs the tests and deploys. All paths are relative, so any repository name works. On a free GitHub plan, Pages needs a public repository.
