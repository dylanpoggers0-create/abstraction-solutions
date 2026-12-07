// Booking rules, with no network calls, so they can be tested on their own.
// Times: Dylan's calendar is in America/Chicago. Every slot is a 1-hour meeting.

export const TZ = 'America/Chicago';
export const MEETING_MINUTES = 60;
export const NOTICE_HOURS = 12;          // never offer a start time less than 12 hours away (Dylan's email flags anything under a day)
export const LOOKAHEAD_DAYS = 28;        // how far ahead the form can book

// The two places Dylan meets in person (city centres) and how far out "in person" goes
export const AREAS = [
    { name: 'Memphis', lat: 35.1495, lng: -90.0490, miles: 50 },     // downtown Memphis, TN (near City Hall)
    { name: 'Gainesville', lat: 29.6516, lng: -82.3248, miles: 40 }  // downtown Gainesville, FL
];

// Allowed start times (Central time). Weekdays 8:00 to 10:30 AM, weekends 3:00 to 4:00 PM, every 30 minutes.
export const WEEKDAY_STARTS = ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30'];
export const WEEKEND_STARTS = ['15:00', '15:30', '16:00'];

export function milesBetween(a, b) {
    const R = 3958.8, rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Which in-person area a point falls in (the closest one inside its radius), or null
export function areaFor(lat, lng) {
    let best = null;
    for (const a of AREAS) {
        const d = milesBetween({ lat, lng }, a);
        if (d <= a.miles && (!best || d < best.miles)) best = { name: a.name, miles: Math.round(d) };
    }
    return best;
}

// ---------- time zones without a library ----------
// The offset (minutes) of a time zone from UTC at a given instant, e.g. -360 for CST, -300 for CDT
export function tzOffsetMinutes(instantMs, tz = TZ) {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const p = Object.fromEntries(f.formatToParts(new Date(instantMs)).map(x => [x.type, x.value]));
    const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
    return Math.round((asUtc - instantMs) / 60000);
}

// A wall-clock time in Central time ("2026-12-10", "09:30") to the instant it happens (ms since epoch)
export function centralToUtcMs(dateStr, timeStr, tz = TZ) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const [hh, mm] = timeStr.split(':').map(Number);
    const guess = Date.UTC(y, m - 1, d, hh, mm);
    let off = tzOffsetMinutes(guess, tz);
    let t = guess - off * 60000;
    const off2 = tzOffsetMinutes(t, tz);          // correct across a daylight-saving change
    if (off2 !== off) t = guess - off2 * 60000;
    return t;
}

// The Central-time date ("YYYY-MM-DD"), time ("HH:MM") and weekday (0 = Sunday) of an instant
export function centralParts(instantMs, tz = TZ) {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short' });
    const p = Object.fromEntries(f.formatToParts(new Date(instantMs)).map(x => [x.type, x.value]));
    const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}`, weekday: wd };
}

export function labelCentral(instantMs, tz = TZ) {
    return new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(instantMs)) + ' CT';
}

function startsFor(weekday) { return weekday === 0 || weekday === 6 ? WEEKEND_STARTS : WEEKDAY_STARTS; }

// Is this instant an allowed start time (right window, on the half hour, far enough ahead, not too far)?
export function isAllowedStart(instantMs, nowMs) {
    if (!Number.isFinite(instantMs)) return false;
    if (instantMs < nowMs + NOTICE_HOURS * 3600000) return false;
    if (instantMs > nowMs + LOOKAHEAD_DAYS * 86400000) return false;
    const c = centralParts(instantMs);
    return startsFor(c.weekday).includes(c.time) && centralToUtcMs(c.date, c.time) === instantMs;
}

// Every allowed start between two instants
export function candidateStarts(fromMs, toMs, nowMs) {
    const out = [];
    const first = centralParts(Math.max(fromMs, nowMs));
    let [y, m, d] = first.date.split('-').map(Number);
    for (let i = 0; i <= LOOKAHEAD_DAYS + 1; i++) {
        const day = new Date(Date.UTC(y, m - 1, d + i));
        const ds = day.toISOString().slice(0, 10);
        for (const t of startsFor(day.getUTCDay())) {
            const ms = centralToUtcMs(ds, t);
            if (ms >= fromMs && ms <= toMs && isAllowedStart(ms, nowMs)) out.push(ms);
        }
    }
    return out;
}

// Does [start, start + 1 h) overlap any busy block ({start, end} ISO strings from Calendar freebusy)?
export function overlapsBusy(startMs, busy) {
    const end = startMs + MEETING_MINUTES * 60000;
    return busy.some(b => Date.parse(b.start) < end && Date.parse(b.end) > startMs);
}

// The open slots closest to the time the visitor asked for (3 to 5 of them)
export function nearestOpen(requestedMs, candidates, busy, count = 5) {
    return candidates.filter(s => !overlapsBusy(s, busy))
        .sort((a, b) => Math.abs(a - requestedMs) - Math.abs(b - requestedMs) || a - b)
        .slice(0, count)
        .sort((a, b) => a - b);
}

// ---------- input checks (the server never trusts the form) ----------
const EMAIL = /^[^\s@<>()[\]\\,;:"]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const clean = s => (typeof s === 'string' ? s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim() : '');

export function checkBooking(body) {
    const errors = {};
    const v = {
        name: clean(body.name), email: clean(body.email).toLowerCase(), phone: clean(body.phone), org: clean(body.org),
        nonprofit: body.nonprofit === true, need: clean(body.need),
        address: clean(body.address), placeId: clean(body.placeId), note: clean(body.note),
        mode: body.mode === 'meet' ? 'meet' : body.mode === 'in_person' ? 'in_person' : '',
        // when Maps isn't set up, the visitor says whether they're in an in-person area instead
        areaAnswer: ['memphis', 'gainesville', 'no'].includes(body.areaAnswer) ? body.areaAnswer : '',
        start: clean(body.start), confirmed: body.confirmedPlace === true, honeypot: clean(body.website),
        requestId: clean(body.requestId)
    };
    if (v.name.length < 1 || v.name.length > 100) errors.name = 'Please enter your name (up to 100 characters).';
    if (!EMAIL.test(v.email) || v.email.length > 254) errors.email = 'Please enter a valid email address.';
    if (v.phone && !/^[0-9+().\-\s]{7,30}$/.test(v.phone)) errors.phone = 'Please enter a phone number, or leave it empty.';
    if (v.org.length < 1 || v.org.length > 150) errors.org = 'Please enter your business or organization (up to 150 characters).';
    if (v.need.length < 5 || v.need.length > 1000) errors.need = 'Please describe what you need in 5 to 1,000 characters.';
    if (v.address.length < 2 || v.address.length > 300) errors.address = 'Please enter your address or city.';
    if (v.placeId && !/^[A-Za-z0-9_-]{10,300}$/.test(v.placeId)) errors.address = 'Please choose the address again.';
    if (v.note.length > 500) errors.note = 'Please keep the note under 500 characters.';
    if (!v.mode) errors.mode = 'Please choose in person or Google Meet.';
    if (v.requestId && !/^[A-Za-z0-9-]{8,64}$/.test(v.requestId)) errors.start = 'Please reload the page and try again.';
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{3})?)?Z$/.test(v.start)) errors.start = 'Please choose a time.';
    return { ok: Object.keys(errors).length === 0, errors, v };
}

export function escapeText(s) {
    return String(s).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
}
