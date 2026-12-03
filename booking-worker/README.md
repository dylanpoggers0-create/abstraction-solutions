# Booking backend (Cloudflare Worker)

The booking form on `consult.html#book` talks only to this Worker. It does every outside call so the site can keep its
strict CSP and no key ever reaches a browser:

| Route | What it does |
|---|---|
| `GET /api/health` | Lets the page know booking works (until it answers, the page keeps the email link) |
| `GET /api/places?q=` | Address suggestions (Google Places Autocomplete, US only) |
| `GET /api/place?id=` or `?q=` | Finds the address, says if it's in the Memphis (50 mi) or Gainesville (40 mi) area, returns a signed satellite link |
| `GET /api/satellite?...&sig=` | The satellite picture (Google Static Maps), only for signed, 1-hour links |
| `POST /api/availability` | Checks Dylan's calendar (freebusy) and returns 3 to 5 nearby open times if the slot is taken or not allowed |
| `POST /api/book` | Checks everything again, makes a Zoom meeting if needed, re-checks freebusy, creates the event and emails the invite |

Rules live in `src/rules.js`: 1-hour meetings, weekdays 8:00 to 10:30 AM and weekends 3:00 to 4:00 PM Central (starts every
30 minutes), at least 24 hours ahead, up to 28 days out. Area centres: Memphis 35.1495, -90.0490 (downtown, near City Hall)
and Gainesville 29.6516, -82.3248 (downtown).

Protection: CORS only for the site, Cloudflare rate limits (with a built-in fallback), a hidden honeypot field, a 4-second
"too fast to be a person" check, server-side validation of every field, the place and the in-area decision recomputed on
the server, and freebusy checked again right before the event is created.

## Try it locally (no accounts needed)

```
cd booking-worker
npm test                 # 51 checks against fake Google and Zoom services
npm run dev              # opens the site + fake backend on http://localhost:8787/consult.html#book
```

`npm run dev` uses fake services (`test/fakes.mjs`): addresses with "Germantown", "Southaven", "Gainesville" or "Nashville"
work, weekday 9:00 AM slots show as busy, and bookings go to a fake calendar. Nothing real is called.

## Setup checklist (Dylan)

Do these yourself. Never paste a secret into a chat, an issue or a file in this repo: secrets go only into Cloudflare with
`npx wrangler secret put NAME`, which asks for the value privately.

**Stop and decide before anything that asks for a card:** Google Maps Platform needs a billing account (step 1), and a
1-hour Zoom meeting needs a paid Zoom plan (step 3).

1. **Google Cloud project and Maps key**
   1. At console.cloud.google.com, create a project (for example "abstraction-booking").
   2. Maps Platform requires a **billing account** before its APIs work, even inside the free monthly usage. That needs a
      card: stop here and decide. Free caps today are 10,000 calls a month each for Autocomplete requests, Geocoding,
      Place Details Essentials and Static Maps (autocomplete sessions are unlimited). A booking form uses a tiny share of
      that, but set quotas so a surprise can't cost money: APIs & Services > each API > Quotas, cap requests per day
      (for example 300 per API).
   3. Enable: **Places API (New)**, **Geocoding API**, **Maps Static API**, and **Google Calendar API**.
   4. Credentials > Create credentials > API key. Restrict it to those three Maps APIs (API restrictions). Don't add a
      website restriction: the key is only used by the Worker, never in a browser, and Workers have no fixed IP.
      This is `GOOGLE_MAPS_KEY`.
