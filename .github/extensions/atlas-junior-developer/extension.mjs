// Extension: atlas-junior-developer
// Atlas Junior developer skill — architecture context, build commands, and project knowledge

import { joinSession } from "@github/copilot-sdk/extension";
import { execSync } from "child_process";

// ─── Project paths ────────────────────────────────────────────────────────────
const PROJECT_DIR  = "/Users/sumitc/projects/atlas-junior";
const BACKEND_DIR  = `${PROJECT_DIR}/backend`;
const BACKEND_URL  = "https://atlas-junior.vercel.app";

// ─── Architecture knowledge ───────────────────────────────────────────────────
const ARCHITECTURE = `
# Atlas Junior — Architecture Reference (updated 2026-11)

## Overview
Atlas Junior is a kids geography word game — a Capacitor Android APK with a Vercel serverless
backend. All game logic runs fully on-device (no server during gameplay). The server is only
hit for leaderboard, stats, and support tickets.

## Directory layout
- atlas-junior/                  → Git repo root, also the Next.js app
- atlas-junior/backend/          → Vercel serverless functions (deployed)
- atlas-junior/backend/api/      → Individual Vercel function handlers
- atlas-junior/components/       → React components (AtlasGame.tsx is the main one)
- atlas-junior/lib/              → Client-side helpers (api.ts = typed fetch wrappers)
- atlas-junior/app/              → Next.js App Router pages
- atlas-junior/android/          → Capacitor Android project (generated, don't hand-edit)

## LEGACY / DO NOT EDIT
- atlas-junior/  (the older atlas-app was never a thing — atlas-junior IS the app)

---

## Frontend

### Tech stack
- Next.js 16 with output: "export" (static HTML/JS, no server)
- React 19, TypeScript, Tailwind CSS v4
- Capacitor 7 for native Android bridge (its own template pins AGP 8.7.2, but this app is manually on AGP 9.4.1)
- Android Gradle Plugin 9.4.1 + Gradle 9.8.2 + Google Services 4.5.0 (upgraded 2026-11-28 for Play's R8 advisory)
- @capacitor-community/speech-recognition@7.0.1

### Build pipeline
- \`npm run cap:sync\`         → next build + npx cap sync  (debug builds, includes debug panel)
- \`npm run cap:sync:release\` → same but NEXT_PUBLIC_DEBUG_PANEL=false (strips debug panel)
- \`npm run apk:debug\`        → gradle assembleDebug
- \`npm run apk:release\`      → chains cap:sync:release then gradle assembleRelease
- APK output: android/app/build/outputs/apk/debug/app-debug.apk
- JAVA_HOME must be set: \$(brew --prefix openjdk@21)
- ⚠️  Always cap:sync BEFORE assembleDebug/Release — stale JS otherwise ships in APK.
- ⚠️  apk:release MUST chain cap:sync:release internally (it does — don't run them separately).
- ⚠️  minSdkVersion is 24 (Google Play mandate as of 2026-11). Do NOT lower it back to 23.
- ⚠️  AGP 9: the speech-recognition patch-package file MUST keep `proguard-android-optimize.txt`; AGP 9 rejects `proguard-android.txt`.
- ⚠️  AGP 9: keep the Capacitor annotation/plugin `-keep` rules in `android/app/proguard-rules.pro`. Removing them brings back the release-only mic-tap `NullPointerException`.
- ⚠️  Verify the release APK mic tap on a device/emulator after any AGP/R8 change — debug builds do not catch this crash.
- Verified 2026-11-28: `assembleRelease` succeeded with R8; installed release APK on emulator; mic tap did not crash; genuine no-speech error auto-cleared and the timer returned.

### Key env vars (.env.local — gitignored)
- NEXT_PUBLIC_API_URL=https://atlas-junior.vercel.app  (baked at build time)
- NEXT_PUBLIC_DEBUG_PANEL=true                          (set false for release builds)

### Key files
- components/AtlasGame.tsx       → entire game UI + end-game flow (largest file)
- lib/api.ts                     → submitScore(), submitStats(), getLeaderboard(), postTicket()
- app/page.tsx                   → home / game entry point
- app/leaderboard/page.tsx       → leaderboard view
- app/support/page.tsx           → support ticket form
- app/globals.css                → global styles + .app-safe-area-shell definition

### CORS note
Capacitor WebView origin is "http://localhost" — NOT a real domain.
Backend must use CORS * (origin whitelist breaks the app).

### Speech recognition
- Uses @capacitor-community/speech-recognition for native Android
- Browser Web Speech API used as fallback on web
- partialResults listener + listeningState listener
- stopListening(): always clears UI immediately, then awaits plugin (never blocks UI)
- dbg() helper logs to the in-app debug panel (gated by NEXT_PUBLIC_DEBUG_PANEL)

### Place/word checks — case-insensitive by design (2026-11)
- ALL place and letter checks operate on normalized lowercase ASCII keys, never raw strings.
- \`normalizePlaceKey()\` in \`lib/places.ts\` is the canonical normalizer:
  NFD → strip combining diacritics → lowercase → keep only a-z.
- \`createPlaceKey()\` in \`AtlasGame.tsx\` delegates to \`normalizePlaceKey()\`.
  Do not reintroduce a second, hand-rolled normalizer in the component.
- \`normalizeRequiredLetter()\` in \`lib/places.ts\` returns a single lowercase a-z letter.
  EVERY requiredLetter comparison (start check, next-letter derivation, API turnLetter, display) must use it.
- GameState invariant: \`requiredLetter\` and every entry in \`usedPlaceKeys\` are lowercase.
  Persisted sessions are normalized on load via \`normalizePersistedGame()\`.
- Dictionary keys from \`places.json\` and delta/approved entries are normalized on load/add, so
  an uppercase key from data or the API cannot reintroduce case-sensitive checks.
- The backend place pipeline uses its own \`normalize()\` with identical rules for dedupe/index/delta records.
- Regression tests: \`node scripts/test-places.mjs\` — includes uppercase rolled letter,
  uppercase dictionary lookup, and uppercase stored duplicate-key cases.
- ⚠️  GOTCHA: The roll overlay shows an uppercase letter, but that value must be normalized before
  it reaches \`requiredLetter\`. A raw \`"Q"\` compared to lowercase key \`"queensland"\` rejects correct answers.
- ⚠️  PERFORMANCE GOTCHA (2026-11): \`normalizeDictionaryData()\` must stay O(n). The shipped
  \`places.json\` has 356k keys. An earlier version rebuilt \`byFirstLetter\` with
  \`bucket.includes(key)\` per entry — O(n²), ~4s on a Mac and long enough on a phone that taps on
  Start game were queued until the main thread unblocked. Derive buckets from the normalized map
  keys instead, and keep the \`/^[a-z]+$/\` fast path in \`normalizePlaceKey()\`.
- The Start game button is disabled with a "Loading places..." label until \`placesReady\` is true.
  Keep this guard — without it, early taps are swallowed or start the game with the fallback letter A.

### Native speech UI (2026-11)
- Android plugin emits \`listeningState: "stopped"\` from \`onEndOfSpeech()\` — BEFORE \`onResults()\`
  delivers the final transcript via the \`partialResults\` event. Treating an empty transcript at
  "stopped" as "couldn't hear you" produces a FALSE red error on every successful recognition.
- \`speechStoppedTimerRef\` holds the error for \`SPEECH_RESULT_GRACE_MS\` (1200ms). A real
  \`partialResults\` event clears it. ⚠️  Never show the noisy-audio error immediately on "stopped".
- Never clear \`latestTranscriptRef.current\` on an empty partial result — it can erase a transcript
  that is still queued for auto-save.
- Red mic message = \`speechMessage\` with tone "error" (\`text-rose-500\`); neutral is \`text-sky-600\`.
- ⚠️  The message line REPLACES the countdown under the mic. \`updateSpeechMessage()\` must auto-clear
  every message (\`SPEECH_ERROR_DISPLAY_MS\` 5s, \`SPEECH_INFO_DISPLAY_MS\` 2s) so the timer always
  comes back. Never leave a speech message set indefinitely — users see it as "the timer went away".

### Bottom ad banner & premium (2026-11)
- \`components/AdBanner.tsx\` is the native-only bottom ad slot, fixed at \`bottom-0\` and 50px tall
  (\`AD_BANNER_HEIGHT_PX\`). It renders below the fixed nav footer, NOT inside the scrolling content.
- The footer is pushed up only when the native ad slot is shown:
  \`style={{ bottom: showAdSlot ? AD_BANNER_HEIGHT_PX : 0 }}\`, where \`showAdSlot = isNativePlatform && !isPremium\`.
  The debug panel offset adds another 28px. Keep all three in sync when changing banner height.
- Main content uses \`pb-48\` so neither the footer nor the banner covers the last card.
- \`<AdBanner hidden={isPremium} />\` on native renders NO banner element for premium users, and nothing
  at all on web. Never render a web "Sponsored"/placeholder banner or reserve its height on web.
- \`lib/premium.ts\` owns the one-time premium flag in \`localStorage\` (\`atlas-premium\`). Purchase
  and restore hooks are PLACEHOLDERS — no provider is connected, so no user can be charged yet.
  Android should use Play Billing one-time product; web should use Stripe Checkout + verified webhook.
- Premium state uses \`useSyncExternalStore(subscribeToPremium, getIsPremium, getServerPremium)\`.
  ⚠️ Do NOT read localStorage in a \`useState\` initializer or \`setState\` in an effect — the first
  causes a hydration mismatch, the second trips the React "setState in effect" lint rule.
- \`savePremiumUnlocked()\` dispatches \`atlas-premium-changed\` so same-tab toggles update instantly.
- Debug builds have a "Premium: on/off" toggle in the debug panel to test the ad-free layout.
- ⚠️  Since v1.0.43 the user-facing ♛ button and premium modal are hidden on BOTH web and Android behind
  `NEXT_PUBLIC_PREMIUM_ENABLED` (default off) until Play Billing/Stripe checkout is end-to-end. Keep the
  premium flag/ad-free layout in code; do not re-enable the UI until purchases really work.
- AdMob app verification: the IAB `app-ads.txt` line lives at `backend/public/app-ads.txt`,
  `backend/public/.well-known/app-ads.txt`, and `public/app-ads.txt` (deployed to `/game/app-ads.txt`).
  ⚠️ It must be hosted at the ROOT of the developer website URL entered in Play Console — currently
  `https://atlas-junior.vercel.app`. This line is NOT the App ID or banner Ad Unit ID; those come from
  AdMob → Apps → app → App ID, and AdMob → Ad units → Banner → Ad unit ID.
