# MyDialog prototype: 5G Boosters, Games and Air Fibre

One concept prototype of the MyDialog app. Its home opens three mini programs: **5G Boosters** (earn, buy, use and share 5G boosters with Dialog Star Points), **Games** (Daily Puzzles), **Air Fibre** (one shared monthly 5G data pool for the home router and the family's Dialog lines; the owner decides how much each connection gets; **SpotFinder**, where to put the router, opens from Air Fibre's home).

It's a mobile app at heart, built as a mobile-first web app for now.

- **Frontend:** Next.js 16 (App Router, TypeScript), Tailwind CSS 4, lucide icons, Poppins; the MyDialog home, 5G Boosters and Games are static HTML/JS

- **Backend:** Supabase (Postgres, Auth, row-level security)
- **Hosting:** Vercel

## Running locally

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. Signed out, it goes to the sign-in page.

### Two modes, one deployment

Both modes start at **/**, the MyDialog home, and have every mini program. Air Fibre only opens from its tile.

**Three links to share (or print as QR codes).** Each one switches on presentation mode (sample data, no sign-in), so it works on any phone, and each view links to the other two:

| Link | View | Switch from it |
| --- | --- | --- |
| **/explore** | **Free exploration**: just the app, full screen | **Menu** → Guided flow or Presentation view |
| **/present** | **Presentation view**: the phone beside the presenter's notes, for a laptop | **Switch to** at the top of the side panel → Guided flow or Free exploration (and the same rows in **Menu**) |
| **/guide** | **Guided flow**: a fresh household, then the step-by-step tutorial | **Exit guided flow** on every card → free exploration |

Opening the site (or any page) signed out now lands in presentation mode instead of the sign-in page: on **/** the last view used in that browser, or free exploration on a phone and presentation view on a wider screen. Switching view changes the address (`/?view=explore`, `/?view=present`), so a reload or a copied link keeps it. The sign-in page is still at **/login** for testers with their own number (**Menu → Sign in with your number**). The links are `src/lib/views.ts` and `src/app/{explore,present,guide}/route.ts`.

