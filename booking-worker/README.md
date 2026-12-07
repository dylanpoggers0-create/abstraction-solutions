# Booking backend (Cloudflare Worker)

The booking form on `consult.html#book` talks only to this Worker. It does every outside call so the site can keep its
strict CSP and no key ever reaches a browser:

| Route | What it does |
|---|---|
| `GET /api/health` | Lets the page know booking works (until it answers, the page keeps the email link). Says whether Maps is on |
| `GET /api/places?q=` | Address suggestions (Google Places Autocomplete, US only); empty when Maps is off |
| `GET /api/place?id=` or `?q=` | Finds the address, says if it's in the Memphis (50 mi) or Gainesville (40 mi) area, returns a signed satellite link |
| `GET /api/satellite?...&sig=` | The satellite picture (Google Static Maps), only for signed, 1-hour links |
| `POST /api/availability` | Checks Dylan's calendar (freebusy) and returns 3 to 5 nearby open times if the slot is taken or not allowed |
| `POST /api/book` | Checks everything again, re-checks freebusy, creates the event (Google Meet link for remote meetings), then has the confirmation emails sent |

Rules live in `src/rules.js`: 1-hour meetings, weekdays 8:00 to 10:30 AM and weekends 3:00 to 4:00 PM Central (starts every
30 minutes), at least 12 hours ahead, up to 28 days out. In person within about 50 miles of Memphis (35.1495, -90.0490)
or 40 miles of Gainesville (29.6516, -82.3248); everywhere else is Google Meet.

**Google Meet:** the event is created with `conferenceData.createRequest` (`hangoutsMeet`) and `conferenceDataVersion=1`,
so Calendar makes the Meet link itself. The link is in the event, the invite (`sendUpdates=all`), the confirmation screen
and the emails. No Zoom account or keys.

**Without a Maps key** (no billing card on Google Cloud) booking still works: no address suggestions or satellite picture;
the visitor types an address or city and answers "Are you in the Memphis or Gainesville area?", and that answer chooses in
person or Google Meet.

**Emails:** after the event is created, the Worker calls the quote engine's `POST /booking/notify` (on Render, which
already sends the site's emails through Resend). It emails the visitor a confirmation (day, date, time in CT, in person
or the Meet link, what happens next, phone and email to reschedule) and Dylan a "New consultation booked" note with every
field and a link to the event. The call carries a shared secret. If it fails, the booking still stands and the failure
is logged.

**No double bookings:** each filled-in form has a request id; the event's id is made from it, so a retry (say, after a
dropped connection) finds the same event instead of making a second one, and sends no second email. Freebusy is checked
again right before the event is created.

Protection: CORS only for the site, Cloudflare rate limits (with a built-in fallback), a hidden honeypot field, a 4-second
"too fast to be a person" check, server-side validation of every field, and the place and in-area decision recomputed on
the server when Maps is on.

## Try it locally (no accounts needed)

```
cd booking-worker
npm test                 # 60 checks against fake Google services and a fake email endpoint
npm run dev              # opens the site + fake backend on http://localhost:8787/consult.html#book
```

`npm run dev` uses fake services (`test/fakes.mjs`): addresses with "Germantown", "Southaven", "Gainesville" or "Nashville"
work, weekday 9:00 AM slots show as busy, and bookings go to a fake calendar. Nothing real is called.

## Going live (Dylan at the terminal; Claude runs the commands)

Never paste a secret into a chat, an issue or a file in this repo: secrets go into Cloudflare with
`npx wrangler secret put NAME` (it asks for the value privately) and into Render's dashboard.

1. **Google Cloud project** (console.cloud.google.com): create one, enable **Google Calendar API**.
   - Maps is optional. It needs a billing account (a card): stop and decide. If you add it, also enable **Places API
     (New)**, **Geocoding API** and **Maps Static API**, make an API key restricted to those three, and cap each one's
     requests per day (for example 300) under Quotas. That key is `GOOGLE_MAPS_KEY`. Skip all of this to use the fallback.
2. **Calendar access for dylanpoggers0@gmail.com**
   1. OAuth consent screen: External, app name "Abstraction Solutions booking". Scopes:
      `https://www.googleapis.com/auth/calendar.events` and `https://www.googleapis.com/auth/calendar.freebusy`.
   2. **Publish the app ("In production").** In Testing mode Google expires refresh tokens after 7 days. As the only user
      you'll see an "unverified app" warning once; that's expected.
   3. Credentials > OAuth client ID > Desktop app. Its ID and secret are `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.
   4. Get the refresh token with `node tools/google-refresh-token.mjs` (scopes above, `access_type=offline`,
      `prompt=consent`); it pipes the token straight into `npx wrangler secret put GOOGLE_REFRESH_TOKEN` without printing it.
3. **Deploy:** `npx wrangler@4 login` (approve in the browser), then `npx wrangler@4 deploy`. It prints the address, like
   `https://abstraction-booking.<subdomain>.workers.dev`. If your plan refuses the `[[ratelimits]]` blocks, remove them and
   deploy again; the built-in counter takes over.
4. **Secrets on the Worker** (`npx wrangler@4 secret put NAME` for each):

   | Name | What |
   |---|---|
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | step 2.3 |
   | `GOOGLE_REFRESH_TOKEN` | step 2.4 (piped in, never shown) |
   | `GOOGLE_MAPS_KEY` | optional, step 1 |
   | `SIGNING_SECRET` | 32+ random characters, e.g. from `openssl rand -base64 32` (signs the satellite links) |
   | `NOTIFY_URL` | `https://abstraction-quote-engine.onrender.com/booking/notify` |
   | `NOTIFY_SECRET` | 32+ random characters; the **same** value goes on Render as `BOOKING_NOTIFY_SECRET` |

   `ALLOWED_ORIGINS` and `CALENDAR_ID` are already in wrangler.toml.
5. **Render** (quote engine > Environment): add `BOOKING_NOTIFY_SECRET` (same value as `NOTIFY_SECRET`). `RESEND_API_KEY`
   and `BUSINESS_ADDRESS` are already there.
6. **Point the site at it** from the repo root: `python3 tools/set_booking_api.py https://abstraction-booking.<subdomain>.workers.dev`
   (adds it to consult.html's CSP connect-src and img-src and the form's data-api together), then
   `python3 tools/check_site.py`, commit and push.
7. **Test end to end** on the live site with your own email: one Memphis address (in person) and one out-of-area address
   (Meet link). Check both events, the invites and the two emails each, then delete the test events. A slot under 12 hours
   away and one outside the windows must be refused.

**Costs:** Cloudflare Workers Free (100,000 requests a day, no card), Google Calendar API free, Google Meet links free with
the Google account, emails through the quote engine's existing Resend sender. Maps only if you choose to add billing.

Until these steps are done the live page keeps showing the "Book a free consultation" email link.