- Real AdMob wiring (2026-11-29): native Android uses `@capacitor-community/admob@7.2.0` (v8 needs Capacitor 8).
  App ID `ca-app-pub-5645469346103074~4397916057` is in `android/app/src/main/res/values/strings.xml`
  as `admob_app_id` and referenced by `AndroidManifest.xml`. Banner unit ID
  `ca-app-pub-5645469346103074/3397100661` is in `components/AdBanner.tsx` (overridable with
  `NEXT_PUBLIC_ADMOB_BANNER_AD_ID`). The native banner is 320x50 at `BOTTOM_CENTER`, `margin: 0`,
  drawn over the reserved 50px spacer. Web renders no ad slot at all (no placeholder, no reserved space).
- ⚠️  AdMob plugin v7.2.0 needs AGP 9 patches (all in `patches/@capacitor-community+admob+7.2.0.patch`):
  `proguard-android-optimize.txt`, explicit `compileSdk = rootProject.ext.compileSdkVersion`, removal of
  its local `buildscript`/`kotlin-android` plugin (AGP 9 has built-in Kotlin support), and the new
  `kotlin { compilerOptions { jvmTarget = ...JVM_21 } }` DSL instead of `kotlinOptions`. Without these,
  AGP 9 fails with "does not specify compileSdk", duplicate `kotlin` extension, or missing `kotlinOptions`.
