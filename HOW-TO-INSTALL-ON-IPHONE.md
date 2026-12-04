# Personal Growth — put it on your iPhone for ₹0

The app is a **Progressive Web App**. It installs from Safari onto your home screen, gets its own icon,
opens full-screen with no browser bars, works fully **offline**, and keeps all data **on your phone only**.
No Mac, no Apple Developer fee (₹8,000/yr), no App Store, no 7-day re-signing.

## Option A — Free hosting (recommended; takes ~5 minutes, then works anywhere)

The hosting only serves the app's code. Your journal/time/tasks never go to any server.

**GitHub Pages**
1. Make a free account at github.com → New repository → name it `growth` → Public → Create.
2. Click "uploading an existing file" and drag in everything **inside** the `app` folder
   (index.html, app.js, styles.css, sw.js, manifest.webmanifest, and the `icons` folder). Commit.
3. Repo → Settings → Pages → Source: "Deploy from a branch" → `main` / `/ (root)` → Save.
4. After ~1 minute your app is live at `https://YOUR-USERNAME.github.io/growth/`.

(Alternative, even faster: drag the `app` folder onto https://app.netlify.com/drop — free, no repo needed.)

**On the iPhone**
1. Open that link in **Safari** (must be Safari).
2. Tap Share (square with arrow) → **Add to Home Screen** → Add.
3. Open it from the home-screen icon. Done. After the first open it works with no internet.

## Option B — Test on your PC first
Run `serve-local.ps1` (right-click → Run with PowerShell), open http://localhost:8765 in Chrome,
press F12 → device toolbar to see the phone view.

## What works / honest limits of a no-Mac, ₹0 route
| Feature | Status |
|---|---|
| Daily journal, mood, wins/gratitude, search | ✅ |
| Time tracker (live timer + manual) → Body/Mind/Study/Work/Create/Social/Rest layers | ✅ |
| Daily + weekly to-dos, carry-forward | ✅ |
| Calendar events | ✅ |
| Insights: charts, streaks, coach notes | ✅ |
| 7 themes (Midnight, Aurora, Sunset, Paper, Forest, Neon, Mono) | ✅ |
| Event alerts **while app is open** | ✅ |
| Event alerts **when app is closed** | ⚠️ iOS web apps cannot schedule these. Fix built in: tap an event → **Add to iPhone Calendar** (or Calendar tab → "Send all events…"). Apple Calendar then rings with real lock-screen alerts. |
| Data safety | Home-screen apps keep data persistently, but if you delete the icon the data goes. Use Settings → **Export backup** → save to Files/iCloud every week or two. |

## Updating the app later
Re-upload the changed files to GitHub. Open the app twice (it refreshes in the background on the first open).

## If you ever want a true native Swift app
That needs Xcode, which only runs on a Mac (or a cloud Mac / GitHub macOS runner), plus re-signing every 7 days
with a free Apple ID. The PWA gives you ~95% of this with none of that friction, which is why it was chosen.
