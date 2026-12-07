// Tests for the booking Worker, run with: node test/booking.test.mjs
// Uses fake Google services and a fake email endpoint (test/fakes.mjs); nothing touches the network or a real calendar.
import worker from '../src/index.js';
import { makeFakes, TEST_ENV } from './fakes.mjs';
import { centralToUtcMs, centralParts, candidateStarts, isAllowedStart, areaFor, milesBetween, AREAS } from '../src/rules.js';

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const SITE = 'https://abstraction-solutions.com';
const W = 'https://abstraction-booking.example.workers.dev';

function setup(extra = {}) {
    const state = {};
    globalThis.fetch = makeFakes(state);
    const env = { ...TEST_ENV, ...extra };
    const call = async (path, { method = 'GET', body, origin = SITE, headers = {} } = {}) => {
        const h = { ...headers }; if (origin) h.origin = origin; if (body !== undefined) h['content-type'] = 'application/json';
        const req = new Request(W + path, { method, headers: h, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) });
        const waits = [];
        const r = await worker.fetch(req, env, { waitUntil: (p) => waits.push(p) });
        await Promise.all(waits);
        const ct = r.headers.get('content-type') || '';
        return { status: r.status, headers: r.headers, data: ct.includes('json') ? await r.json() : await r.text() };
    };
    return { state, env, call };
}

// pick real future slots (the Worker uses the real clock)
const now = Date.now();
const slots = candidateStarts(now, now + 20 * 86400000, now);
const weekday = slots.filter(s => centralParts(s).weekday >= 1 && centralParts(s).weekday <= 5 && centralParts(s).time === '09:00')[1];
const weekdayISO = new Date(weekday).toISOString();
const wc = centralParts(weekday);
const base = { name: 'Sam Tester', email: 'sam@example.com', org: 'Sam\'s Bakery', need: 'Help answering order emails', confirmedPlace: true, website: '' };

// ---------- rules ----------
ok(new Date(centralToUtcMs('2026-12-10', '09:00')).toISOString() === '2026-12-10T15:00:00.000Z', '9:00 AM CT in December is 15:00 UTC (standard time)');
ok(new Date(centralToUtcMs('2027-03-15', '09:00')).toISOString() === '2027-03-15T14:00:00.000Z', '9:00 AM CT after the March change is 14:00 UTC (daylight time)');
ok(isAllowedStart(centralToUtcMs('2027-01-09', '15:00'), centralToUtcMs('2027-01-01', '08:00')) && !isAllowedStart(centralToUtcMs('2027-01-09', '10:00'), centralToUtcMs('2027-01-01', '08:00')), 'Saturday: 3 PM is allowed, 10 AM is not');
ok(isAllowedStart(centralToUtcMs('2027-01-11', '10:30'), centralToUtcMs('2027-01-01', '08:00')) && !isAllowedStart(centralToUtcMs('2027-01-11', '11:00'), centralToUtcMs('2027-01-01', '08:00')), 'Monday: 10:30 AM is the last start, 11 AM is not allowed');
ok(!isAllowedStart(centralToUtcMs('2027-01-12', '09:00'), centralToUtcMs('2027-01-11', '22:00')), 'less than 12 hours away is not allowed');
ok(isAllowedStart(centralToUtcMs('2027-01-12', '09:00'), centralToUtcMs('2027-01-11', '20:00')), 'the evening before (13 hours away) is allowed');
ok(!isAllowedStart(centralToUtcMs('2027-01-11', '09:15'), centralToUtcMs('2027-01-01', '08:00')), 'off the half hour is not allowed');
ok(areaFor(35.0868, -89.8101).name === 'Memphis' && areaFor(34.9739, -90.0090).name === 'Memphis', 'Germantown and Southaven, MS are in the Memphis area');
ok(areaFor(29.6519, -82.3229).name === 'Gainesville' && areaFor(36.1612, -86.7757) === null, 'Gainesville is in range; Nashville is outside both');
ok(Math.abs(milesBetween(AREAS[0], { lat: 35.73, lng: -90.05 }) - 40) < 1.5, 'distance math: about 40 miles north of Memphis measures as about 40 miles');