- UMP consent gates the banner: initialize → `requestConsentInfo()` → `showConsentForm()` if needed →
  only `showBanner()` when `canRequestAds` is true. A UMP error (e.g. "no form(s) configured" while
  the AdMob app is still being reviewed) is logged and treated as `canRequestAds = true` so the
  banner still loads. Cleanup removes the banner and listeners, so toggling premium calls
  `AdMob.removeBanner()`.
- ⚠️  AdMob pulls in WorkManager 2.7.0/Room 2.2.5. AGP 9/R8 strips `WorkDatabase_Impl`'s constructor
  (only instantiated reflectively), crashing release at startup in `InitializationProvider` with
  "Failed to create an instance of androidx.work.impl.WorkDatabase". The `-keep class
  androidx.work.impl.WorkDatabase_Impl { *; }` rule in `android/app/proguard-rules.pro` is load-bearing.

### Turn timer & start-roll animation (2026-11)
- \`TURN_TIME_LIMIT_SECONDS = 180\` (displayed as 3:00). The timer is deadline-based
  (\`turnDeadlineRef\`), not a decrementing counter.
- The persisted session is read ONCE into \`initialSession\`; \`initialTurnSeconds\` is clamped to
  0..180 and used for both the initial display and the initial deadline.
- \`resetTurnTimer()\` bumps \`turnGeneration\`. The timer effect depends on \`turnGeneration\`,
  so the interval ALWAYS restarts after a reset even when \`game.phase\` / \`currentPlayerIndex\`
  do not change. ⚠️  Never remove \`turnGeneration\` from the effect deps — the clock can freeze at 3:00.
- Start-roll animation is intentionally short (~3.1s total): intro 300ms + 26×70ms sweep +
  450ms select + 600ms landing hold. CSS letter/dice animation durations were reduced to match.
  If these timings change, keep the landing/letterSettle CSS durations <= the final hold.

### Debug panel
- Gated by: {process.env.NEXT_PUBLIC_DEBUG_PANEL === "true" && <div>…</div>}
- This is a compile-time check — next build bakes the value from env at build time
- CLI env var (NEXT_PUBLIC_DEBUG_PANEL=false npm run build) overrides .env.local
- Debug panel is intentionally kept in debug builds and stripped from release builds
- DO NOT remove it from the codebase — it is very useful during device testing

### UI layout notes
- Fixed bottom bar: nav links (bottom-0, ~32px) + debug toggle (bottom-7, ~28px)
- app-safe-area-shell sets padding-bottom via CSS (for notch/safe-area)
- ⚠️  GOTCHA: Never put Tailwind padding classes on the same element as app-safe-area-shell
  — they both set padding-bottom and one will silently override the other.
  Solution: apply bottom padding (pb-36 etc.) to the INNER content div, not to <main>.
- Info/about button uses ℹ symbol (not ? — that was confusing)
- Share button hidden in native Capacitor builds (window.location.origin = "http://localhost")

### Mic area UI (current design)
- Mic button → dynamic caption below it (replaces separate speech feedback box)
- Caption shows: "Tap to speak" / "Listening… tap to stop" / "I heard: Delhi" / error message
- Caption colour reflects tone: green=success, red=error, blue=neutral
- Text input below for manual edits
- Save → "✓ Saved" flashes below Save button for 2s via savedFlash state + setTimeout

---

## Backend (Vercel serverless)

### Deployment
- Vercel project: atlas-junior (developsumit-4445s-projects)
- Production URL: https://atlas-junior.vercel.app
- Root directory in Vercel: backend/
- vercel.json: { "version": 2, "buildCommand": "npm ci --prefix .. --include=dev && npm run --prefix .. deploy:web" }
  — Vercel regenerates the /game export during deploy
- Runtime: Node.js (default Vercel)

### Env vars (set in Vercel dashboard)
- UPSTASH_REDIS_REST_URL    → Upstash Redis REST endpoint
- UPSTASH_REDIS_REST_TOKEN  → Must be READ-WRITE token (not read-only!)
- GITHUB_TOKEN              → Fine-grained PAT, Issues: Read+write on sumitc/atlas-junior
- GITHUB_REPO               → sumitc/atlas-junior
- ⚠️  GOTCHA: Upstash has separate read-only and read-write REST tokens. If POST /api/stats
  returns {"error":"Could not save stats"} and Vercel logs show "NOPERM this user has…",
  the token is read-only. Replace with the main REST token from Upstash dashboard.

### API endpoints
| Method | Path              | Purpose                                      |
|--------|-------------------|----------------------------------------------|
| GET    | /api/health       | { ok: true } health check                    |
| GET    | /api/leaderboard  | Top-10 entries [{ id, name, score, date, rank }] |
| POST   | /api/leaderboard  | Submit score { name, score, date } → { entryId, rank, onLeaderboard } |
| GET    | /api/stats        | Global counters { games, turns }             |
| POST   | /api/stats        | Increment counters { turns }                 |
| POST   | /api/tickets      | Create GitHub Issue { subject, body, platform, appVersion } |

### Redis key schema (prefix: atlas:)
- atlas:lb           → Sorted set. Member = UUID, score = savedTurns (HIGHER = better)
- atlas:lb:{id}      → Hash. Fields: name, score, date
- atlas:stats:games  → Integer counter (total games played)
- atlas:stats:turns  → Integer counter (total turns across all games)
- atlas:ratelimit:{ip}:{window} → TTL key for ticket rate limiting (1 per 15 min per IP)

### Leaderboard pipeline (POST /api/leaderboard)
Pipeline order: [ZADD NX, HSET, ZREMRANGEBYRANK, ZREVRANK]
Destructure:    [,        ,     ,                  rank  ]  → index [3]
- ZADD NX: won't overwrite existing member (UUIDs always fresh so effectively always adds)
- ZREMRANGEBYRANK: prunes to top 10 (removes rank 10+, i.e. lowest scores)
- ZREVRANK: returns 0-based rank (0 = best). Add 1 for display.
- Score: ZADD stores savedTurns. ZREVRANGE returns HIGHEST first → rank 1 = most places = best.
- Server generates UUID for entryId (never trust client-supplied entryId).
- Qualification: entries.length < 10 || savedTurns >= entries[entries.length-1].score
  (>= handles ties correctly — ties qualify)

### Score semantics (IMPORTANT)
- score = savedTurns = number of moves where kind === "saved" (skips are excluded)
- HIGHER savedTurns = more places named = BETTER
- Redis ZREVRANGE returns highest score first → rank 1 = best player
- Do NOT confuse with "lower is better" — it is HIGHER IS BETTER

### Rate limiting (tickets.js) — lessons learned
- RATE_LIMIT = 1 per RATE_WINDOW_SEC = 900 (15 min per IP)
- ⚠️  GOTCHA: Original code only called EXPIRE when count === 1. If EXPIRE failed transiently
  after INCR, the key had NO TTL → permanent rate-limit for that IP (can never submit again).
  Fix: Promise.all([INCR, EXPIRE]) — always sets TTL on every request (sliding window, acceptable).
- Catch block must return 503 (fail closed), never fail open (allow through on Redis error).

### Stats
- Fire-and-forget from client (.catch(() => {}))
- Stats loss on network failure is acceptable (analytics only)
- 0-turn games still submit stats (statsSubmittedRef guards double-submit)
- statsSubmittedRef: useRef, set before network call, reset only in startGame()

### Support tickets
- Rate limit: 1 per IP per 15 min (Redis TTL key)
- GitHub label required: "atlas-app" (must exist in repo for tickets to appear)
  → Create with: gh label create "atlas-app" --repo sumitc/atlas-junior --color "0075ca"
- Creates GitHub Issue via REST API

---

## End-game flow (AtlasGame.tsx)

1. Game ends (all countries guessed or player resets)
2. openEndGame() called:
   a. statsSubmittedRef.current = true (prevents double-submit)
   b. submitStats(game.moves.length) — fire and forget
   c. Fetch current leaderboard
   d. Compute qualification: savedTurns qualifies if top-10
   e. Show end-game modal (no close/dismiss button — it is FINAL)
   f. ⚠️  openEndGame() MUST reset ALL modal state (not just result/loading):
      endGameResult, endGameLoading, endGameName, endGameSubmitting, endGameSubmitError,
      endGameResultRefetched — stale state from a previous game will corrupt the next.
3. If qualifies:
   a. Show team name input (default = playerNames.join(" - "))
   b. User edits name, taps Submit
   c. submitToLeaderboard() → POST /api/leaderboard
   d. On error: set endGameSubmitError=true (form stays visible, button becomes "Retry")
      ⚠️  Do NOT repurpose endGameResult for errors — it kills the form UI.
   e. On success: re-fetch leaderboard, show updated board with new entry highlighted
   f. "Skip & start new game" button available during loading (escape hatch)
4. User taps "New game" → returnToSetup() → startGame() (resets statsSubmittedRef)

---

## Known limitations / accepted debt
- Leaderboard metadata orphan: ZREMRANGEBYRANK prunes sorted set but leaves atlas:lb:{id} hashes.
  Cosmetic data leak at small scale — acceptable.
- Stats fire-and-forget: can be lost on network failure. Acceptable for analytics.
- Debug panel in APK: floating "show debug" button visible in debug builds. Intentional.
- No offline queue for leaderboard submissions. If POST fails, score is lost (Retry button shown).
- ZADD NX is technically dead code (UUIDs always fresh) but kept as belt-and-suspenders.
- Rate limit is sliding window (Promise.all always resets TTL) — acceptable for 1/15min limit.

---

## Gotchas / hard-won lessons (read before touching anything)

### CSS
1. app-safe-area-shell vs Tailwind padding:
   app-safe-area-shell in globals.css sets padding-bottom. If you also put a Tailwind pb-* class
   on the SAME element, one silently overrides the other (CSS cascade order).
   → Always put bottom padding on the INNER content div, not on the element with app-safe-area-shell.

2. Tailwind JIT only includes classes that appear in source files literally.
   Dynamic class names (template literals) may not be picked up — use full class names.

### Capacitor
3. window.location.origin = "http://localhost" inside the APK.
   Any feature that builds a URL from origin (share, deep link) is broken in native builds.
   → Check Capacitor.getPlatform() !== "web" and hide/disable such features in native.

4. JAVA_HOME must be set when running Gradle on macOS with Homebrew:
   JAVA_HOME=$(brew --prefix openjdk@21) ./gradlew assembleDebug

5. cap:sync MUST run before every APK build to copy latest web assets into the Android project.
   cap:sync:release runs next build with NEXT_PUBLIC_DEBUG_PANEL=false — compile-time strip.

### React state
6. Never repurpose a result/data state variable to signal error conditions.
   Use a separate boolean (e.g. endGameSubmitError). Overloading result with error shapes
   causes defensive code to miss checks and kills UI branches that depend on result being set.

7. Any modal/overlay opened multiple times must reset ALL its state on open, not just the main
   data fields. Easy to miss endGameSubmitting, endGameSubmitError etc. when adding new state.

### Redis / Vercel
8. Upstash read-only token: GET commands work but INCR/ZADD/HSET fail with NOPERM.
   The Upstash dashboard shows two tokens — always use the Read-Write REST token.

9. INCR then EXPIRE in separate Redis calls: if EXPIRE fails, the key has no TTL.
   Use Promise.all([INCR, EXPIRE]) to always set TTL, even if it creates a sliding window.

10. Vercel root directory must be set to "backend/" for serverless functions to deploy correctly.
    vercel.json needs only { "version": 2 } — do not add rewrites or builds.

### Word/letter validation
11. Never compare raw place strings or raw letters. A rolled "Q" stored unnormalized makes
    "Queensland" fail because place keys are lowercase. Always use normalizePlaceKey() and
    normalizeRequiredLetter(). Keep requiredLetter and usedPlaceKeys lowercase in state and
    normalize persisted sessions on load. Backend dedupe/delta records use the same lowercase rules.

12. Timer GOTCHA: resetTurnTimer() must bump turnGeneration, and the timer effect must keep
    turnGeneration in its dependency array. Relying only on phase/currentPlayerIndex changes can
    leave the interval stopped and the clock stuck at 3:00.

13. Play mandate (2026-11): minSdkVersion must stay at 24. Google Play rejects new uploads with
    minSdk 23. It is set in android/variables.gradle — do not revert it to 23.

14. Dictionary load GOTCHA: normalizeDictionaryData() must be O(n). Never use bucket.includes()
    while rebuilding byFirstLetter for 356k keys — it blocks the WebView main thread and makes the
    Start game button look dead for the first few taps after launch. Derive buckets from the map.

15. Native speech GOTCHA: listeningState "stopped" fires before onResults delivers the transcript.
    Delay the "couldn't hear you" error by SPEECH_RESULT_GRACE_MS and cancel it when a real
    partialResults event arrives — otherwise every successful mic input flashes a false red error.

16. Ad banner GOTCHA: the footer and debug panel are fixed at the bottom. When the banner is shown,
    offset them by AD_BANNER_HEIGHT_PX (50) or the banner covers the nav links. Premium must remove
    the banner element entirely and reset both offsets to zero.

17. Premium state GOTCHA: use useSyncExternalStore with a server snapshot of false. Reading
    localStorage during render or in a useEffect causes hydration mismatch or lint errors.

---

## Common commands

\`\`\`bash
# Build and sync debug APK (full pipeline)
cd ~/projects/atlas-junior
npm run cap:sync
JAVA_HOME=\$(brew --prefix openjdk@21) npm run apk:debug

# Build release APK (strips debug panel — cap:sync:release is chained automatically)
JAVA_HOME=\$(brew --prefix openjdk@21) npm run apk:release

# Check backend health
curl https://atlas-junior.vercel.app/api/health

# Check leaderboard
curl https://atlas-junior.vercel.app/api/leaderboard

# Test stats write (will fail with NOPERM if token is read-only)
curl -X POST https://atlas-junior.vercel.app/api/stats \\
  -H "Content-Type: application/json" -d '{"turns":5}'

# Deploy backend changes to Vercel
cd ~/projects/atlas-junior/backend
vercel --prod

# View Vercel function logs
vercel logs --limit 30

# List Vercel env vars
vercel env ls

# Create atlas-app label (needed for support tickets)
gh label create "atlas-app" --repo sumitc/atlas-junior --color "0075ca" --description "Atlas Junior in-app feedback"
\`\`\`
`;