| | Presentation mode (demo) | Functional mode |
| --- | --- | --- |
| How | **/explore**, **/present** or **/guide** (above); also the buttons on the sign-in screen | Sign in with a mobile number at **/login** |
| Sign-in | None | Any Sri Lankan (077 123 4567) or Malaysian (012-345 6789) number, code **123456** |
| Looks like | The phone, fixed in the middle of the window, with a side panel that scrolls (below the phone on a phone): **Switch to** Guided flow / Free exploration at the top, the title, a tab per product (**5G Mobile**, **Air Fibre**, **Dialog Pay**, which is empty for now) with the steps to try (the tab follows the mini program that's open), Reset demo, Preview states (incl. **View as** for Air Fibre) | Just the phone, full screen on a phone. **Menu** in the bottom bar for feedback, name and phone, presentation mode and sign-out |
| Guided flow | **/guide** (or `POST /demo` with next `/?guide=1`): a fresh demo household, the browser's demo data cleared, then a pillar chooser (5G Mobile, Air Fibre, Dialog Pay). Just the app, full screen like functional mode (no side panel or phone frame). **Exit guided flow** shrinks the card into the Menu tab to explore freely; **Menu → Guided flow** brings it back. Each tutorial dims the screen except the one thing to tap and holds other taps back; info steps have Next, and **‹ Back** returns to the previous step with the app as it was. Works on a phone (the card sits above or below the highlight) and beside the phone on a laptop. Search "GUIDED FLOW" in `public/mydialog/index.html` | Not offered |
| Data | Sample data: 5G Boosters and Games in the browser, the Air Fibre family-of-five household in a cookie | Your Supabase project |

Demo mode is also forced when Supabase isn't configured, or with `NEXT_PUBLIC_DEMO_MODE=true` (e.g. a demo-only deployment).

> **⚠️ Prototype sign-in is not secure.** No SMS is sent and the code is always 123456, so anyone can sign in as any number.
> Each number becomes an ordinary Supabase email/password account behind the scenes (`signInWithPhone` in `src/app/actions.ts`).
> Before real users, replace it with Supabase phone OTP and an SMS provider, or Dialog's own SMS gateway via Supabase's Send SMS hook.

## MyDialog home (5G Boosters, Games and Air Fibre together)

**/** is the MyDialog home, in a phone frame on a laptop, that opens four mini programs:

| Tile | What opens | Where it lives |
| --- | --- | --- |
| **5G Boosters** | Boosters, Star Points, Rewards, Community, DIA | `public/mydialog/index.html` (static) |
| **Games** | Daily Puzzles | `public/mydialog/puzzles/` (static, in a frame) |
| **Air Fibre** | This app's Home, Pool, Allocate, Household (its alerts are in the MyDialog bell) | This Next.js app, in a frame |
| **SpotFinder** | `/spot` | This Next.js app, in a frame |

The static part came from the `dialog-prototype` repo and is described in [docs/mydialog.md](docs/mydialog.md). It's served at **/** by a rewrite to `public/mydialog/index.html` (`next.config.ts`; the proxy still runs first, so signed-out visitors go to `/login`). Old `/mydialog` links redirect to `/`. ESLint skips the static files.

How Air Fibre fits in:
- **Only inside MyDialog:** Air Fibre's home is `/airfibre`. Its pages open in MyDialog's frame. Opened on their own (a typed or old link), they go to `/?open=airfibre&path=<page>`, which opens that page inside MyDialog (the script in `src/app/layout.tsx`). Sign-in, `/privacy`, `/admin`, and SpotFinder and the coverage check (public, for the QR code on the box) still open on their own.
- **Demo mode:** the tiles open `/demo?to=/airfibre` or `/demo?to=/spot`, which keeps demo mode on (and any demo household in progress). **Exit presentation mode** (`POST /demo/exit`) clears it and goes to sign-in.
- **One look:** one palette across MyDialog, 5G Boosters, Games and Air Fibre: plum `#6d1b5f` (brand), crimson `#e1195b` (actions), orange `#f37021` (warmth), gold `#ffc93c` (highlights), warm neutrals. Household members are colour-coded inside it (crimson, orange, orchid, gold, rose; Home is plum). Air Fibre's side is `src/app/globals.css`: Poppins, white cards with a soft shadow (`card`), sentence-case buttons (`btn-primary` crimson, `btn-ghost` soft plum), gradient banners with the triangle motif (`bg-banner`); MyDialog's is the "Harmony pass" block in `public/mydialog/index.html`. There's no Air Fibre tab bar: its home has 5G Boosters-style shortcuts (Pool, Allocate, Household), MyDialog's top bar carries the page title (pages don't repeat it), and Back steps back. Star Points show as a gold-to-crimson coin with a star. The Air Fibre tile is highlighted like 5G Boosters'.
- **Titles:** Air Fibre tells MyDialog which page is showing (`src/components/embed-bridge.tsx`, a `postMessage` to the same site), and MyDialog's top bar shows that page's title.
- **View as:** the side panel's **Air Fibre** row (Nadeesha, Amma, Malli, Thaththa, Nangi) switches who the demo household is seen as (`POST /demo/viewer`) and reloads the open page.
- **One persona:** the demo household is Nadeesha's family from 5G Boosters (Amma, Thaththa, Malli, Nangi) with the same numbers, and Nadeesha is 077 123 4567 in both. Member ids still follow the deck (`partner`, `kid1`…). The screenshots in `presentation/` still show the old "Partner / Kid" labels.
- **Back:** MyDialog's back button goes back through the pages opened in Air Fibre and closes it from the first one. SpotFinder's close and Done close the mini program. Closing unloads it, so SpotFinder's camera and compass switch off.
- **Reset demo** in the side panel also resets the Air Fibre demo household (`POST /demo/reset`).
- **Deep links:** `/?open=airfibre` (optionally `&path=/household`) or `?open=spot` (also `boosters`, `games` and `dia`; `/dia` goes to `?open=dia`).
- The frame allows camera, location and motion sensors for SpotFinder. Try the real room scan inside MyDialog on a phone over HTTPS.

### Signed-in testers (real data)

Where Supabase is set up, the MyDialog home works for staff on their own phones. Signed out, it sends them to sign in (number + 123456 code), then back to the MyDialog home. Signed in, 5G Boosters, Star Points and Daily Puzzles come from the database instead of the browser:

- **Rules in the database:** `supabase/migrations/20261206000000_mydialog.sql`. Each change is one function (`mydialog_buy_booster`, `mydialog_activate`, `mydialog_record_result`, `mydialog_open_chest`, `mydialog_gift`, `mydialog_thank`, `mydialog_claim_reward`) that checks the rules and answers with the new state; people can read only their own rows and can't write tables directly. The Star Points numbers are in the `settings` row `star_points` (same as `puzzle-star-points-economics.md`), so they can be changed without a deploy.
- **API:** `GET /api/mydialog` (`{mode:"demo"}`, `{mode:"real", state}` or 401) and `POST /api/mydialog/<op>` for `result`, `chest`, `buy`, `activate`, `gift`, `thank`, `claim`, and for the trial `prefs`, `feedback`, `event`. The GET also carries the viewer's Air Fibre notices (`airfibre`).
- **Test points, no charges:** each tester starts with 168 Star Points and three welcome boosters. Cash boosters are "added to the bill" but nothing is charged; they still earn 1 point per Rs 100. The side panel says so.
- **Chest draws on the server**, once per day (today's chest, or yesterday's if it was left unopened). Results and chests can't be paid twice, the 40-point monthly cap and the 100-point minimum hold, and sets under 45 s are flagged.
- **Gifts reach real colleagues:** gifting to a tester's number puts the booster in their inventory; gifting to a number that hasn't signed up yet waits for them and arrives when they first open MyDialog.
- **Still in the browser:** the presenter loop, preview states and Reset demo (hidden when signed in), and DIA.
- **Demo mode still works as before** (the `afp-demo` cookie, or no Supabase): data stays in the browser. Switching between a signed-in tester and demo on one phone clears the browser copy.

### Journeys between colleagues

Signed in, MyDialog and Air Fibre share one person and one household (`supabase/migrations/20261207000000_trial.sql`):

- **Gift a friend** lists the tester's own Air Fibre household first (owners see the masked numbers), then colleagues they've gifted with. A household line gets the booster even if it's a number the tester doesn't know.
- **The MyDialog bell** shows Air Fibre's notices (data requests, running low, renewal) next to boosters received. For an owner, a line at 80% or more of its allowance shows **Give data** (opens Allocate) and **🎁 Gift a booster**.
- **Air Fibre plans earn Star Points:** 1 point per Rs 100 of the pool's monthly price, added once per pool and topped up if the plan grows.
- **Daily Puzzles leaderboards** show the real testers who played today, instead of simulated players.
- **Usage moves every day:** when a household is opened, the days since it was last opened (up to 14) get simulated usage for each line, so "running low" and renewal notices appear during the trial. Switch it off with the `settings` row `daily_usage` (`{"enabled": false}`).

### Running the trial

- **First open:** no intro sheet for now (a guided tour of Air Fibre and 5G Boosters is planned). **Menu** (bottom bar, right) has everything about the session, so nobody has to type a URL: **Send feedback** with a mood, **Name and phone** (the name shows on leaderboards and gifts; 4G phones can't switch boosters on; 5G by default), **Switch to presentation mode** (`/demo`), the admin page for admins, the privacy notice and **Sign out**. In presentation mode the same Menu has Reset demo and **Exit presentation mode**.
- **Events:** the page records when someone opens MyDialog or a mini program (`app_open`, `mini_open`) in `trial_events`; gifts, activations and puzzles are counted from their own tables. Nothing goes to third parties.
- **Privacy:** `/privacy` says what's kept and that it's deleted when the trial ends. Linked from the Menu. Open without signing in.
- **Admin (`/admin`, laptop width):** testers with their activity, the last 14 days, all feedback, CSV exports, campaigns (Star Points or a booster to everyone or one tester), vouchers on the Rewards page (add, change, switch off) and Reset tester. Only numbers in `public.admins` get in; add one in the Supabase SQL editor:
  ```sql
  insert into public.admins (msisdn) values ('94771234567');  -- country code, no + or leading 0 (Malaysia: '60123456789')
  ```
- **Testers can't** change their own number, read anyone else's rows or write tables directly; every change goes through a function that checks the rules.

## DIA (assistant)

**One DIA for everything:** on the MyDialog home it's a bar above the bottom bar ("Ask DIA anything"); everywhere else (5G Boosters, Air Fibre) it shrinks into a round button bottom-right, and grows back into the bar on the way home. Both open the same chat, and Back returns to where you were. It hides in DIA itself, Games, SpotFinder and on Air Fibre pages with a save bar (Allocate, Pool editing, setup). It lives in `public/mydialog/index.html` (search "One DIA"):

- **Booster requests** (switch on a booster, send Amma one, will Netflix buffer, Sinhala and Tamil) are answered in the page, as before.
- **Air Fibre questions** (who's running low, how much is left, give someone N GB more, what N GB would cost, switch plan, approve or decline a request, ask for more data, renewal) go to `POST /api/dia`:
  - **Presentation mode: scripted, no AI, no API key.** `src/lib/dia/scripted.ts` answers from the demo household's real numbers.
  - **Signed in: Claude** (`src/app/api/dia/route.ts`, `claude-opus-5-5`, low effort, server-side refusal fallback), once `ANTHROPIC_API_KEY` is set on the server (Vercel → Environment Variables, **Sensitive**, never `NEXT_PUBLIC_`). Without it, DIA says it isn't switched on yet. Testers with no household are pointed to Air Fibre.

DIA never changes anything itself: for Air Fibre it prepares a **confirm card** (allocations, plan change, request decision, data request), validated against the household by `src/lib/dia/tools.ts`. Only **Confirm** applies it, through `POST /api/dia/apply`, which runs the same checks as the Air Fibre screens (`src/lib/household-writes.ts`, shared with the server actions); the open Air Fibre page then reloads to show it. Off-topic requests get `OUT_OF_SCOPE_REPLY` from `src/lib/dia/prompt.ts`. Which half answers is a keyword match (`isAF`); one Claude-powered DIA with booster tools too is still to do.

## SpotFinder (router placement)

A working prototype of the *AirFiber SpotFinder* PRD: find the best place for the Air Fibre router. It works without signing in, as it would from a QR code on the box. Three paths, picked by the link (`/spot?flow=…`):

| Path | Opens from | Steps |
|---|---|---|
| **Upgrade** (`upgrade`): Dialog 4G Home Broadband customers moving to 5G | The **Upgrade to 5G Air Fibre** banner on the MyDialog home | Intro with today's 4G service and 5G at their address → confirm the home (address from the account) and floor → scan → best spots → **Request my upgrade** (same account and number, router delivered, 4G router collected) → when it arrives, plug in and check |
| **New** (`new`): new to Dialog | The coverage check (`/check`), or the first screen | Pin the home and floor, with 5G at that address → scan → best spots → **Order Air Fibre** → when it arrives, plug in and check |
| **Slow speeds** (`fix`): Air Fibre customers | The Air Fibre home card **Slow speeds? Find the best spot for your router** | Their router's signal now (demo: Marginal, on the floor behind a wall) and floor, plus **5G towers near you**: it asks for location (in the app first, then the browser's prompt; straight away if already allowed) and shows a map with you as a blue dot and the demo towers around you, the best one marked and joined by a dashed line. Without location it shows the registered address → scan → best spots → **I've moved it to #1** → signal after the move |

`/spot` with no flow asks "Do you have Dialog 4G Home Broadband today?" and branches to Upgrade or New. The demo account address and router room are constants at the top of `src/app/spot/spot-finder.tsx`; nothing is ordered.

The tower doesn't have its own screen any more: it's worked out from the home pin, and the scan screen says which way it is and which room to start in ("Your best tower is 1.2 km to the west… start in a room on the west side, ideally with a window facing west").

**The steps:**
1. **Your home.** Live map (OpenStreetMap) with the phone's GPS (new) or the account address (upgrade), a draggable pin, a floor picker and the 5G verdict for that address. The towers are ranked by *predicted* signal, not distance, behind the scenes.
2. **Scan your room.** Stand in the middle and turn slowly all the way round with the camera on. A ring fills in as you turn, with the tower marked on it. Everything is processed on the phone (`src/app/spot/room-scan.ts`):
   - **compass heading + brightness** of each direction finds bright openings (windows and doorways in daylight)
   - **on-device object recognition** (TensorFlow.js COCO-SSD; the ~5 MB model downloads from Google's TF model storage on first use, and no images are uploaded) finds TVs, sofas and tables, where sockets are likely, and fridges and ovens, which are metal and block signal
   - `src/lib/spotfinder/suggest.ts` turns that into **up to 3 suggested spots**, in this order: windows facing the tower, then socket-friendly spots, then other windows. It also produces cautions ("Keep the router away from the fridge", "too dark", "only part of the room scanned"). Each card has one-tap checks ("Is this a window?", "Socket within reach?") and shows its predicted class.
   - **Add a spot yourself** keeps the manual mode (PRD Tier C) as a fallback.
   - Phones without a compass or camera get a **sample scan**: a scripted sweep with a typical living room laid out around the tower.
3. **Your best spots.** The top 2–3, ranked with the PRD's scoring, each with class (Excellent / Good / Marginal / Not viable), confidence %, plain reasons and a trade-off. If nothing reaches Good, it says so and lists alternatives.
4. **Install check.** A simulated live signal reading (no real router), a "weaker than predicted → try spot #2" path, and placement feedback.

**Pre-sale check** (`/check`, e.g. from the QR code on the box; no longer linked from sign-in): drop a pin and get Likely / Possible / Unlikely with a reason, then **Find the best spot inside** opens the New path.

**What's real:**
- GPS, compass (DeviceOrientation) and camera, all needing HTTPS. iPhone asks for motion permission when you tap "Turn on compass".
- The signal engine in `src/lib/spotfinder/`: Vincenty geodesics, free-space path loss, Fresnel clearance with earth bulge (k = 4/3), Deygout multiple knife-edge diffraction (ITU-R P.526), foliage loss (ITU-R P.833 style, worse in monsoon months), building-entry loss, sector antenna pattern, interference-based SINR, and confidence = P(Good or better).
- `npm test` checks the engine against the PRD's worked numbers (Fresnel 4.63 / 6.55 / 10.35 m, FSPL 109.34 dB, bulge 0.37 m, RSRP −59.5 dBm) and the standard Vincenty reference.

**What's demo data:**
- Towers and the obstacles between home and tower are generated around the pinned home in `scenarios.ts`, shaped like the PRD's tower fields, so a real site list can replace them.
- The app always uses *My location* (generated around the pin). The fixed places for the PRD edge cases stay in `scenarios.ts` for the tests: Nugegoda suburban (best ≠ nearest), Colombo 03 high-rise, Ratnapura monsoon trees, Kandy hill country, and a remote valley with no good spot.
- The ML residual model, the label pipeline and real router readings aren't built. The install step is simulated.

## Branding

Put the official Dialog logo at `public/brand/dialog-logo.svg` (or `.png`) and the sign-in screen uses it automatically. Use the brand team's file rather than a redrawn one.

## Project layout

```
src/
  app/                 Routes: / (MyDialog home, static, see below), /airfibre (Air Fibre home), /build (Pool), /allocate, /household,
                       /spot, /check, /login, /welcome, /demo (GET: open in demo mode, used by MyDialog's Menu; POST: the sign-in page's Presentation mode, a fresh demo household), /demo/reset, /demo/viewer, /demo/exit,
                       /explore, /present, /guide (the shareable links to MyDialog's three views),
                       /admin (trial runner, admins only), /privacy, /signout
  components/          UI pieces (pool ring, headers, embed bridge to MyDialog)
  lib/
    data.ts            Data access layer: picks the demo or Supabase repo
    repo/              demo.ts (cookie) and supabase.ts behind one interface
    demo-data.ts       Demo household, price tiers, packages
    supabase/          Browser + server Supabase clients
  app/api/mydialog/    MyDialog data for signed-in testers (state + one POST per action)
  proxy.ts             Refreshes the Supabase session; signed-out people land in demo mode (/demo?to=<page>)
public/mydialog/       MyDialog home, 5G Boosters and Games (static HTML/JS, see docs/mydialog.md)
docs/                  mydialog.md, puzzle-star-points-economics.md
supabase/
  migrations/          Database schema + security rules
  seed.sql             Price tiers and packages (PLACEHOLDER prices)
```

## Data model

| Table | What it holds |
| --- | --- |
| `profiles` | One per signed-up user (created automatically) |
| `households` | A home, owned by one profile |
| `household_members` | The router (`kind = home`) and each mobile line (`kind = line`), with role owner/member |
| `pools` | The data pool bought for a billing cycle (one active per household) |
| `allocations` | GB per member per pool. **The database rejects totals above the pool size** |
| `usage_events` | Simulated usage (there is no live network feed in this prototype) |
| `price_tiers`, `packages`, `settings` | Catalogue: slider stops, presets, extra-line price |
| `member_balances` (view) | Allocated vs used per member for the active pool |

Security rules: members can read their own household; only the owner can change members, pools and allocations. Everyone can read the catalogue.

## Connecting Supabase

1. Create a project at <https://supabase.com/dashboard>.
2. Link it and push the schema (the Supabase CLI is installed as a dev dependency):
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push --remote --include-seed
   ```
   No CLI? Paste `supabase/migrations/*.sql` and then `supabase/seed.sql` into the dashboard's SQL editor instead.
3. Copy `.env.example` to `.env.local` and fill in the URL and publishable key from **Project Settings → API**.
4. For prototype sign-in: **Authentication → Sign In / Providers → Email**: keep it enabled and switch **off "Confirm email"**.
   (Accounts use made-up addresses, so confirmation emails would bounce.) Phone and SMS providers are not needed.
5. **Authentication → URL Configuration:** Site URL = your Vercel URL; redirect URLs `http://localhost:3000/**` and `https://*.vercel.app/**`.

New migrations: `npx supabase db push --remote` (dry run first with `--dry-run`).

## Deploying to Vercel

1. Push this repo to GitHub.
2. In Vercel, **Add New → Project**, import the repo (framework is detected automatically).
3. Add the two `NEXT_PUBLIC_SUPABASE_*` environment variables, then deploy.
4. **Settings → Functions → Region:** pick the region of your Supabase project (this one is in Tokyo, so `hnd1`).
   Every page talks to the database, so keeping them together is the biggest speed win.

Every push to `main` then deploys automatically.

## Status

- [x] Scaffold, brand theme, app shell, home screen on demo data
- [x] Database schema and security rules
- [x] Build your pool: packages, slider with stops, live price, add/remove lines
- [x] Allocate: slider + stepper per connection, stacked bar, can't exceed the pool
- [x] Household (owner): approve/decline data requests, remove lines, cancel invites
- [x] Household (member): own allowance, request more data, accept/decline invite; owner-only screens are locked
- [x] Schema: `data_requests`, `respond_to_data_request()` and `respond_to_invite()` (tested on local Postgres)
- [x] Prototype phone sign-in (fixed code, LK + MY numbers), presentation mode, onboarding (create a household or accept an invite), sign-out
- [x] All screens read and write Supabase; demo mode kept for presenting
- [x] Schema: `create_household()`, `save_plan()`, `save_allocations()`, `my_invites()`, `simulate_usage()`
- [x] One database round trip per page (`my_household()`), cached price list, instant tab feedback
- [x] Pool tab shows your current plan; changing it shows before → after. Setup flow only on first run
- [x] Demo "view as" bar on every screen; members only see the Home and Household tabs
- [x] Welcome screen: accept an invite, or choose between joining a family's household and starting one
- [x] Notifications (bell): requests, low data, unallocated GB, invites, request outcomes, renewal
- [x] One DIA button and chat for boosters and Air Fibre; Air Fibre answers scripted in presentation mode, Claude when signed in (needs an API key)
- [x] SpotFinder: guided router placement with live GPS, compass and camera, PRD signal engine, ranking, install check; plus a pre-sale address check
- [x] SpotFinder room scan: on-device brightness + object recognition suggests spots automatically, with one-tap checks
- [x] Allocate: Save bar only appears with changes; saving stays on the page with a “saved” banner
- [x] MyDialog home: 5G Boosters and Games (static) plus Air Fibre and SpotFinder as mini programs, one reset
- [x] One prototype: MyDialog at /, presentation mode (demo + side panel) and functional mode (sign-in), Air Fibre only inside MyDialog and in MyDialog's design
- [x] MyDialog for signed-in testers: boosters, Star Points, puzzle chests, gifts and vouchers saved in Supabase
- [x] Journeys between colleagues: gift to household lines, Air Fibre notices in the MyDialog bell, Star Points for Air Fibre plans, real puzzle leaderboards, daily simulated usage
- [x] Staff trial: phone type, feedback, events, privacy notice, admin page with campaigns, vouchers, reset and CSV exports
- [ ] One Claude-powered DIA for both halves (booster tools too, instead of the keyword split)
- [ ] Error monitoring for the trial
- [ ] Real phone OTP (SMS provider or Dialog SMS gateway) instead of the fixed 123456 code
- [ ] Real usage feed from the network (currently simulated)
- [ ] Sinhala and Tamil (Air Fibre is English only; MyDialog's Sinhala and Tamil need native review)

In presentation mode, **Reset demo** in the side panel (or "Reset demo data" at the bottom of the Air Fibre home) restores the sample data.

### Open questions (placeholders used for now)

- Pricing: pool tiers and the LKR 290 per-line add-on are made up.
- Can unallocated GB be used by anyone, or is it held back?
- Does a smaller pool apply mid-cycle or from the next cycle? (The demo applies it immediately.)
- What happens when a connection uses up its allocation: pause, borrow from the pool, or ask the owner?
- Approving a request only uses unallocated GB. Should the owner be able to take it from someone else (e.g. Home) in one step?
- Should members see each other's usage, or only their own? (Currently: everyone's usage, but only their own number.)