(async () => {
    // ---------- who may call ----------
    let { call, state } = setup();
    ok((await call('/api/health', { origin: 'https://evil.example' })).status === 403, 'another website is refused');
    ok((await call('/api/health', { origin: null })).status === 403, 'a request with no Origin is refused');
    let r = await call('/api/health', { method: 'OPTIONS' });
    ok(r.status === 204 && r.headers.get('access-control-allow-origin') === SITE, 'the site gets CORS approval for its own origin only');

    // ---------- addresses ----------
    r = await call('/api/places?q=Germantown&session=abc');
    ok(r.status === 200 && r.data.suggestions.length >= 1 && r.data.suggestions[0].id, 'address suggestions come back');
    r = await call('/api/place?id=place_memphis_germantown_0001&session=abc');
    ok(r.status === 200 && r.data.place.inArea && r.data.place.area === 'Memphis', 'a Germantown address is in the Memphis area');
    const sat = r.data.place.satellite;
    ok(sat.startsWith(W + '/api/satellite?') && !sat.includes('test-maps-key'), 'the satellite link points at this backend and carries no Google key');
    let img = await call(sat.slice(W.length), { origin: null });
    ok(img.status === 200 && img.headers.get('content-type').startsWith('image/'), 'the signed satellite link returns a picture');
    img = await call(sat.slice(W.length).replace(/sig=[^&]+/, 'sig=forged'), { origin: null });
    ok(img.status === 404, 'a forged satellite link is refused (no free map proxy)');
    img = await call('/api/satellite?lat=35.000000&lng=-90.000000&exp=1000000000&sig=x', { origin: null });
    ok(img.status === 404, 'an expired satellite link is refused');
    r = await call('/api/place?id=place_nashville_broadway_0003');
    ok(r.status === 200 && r.data.place.inArea === false, 'a Nashville address is outside the in-person areas');
    r = await call('/api/place?q=' + encodeURIComponent('200 E University Ave, Gainesville'));
    ok(r.status === 200 && r.data.place.area === 'Gainesville', 'a typed address (no suggestion picked) is geocoded too');

    // ---------- availability ----------
    r = await call('/api/availability', { method: 'POST', body: { date: wc.date, time: wc.time } });
    ok(r.status === 200 && r.data.allowed && r.data.free && r.data.suggestions.length === 0, 'a free, allowed weekday slot is offered');
    state.busy.push({ start: new Date(weekday - 30 * 60000).toISOString(), end: new Date(weekday + 60 * 60000).toISOString() });
    r = await call('/api/availability', { method: 'POST', body: { date: wc.date, time: wc.time } });
    const sug = r.data.suggestions || [];
    ok(r.data.free === false && sug.length >= 3 && sug.length <= 5, `a busy slot returns 3 to 5 nearby open times (${sug.length})`);
    ok(sug.every(s => isAllowedStart(Date.parse(s.start), Date.now()) && !(Date.parse(s.start) < weekday + 3600000 && Date.parse(s.start) + 3600000 > weekday - 1800000)), '...each allowed and clear of the busy block');
    ok(sug.every(s => / CT$/.test(s.central)), '...each labelled in Central time');
    r = await call('/api/availability', { method: 'POST', body: { date: wc.date, time: '13:00' } });
    ok(r.data.allowed === false && r.data.suggestions.length >= 3, 'a time outside the booking windows returns suggestions instead');
    state.busy.length = 0;

    // ---------- booking ----------
    ({ call, state } = setup());
    r = await call('/api/book', { method: 'POST', body: { ...base, address: '2290 S Germantown Rd, Germantown, TN', placeId: 'place_memphis_germantown_0001', mode: 'in_person', start: weekdayISO } });
    const ev = state.events[0];
    ok(r.status === 200 && r.data.booked && r.data.mode === 'in_person' && !r.data.joinUrl, 'an in-area, free slot books in person');
    ok(ev && ev._sendUpdates === 'all' && ev.attendees[0].email === 'sam@example.com', '...the event invites the visitor (sendUpdates=all)');
    ok(ev && ev.location.includes('Germantown') && ev.start.timeZone === 'America/Chicago' && ev.summary.includes("Sam's Bakery"), '...with the address, the time zone and a clear title');
    ok(ev && ev.description.includes('Help answering order emails') && ev.description.includes('In person'), '...and the notes and meeting type in the description');
    ok(!ev.conferenceData && !r.data.joinUrl, '...and no Meet link is made for an in-person visit');
    ok(state.notified.length === 1 && state.notified[0].secret === 'test-notify-secret-0123456789' && state.notified[0].body.email === 'sam@example.com' && state.notified[0].body.mode === 'in_person', '...and the emails are asked for once, with the shared secret, after the event exists');
    const fb = state.calls.filter(c => c.path === '/calendar/v3/freeBusy').length;
    ok(fb >= 1 && state.calls.findIndex(c => c.path === '/calendar/v3/freeBusy') < state.calls.findIndex(c => c.method === 'POST' && c.path.startsWith('/calendar/v3/calendars/')), '...after a freebusy re-check');
    r = await call('/api/book', { method: 'POST', body: { ...base, email: 'two@example.com', address: '2290 S Germantown Rd', placeId: 'place_memphis_germantown_0001', mode: 'in_person', start: weekdayISO } });
    ok(r.status === 409 && r.data.reason === 'taken' && r.data.suggestions.length >= 3 && state.events.length === 1, 'a second person asking for the same slot gets suggestions, not a double booking');

    ({ call, state } = setup());
    r = await call('/api/book', { method: 'POST', body: { ...base, address: '2290 S Germantown Rd', placeId: 'place_memphis_germantown_0001', mode: 'meet', start: weekdayISO } });
    ok(r.status === 200 && r.data.mode === 'meet' && /^https:\/\/meet\.google\.com\//.test(r.data.joinUrl), 'an in-area visitor can still choose Google Meet: the reply has the Meet link');
    ok(state.events[0]._conferenceVersion === '1' && state.events[0].conferenceData.createRequest.conferenceSolutionKey.type === 'hangoutsMeet' && state.events[0].conferenceData.createRequest.requestId, '...Calendar is asked for a Meet link (hangoutsMeet, a request id, conferenceDataVersion=1)');
    ok(!state.calls.some(c => /zoom/.test(c.host)), '...and nothing calls Zoom');
    ok(state.notified[0].body.joinUrl === r.data.joinUrl, '...and the email gets the same Meet link');

    ({ call, state } = setup());
    r = await call('/api/book', { method: 'POST', body: { ...base, address: '1 Broadway, Nashville, TN', placeId: 'place_nashville_broadway_0003', mode: 'in_person', note: 'Could you come in person?', start: weekdayISO } });
    ok(r.status === 200 && r.data.mode === 'meet' && r.data.joinUrl && state.events[0].description.includes('Could you come in person?'), 'outside both areas: always Google Meet, even if the form asks for in person (the note is kept)');

    ({ call, state } = setup());
    state.calendarFail = true;
    r = await call('/api/book', { method: 'POST', body: { ...base, address: '1 Broadway', placeId: 'place_nashville_broadway_0003', mode: 'meet', start: weekdayISO } });
    ok(r.status === 502 && r.data.reason === 'calendar_failed' && state.notified.length === 0, 'the calendar insert fails: nothing booked and no emails');

    ({ call, state } = setup());
    state.notifyFail = true;
    r = await call('/api/book', { method: 'POST', body: { ...base, address: '1 Broadway', placeId: 'place_nashville_broadway_0003', mode: 'meet', start: weekdayISO } });
    ok(r.status === 200 && r.data.booked && state.events.length === 1, 'the email step fails: the booking still stands and the visitor sees the confirmation');

    // the same request sent twice (a retry after a dropped connection): one event, one set of emails
    ({ call, state } = setup());
    const once = { ...base, address: '1 Broadway', placeId: 'place_nashville_broadway_0003', mode: 'meet', start: weekdayISO, requestId: 'req-0123456789abcdef' };
    const r1 = await call('/api/book', { method: 'POST', body: once });
    const r2 = await call('/api/book', { method: 'POST', body: once });
    ok(r1.status === 200 && r2.status === 200 && r2.data.booked && r2.data.again && state.events.length === 1 && state.notified.length === 1 && r1.data.eventId === r2.data.eventId,
       'a retried booking returns the same event: no double booking and no second email');

    // no Maps key: no suggestions or satellite picture; the visitor says whether they're in an area
    ({ call, state } = setup({ GOOGLE_MAPS_KEY: '' }));
    r = await call('/api/health');
    ok(r.status === 200 && r.data.maps === false, 'health says Maps is off');
    r = await call('/api/places?q=Germantown');
    ok(r.status === 200 && r.data.suggestions.length === 0 && !state.calls.some(c => c.host.endsWith('googleapis.com') && !c.host.startsWith('www')), '...address suggestions are skipped (no Maps calls)');
    ok((await call('/api/satellite?lat=35.000000&lng=-90.000000&exp=9999999999&sig=x', { origin: null })).status === 404, '...and the satellite proxy is off');
    r = await call('/api/book', { method: 'POST', body: { ...base, confirmedPlace: false, address: 'Germantown, TN', mode: 'in_person', start: weekdayISO } });
    ok(r.status === 422 && r.data.errors.address, '...a booking must say whether it is in the Memphis or Gainesville area');
    r = await call('/api/book', { method: 'POST', body: { ...base, confirmedPlace: false, address: 'Germantown, TN', areaAnswer: 'memphis', mode: 'in_person', start: weekdayISO } });
    ok(r.status === 200 && r.data.mode === 'in_person' && r.data.area === 'Memphis' && state.events[0].location === 'Germantown, TN', '..."yes, Memphis": booked in person at the address they typed');
    ({ call, state } = setup({ GOOGLE_MAPS_KEY: '' }));
    r = await call('/api/book', { method: 'POST', body: { ...base, address: 'Chicago, IL', areaAnswer: 'no', mode: 'in_person', start: weekdayISO } });
    ok(r.status === 200 && r.data.mode === 'meet' && r.data.joinUrl, '..."no": Google Meet, with the link');

    // ---------- the server doesn't trust the form ----------
    ({ call, state } = setup());
    r = await call('/api/book', { method: 'POST', body: { ...base, address: '2290 S Germantown Rd', placeId: 'place_memphis_germantown_0001', mode: 'in_person', start: weekdayISO, confirmedPlace: false } });
    ok(r.status === 422 && r.data.errors.address && state.events.length === 0, 'with Maps on: no booking until the place is confirmed on the map');
    r = await call('/api/book', { method: 'POST', body: { ...base, phone: 'call me maybe', address: '2290 S Germantown Rd', placeId: 'place_memphis_germantown_0001', mode: 'in_person', start: weekdayISO } });
    ok(r.status === 422 && r.data.errors.phone, 'a phone field that is not a phone number is refused (it is optional)');
    r = await call('/api/book', { method: 'POST', body: { ...base, email: 'not-an-email', address: '2290 S Germantown Rd', mode: 'in_person', start: weekdayISO } });
    ok(r.status === 422 && r.data.errors.email, 'a bad email is refused');
    r = await call('/api/book', { method: 'POST', body: { ...base, need: 'x'.repeat(1200), address: '2290 S Germantown Rd', mode: 'in_person', start: weekdayISO } });
    ok(r.status === 422 && r.data.errors.need, 'an over-long description is refused');
    r = await call('/api/book', { method: 'POST', body: { ...base, address: '2290 S Germantown Rd', mode: 'in_person', start: new Date(weekday + 15 * 60000).toISOString() } });
    ok(r.status === 409 && r.data.reason === 'not_allowed' && state.events.length === 0, 'a start time outside the rules is refused with suggestions');
    r = await call('/api/book', { method: 'POST', body: { ...base, website: 'http://spam.example', address: '2290 S Germantown Rd', mode: 'in_person', start: weekdayISO } });
    ok(r.status === 200 && r.data.booked === false && state.events.length === 0, 'a bot that fills the hidden field books nothing');
    r = await call('/api/book', { method: 'POST', body: { ...base, openedAt: Date.now() - 1000, address: '2290 S Germantown Rd', mode: 'in_person', start: weekdayISO } });
    ok(r.status === 429 && state.events.length === 0, 'a form sent within 4 seconds of opening is refused');
    r = await call('/api/book', { method: 'POST', body: 'x'.repeat(20000) });
    ok(r.status === 413, 'an oversized body is refused');
    r = await call('/api/book', { method: 'POST', body: { ...base, address: 'nowhere at all', mode: 'in_person', start: weekdayISO } });
    ok(r.status === 422 && r.data.errors.address, "an address that can't be found is refused");

    // ---------- rate limits ----------
    ({ call, state } = setup({ BOOK_LIMIT: { limit: async () => ({ success: false }) }, LOOKUP_LIMIT: { limit: async () => ({ success: false }) } }));
    ok((await call('/api/book', { method: 'POST', body: { ...base } })).status === 429, 'booking attempts are rate limited');
    ok((await call('/api/places?q=Germantown')).status === 429, 'address lookups are rate limited');
    ok((await call('/api/availability', { method: 'POST', body: { date: wc.date, time: wc.time } })).status === 429, 'availability checks are rate limited');

    // without the binding, the built-in counter still limits (4 bookings a minute from one address)
    ({ call, state } = setup({ RATE_FALLBACK: 'on' }));
    let codes = [];
    for (let i = 0; i < 6; i++) codes.push((await call('/api/book', { method: 'POST', body: { ...base, email: 'x@example.com' }, headers: { 'cf-connecting-ip': '203.0.113.9' } })).status);
    ok(codes.slice(0, 4).every(c => c !== 429) && codes[4] === 429 && codes[5] === 429, 'no rate-limit binding: the built-in counter still stops a 5th booking in a minute ' + codes.join(','));

    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