// ─── Server status check ──────────────────────────────────────────────────────
function checkBackendStatus() {
  try {
    const result = execSync(
      `curl -s --max-time 5 ${BACKEND_URL}/api/health`,
      { encoding: "utf8", timeout: 8000 }
    );
    const json = JSON.parse(result);
    return json.ok ? "✅ Backend is up" : "⚠️  Backend returned unexpected response";
  } catch {
    return "❌ Backend is unreachable";
  }
}

function getVercelLogs(lines = 20) {
  try {
    return execSync(
      `cd ${BACKEND_DIR} && vercel logs --limit ${lines} 2>&1`,
      { encoding: "utf8", timeout: 15000 }
    );
  } catch (e) {
    return `Error fetching logs: ${e.message}`;
  }
}

// ─── Extension registration ───────────────────────────────────────────────────
await joinSession({
  hooks: {
    onSessionStart: async () => {
      return {
        additionalContext: `
You are working on the Atlas Junior project — a Capacitor Android kids geography word game.
Key facts:
- Frontend (Next.js static export + Capacitor): ${PROJECT_DIR}
- Backend (Vercel serverless): ${BACKEND_URL}
- All game logic is local. Server is only called for leaderboard, stats, and support tickets.
- Score = savedTurns (moves excluding skips). HIGHER IS BETTER. ZREVRANGE = rank 1 = best.
- CORS must be * — Capacitor WebView origin is http://localhost.
- NEXT_PUBLIC_API_URL is baked at build time. Must rebuild APK after changing.
- Debug panel: gated by NEXT_PUBLIC_DEBUG_PANEL=true (.env.local). Keep in debug, strip for release.
- GitHub label "atlas-app" must exist in sumitc/atlas-junior for support tickets.
- Vercel token must be READ-WRITE (not read-only) for Redis writes to work.
- CSS GOTCHA: never put Tailwind pb-* on same element as app-safe-area-shell — put it on inner div.
- Capacitor GOTCHA: window.location.origin = "http://localhost" — hide URL-based features in native.
- State GOTCHA: openEndGame() must reset ALL modal state, not just result/loading.
- Redis GOTCHA: always Promise.all([INCR, EXPIRE]) — separate calls risk TTL-less keys.
- WORD CHECK GOTCHA: all place/letter checks use normalizePlaceKey()/normalizeRequiredLetter() lowercase keys; never compare raw strings.
- TIMER GOTCHA: resetTurnTimer() bumps turnGeneration — keep it in the effect deps or the clock can freeze at 3:00.
- PLAY GOTCHA: minSdkVersion must remain 24 (Google Play mandate); do not lower it back to 23.
- DICTIONARY LOAD GOTCHA: keep normalizeDictionaryData() O(n) — bucket.includes() over 356k keys freezes the UI and swallows Start taps.
- SPEECH GOTCHA: "stopped" fires before onResults — delay the red "couldn't hear you" error, cancel it on a real transcript.
- MIC MESSAGE GOTCHA: speech messages replace the timer display; always auto-clear them so the countdown returns.
- AD BANNER GOTCHA: footer/debug offsets must track AD_BANNER_HEIGHT_PX; premium removes the banner entirely.
- PREMIUM GOTCHA: useSyncExternalStore + server snapshot false — no localStorage in render/effect.
- AGP/R8 GOTCHA: never drop the Capacitor plugin/annotation `-keep` rules or the speech plugin's optimize-ProGuard patch; release mic crashes if either is lost.
Call atlas_junior_get_context for the full architecture reference including all gotchas.
`,
      };
    },
  },

  tools: [
    {
      name: "atlas_junior_get_context",
      description:
        "Returns the full Atlas Junior architecture reference — file layout, API endpoints, " +
        "Redis schema, end-game flow, score semantics, build commands, and known limitations. " +
        "Call this at the start of any Atlas Junior work.",
      parameters: { type: "object", properties: {} },
      handler: async () => ARCHITECTURE,
    },

    {
      name: "atlas_junior_server_status",
      description: "Checks whether the Atlas Junior Vercel backend is reachable and healthy.",
      parameters: { type: "object", properties: {} },
      handler: async () => checkBackendStatus(),
    },

    {
      name: "atlas_junior_read_logs",
      description: "Returns recent Vercel function logs for the Atlas Junior backend.",
      parameters: {
        type: "object",
        properties: {
          lines: {
            type: "number",
            description: "Number of recent log lines to return (default 20)",
          },
        },
      },
      handler: async (args) => getVercelLogs(args.lines ?? 20),
    },
  ],
});