2. **Calendar access for dylanpoggers0@gmail.com** (OAuth refresh token; a service account can't send invites from a
   personal Gmail calendar)
   1. APIs & Services > OAuth consent screen: External, app name "Abstraction Solutions booking", your email.
      Add scopes `https://www.googleapis.com/auth/calendar.events` and `https://www.googleapis.com/auth/calendar.freebusy`.
   2. **Publish the app** ("In production"). In "Testing" mode Google expires refresh tokens after 7 days and booking would
      stop. As the only user, you'll see an "unverified app" warning once when you sign in; that's expected for personal use.
   3. Credentials > Create credentials > OAuth client ID > Web application. Authorized redirect URI:
      `https://developers.google.com/oauthplayground`. Copy the client ID and secret (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`).
   4. Open https://developers.google.com/oauthplayground, click the gear, tick "Use your own OAuth credentials", paste them.
      In step 1 type the two scopes above, Authorize APIs, sign in as dylanpoggers0@gmail.com, then "Exchange authorization
      code for tokens". Copy the **refresh token** (`GOOGLE_REFRESH_TOKEN`). Close the tab.
3. **Zoom Server-to-Server OAuth app** (only for Zoom meetings)
   1. marketplace.zoom.us > Develop > Build App > **Server-to-Server OAuth**, on the Zoom account that should host.
   2. Scope: `meeting:write:meeting:admin` (on older apps, `meeting:write:admin`). Activate the app.
   3. Copy Account ID, Client ID, Client Secret (`ZOOM_ACCOUNT_ID`, `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET`).
   4. **Plan:** the API works on a free Basic account, but Basic meetings with 2 or more people end at **40 minutes**.
      The consultations are 1 hour, so either upgrade to Pro (paid: decide first) or accept the 40-minute cut-off.
4. **Environment variables** (Cloudflare dashboard > Workers > abstraction-booking > Settings > Variables, or the commands below)

   | Name | Kind | Value |
   |---|---|---|
   | `GOOGLE_MAPS_KEY` | secret | step 1.4 |
   | `GOOGLE_CLIENT_ID` | secret | step 2.3 |
   | `GOOGLE_CLIENT_SECRET` | secret | step 2.3 |
   | `GOOGLE_REFRESH_TOKEN` | secret | step 2.4 |
   | `ZOOM_ACCOUNT_ID` | secret | step 3.3 |
   | `ZOOM_CLIENT_ID` | secret | step 3.3 |
   | `ZOOM_CLIENT_SECRET` | secret | step 3.3 |
   | `SIGNING_SECRET` | secret | 32+ random characters you make on your computer, e.g. `openssl rand -base64 32` (signs the satellite links) |
   | `ALLOWED_ORIGINS` | plain (wrangler.toml) | already `https://abstraction-solutions.com,https://www.abstraction-solutions.com` |
   | `CALENDAR_ID` | plain (wrangler.toml) | `primary` (the calendar of the account that made the refresh token) |
5. **Deploy**
   1. Make a free Cloudflare account (no card needed for Workers Free).
   2. On your computer, with Node 20+: `cd booking-worker && npx wrangler@4 login && npx wrangler@4 deploy`.
      The first deploy prints the Worker's address, like `https://abstraction-booking.<your-subdomain>.workers.dev`.
      If it refuses the `[[ratelimits]]` blocks on your plan, delete them from wrangler.toml and deploy again: the Worker
      then uses its built-in per-minute counter.
   3. Add each secret: `npx wrangler@4 secret put GOOGLE_MAPS_KEY` (and so on for each row marked secret).
   4. Check: open `https://abstraction-booking.<your-subdomain>.workers.dev/api/health` in a browser. It should say
      `Forbidden` (a browser address bar sends no Origin; that's the CORS lock working).
   5. Point the site at it, from the repo root: `python3 tools/set_booking_api.py https://abstraction-booking.<your-subdomain>.workers.dev`
      (updates consult.html's CSP and the form together), then `python3 tools/check_site.py`, commit and push.
   6. Book a test slot on the live site with your own email, check the event and invite, then delete the test event.
6. **Costs**
   - **Cloudflare Workers Free:** 100,000 requests a day and 10 ms of CPU per request (this Worker mostly waits on Google and
     Zoom, which doesn't count). Over the daily limit, requests fail until the next day; nothing is charged.
   - **Google Maps Platform:** billing account required; usage beyond the free caps is charged per 1,000 calls. The daily
     quotas from step 1.2 keep usage inside the free caps.
   - **Google Calendar API:** free.
   - **Zoom:** free Basic works with the 40-minute limit; 1-hour meetings need a paid plan.

Until steps 1 to 5 are done the live page simply keeps showing the "Request a free consultation" email link.
