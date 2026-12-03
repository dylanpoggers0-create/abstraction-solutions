// Abstraction Solutions booking backend (Cloudflare Worker).
// The site is static with a strict CSP, so every outside call happens here: address suggestions and lookup (Google Places),
// the satellite preview (Google Static Maps, proxied so no key reaches the browser), availability (Google Calendar freebusy),
// and the calendar event (Google Calendar, invite sent to the visitor; remote meetings get a Google Meet link from Calendar).
// Without a Maps key the form still works: no suggestions or satellite picture, and the visitor says whether they're in an
// in-person area. After the event is made, the quote engine emails the visitor and Dylan (POST /booking/notify).
// Secrets live only in Worker environment variables (see README.md). Nothing secret is in this file.
import {
    TZ, MEETING_MINUTES, LOOKAHEAD_DAYS, AREAS, areaFor, centralToUtcMs, centralParts, labelCentral,
    isAllowedStart, candidateStarts, overlapsBusy, nearestOpen, checkBooking
} from './rules.js';

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const MAX_BODY = 8 * 1024;

// ---------- small helpers ----------
function allowedOrigins(env) {
    return (env.ALLOWED_ORIGINS || 'https://abstraction-solutions.com').split(',').map(s => s.trim()).filter(Boolean);
}
function cors(req, env) {
    const o = req.headers.get('origin');
    if (!o || !allowedOrigins(env).includes(o)) return null;
    return { 'access-control-allow-origin': o, 'access-control-allow-methods': 'GET, POST, OPTIONS',
             'access-control-allow-headers': 'content-type', 'access-control-max-age': '600', vary: 'origin' };
}
function json(data, status, extra) { return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...(extra || {}) } }); }

// Rate limits: Cloudflare's rate-limit binding when it's there (wrangler.toml); otherwise a simple per-instance counter,
// so the API is never unlimited (set RATE_FALLBACK = "off" only in tests).
const FALLBACK = { LOOKUP_LIMIT: 40, BOOK_LIMIT: 4 };
const counts = new Map();
async function limited(env, binding, key) {
    const rl = env[binding];
    if (rl && typeof rl.limit === 'function') {
        const { success } = await rl.limit({ key });
        return !success;
    }
    if (env.RATE_FALLBACK === 'off') return false;
    const k = binding + '|' + key, now = Date.now();
    const c = counts.get(k);
    if (!c || now - c.t > 60000) { counts.set(k, { t: now, n: 1 }); if (counts.size > 5000) counts.clear(); return false; }
    c.n += 1;
    return c.n > (FALLBACK[binding] || 20);
}

async function readJson(req) {
    const len = Number(req.headers.get('content-length') || 0);
    if (len > MAX_BODY) throw Object.assign(new Error('too big'), { status: 413 });
    const text = await req.text();
    if (text.length > MAX_BODY) throw Object.assign(new Error('too big'), { status: 413 });
    try { return JSON.parse(text || '{}'); } catch { throw Object.assign(new Error('bad json'), { status: 400 }); }
}

async function hmac(env, msg) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.SIGNING_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg));
    return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function safeEqual(a, b) {
    if (a.length !== b.length) return false;
    let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return r === 0;
}

// ---------- Google: places, geocoding, static map ----------
async function placeSuggestions(env, q, session) {
    const r = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GOOGLE_MAPS_KEY },
        body: JSON.stringify({ input: q, sessionToken: session || undefined, includedRegionCodes: ['us'] })
    });
    if (!r.ok) throw Object.assign(new Error('places ' + r.status), { status: 502 });
    const d = await r.json();
    return (d.suggestions || []).filter(s => s.placePrediction).slice(0, 5)
        .map(s => ({ id: s.placePrediction.placeId, text: (s.placePrediction.text || {}).text || '' }));
}

async function placeById(env, id, session) {
    const u = 'https://places.googleapis.com/v1/places/' + encodeURIComponent(id) + (session ? '?sessionToken=' + encodeURIComponent(session) : '');
    const r = await fetch(u, { headers: { 'x-goog-api-key': env.GOOGLE_MAPS_KEY, 'x-goog-fieldmask': 'formattedAddress,location' } });
    if (!r.ok) return null;
    const d = await r.json();
    if (!d.location) return null;
    return { address: d.formattedAddress, lat: d.location.latitude, lng: d.location.longitude };
}

async function geocode(env, address) {
    const u = 'https://maps.googleapis.com/maps/api/geocode/json?region=us&address=' + encodeURIComponent(address) + '&key=' + encodeURIComponent(env.GOOGLE_MAPS_KEY);
    const r = await fetch(u);
    if (!r.ok) return null;
    const d = await r.json();
    const g = (d.results || [])[0];
    if (!g) return null;
    return { address: g.formatted_address, lat: g.geometry.location.lat, lng: g.geometry.location.lng, placeId: g.place_id };
}

// What the form gets back for a found place: where it is, which area (if any), and a signed link to its satellite picture
async function describePlace(env, url, p) {
    const area = areaFor(p.lat, p.lng);
    const lat = p.lat.toFixed(6), lng = p.lng.toFixed(6), exp = String(Math.floor(Date.now() / 1000) + 3600);
    const sig = await hmac(env, `${lat},${lng},${exp}`);
    return {
        address: p.address, placeId: p.placeId || null, lat: +lat, lng: +lng,
        inArea: !!area, area: area ? area.name : null,
        satellite: `${url.origin}/api/satellite?lat=${lat}&lng=${lng}&exp=${exp}&sig=${sig}`
    };
}

// ---------- Google Calendar ----------
async function googleToken(env) {
    const r = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'refresh_token', client_id: env.GOOGLE_CLIENT_ID,
                                    client_secret: env.GOOGLE_CLIENT_SECRET, refresh_token: env.GOOGLE_REFRESH_TOKEN })
    });
    if (!r.ok) throw Object.assign(new Error('google auth ' + r.status), { status: 502 });
    return (await r.json()).access_token;
}

async function busyBetween(env, token, fromMs, toMs) {
    const cal = env.CALENDAR_ID || 'primary';
    const r = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
        method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
        body: JSON.stringify({ timeMin: new Date(fromMs).toISOString(), timeMax: new Date(toMs).toISOString(), timeZone: TZ, items: [{ id: cal }] })
    });
    if (!r.ok) throw Object.assign(new Error('freebusy ' + r.status), { status: 502 });
    const d = await r.json();
    const c = (d.calendars || {})[cal] || {};
    if (c.errors && c.errors.length) throw Object.assign(new Error('freebusy calendar error'), { status: 502 });
    return c.busy || [];
}

// The event's id comes from the form's request id, so a retried request can't make a second event: Calendar answers 409
// and the existing event is returned instead. Remote meetings ask Calendar for a Google Meet link (conferenceDataVersion=1).
async function insertEvent(env, token, ev) {
    const cal = encodeURIComponent(env.CALENDAR_ID || 'primary');
    const base = `https://www.googleapis.com/calendar/v3/calendars/${cal}/events`;
    const r = await fetch(`${base}?sendUpdates=all&conferenceDataVersion=1`, {
        method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(ev)
    });
    if (r.status === 409 && ev.id) {
        const g = await fetch(`${base}/${encodeURIComponent(ev.id)}?conferenceDataVersion=1`, { headers: { authorization: 'Bearer ' + token } });
        if (g.ok) return { ...(await g.json()), _existing: true };
    }
    if (!r.ok) throw Object.assign(new Error('calendar insert ' + r.status), { status: 502 });
    return r.json();
}
function meetLink(event) {
    if (event.hangoutLink) return event.hangoutLink;
    const ep = ((event.conferenceData || {}).entryPoints || []).find(e => e.entryPointType === 'video');
    return ep ? ep.uri : null;
}
async function sha256hex(s) {
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return Array.from(new Uint8Array(d), b => b.toString(16).padStart(2, '0')).join('');
}

// ---------- emails (sent by the quote engine on Render, which already sends the site's emails) ----------
async function notify(env, payload) {
    if (!env.NOTIFY_URL || !env.NOTIFY_SECRET) { console.warn('booking emails not set up (NOTIFY_URL / NOTIFY_SECRET)'); return false; }
    try {
        const r = await fetch(env.NOTIFY_URL, {
            method: 'POST', headers: { 'content-type': 'application/json', 'x-booking-secret': env.NOTIFY_SECRET }, body: JSON.stringify(payload)
        });
        if (!r.ok) console.error('booking emails failed: ' + r.status);
        return r.ok;
    } catch (e) { console.error('booking emails failed: ' + e.message); return false; }
}

// ---------- routes ----------
function slotView(ms) { return { start: new Date(ms).toISOString(), central: labelCentral(ms) }; }

async function availability(env, startMs, now) {
    const token = await googleToken(env);
    const from = Math.max(now, startMs - 7 * 86400000), to = Math.min(now + LOOKAHEAD_DAYS * 86400000, startMs + 7 * 86400000);
    const candidates = candidateStarts(from, Math.max(to, from + 86400000), now);
    const busy = candidates.length ? await busyBetween(env, token, candidates[0], candidates[candidates.length - 1] + MEETING_MINUTES * 60000) : [];
    const allowed = isAllowedStart(startMs, now);
    const free = allowed && !overlapsBusy(startMs, busy);
    return { allowed, free, suggestions: free ? [] : nearestOpen(startMs, candidates, busy, 5).map(slotView) };
}

async function book(env, req, url, now, ctx) {
    const body = await readJson(req);
    const { ok, errors, v } = checkBooking(body);
    if (v.honeypot) return json({ ok: true, booked: false }, 200);          // a bot filled the hidden field: say nothing useful
    const opened = Number(body.openedAt || 0);
    if (opened && now - opened < 4000) return json({ ok: false, error: 'Please take a moment to check the form, then try again.' }, 429);
    const maps = !!env.GOOGLE_MAPS_KEY;
    if (ok && maps && !v.confirmed) errors.address = 'Please confirm the place on the map.';
    if (ok && !maps && !v.areaAnswer) errors.address = 'Please say whether you are in the Memphis or Gainesville area.';
    if (Object.keys(errors).length) return json({ ok: false, errors }, 422);

    const startMs = Date.parse(v.start);
    if (!isAllowedStart(startMs, now)) {
        const a = await availability(env, startMs, now);
        return json({ ok: false, reason: 'not_allowed', suggestions: a.suggestions }, 409);
    }

    // Where: with Maps, the place is found again here (the form's own claim isn't trusted); without it, the visitor's answer
    let place, area;
    if (maps) {
        place = v.placeId ? await placeById(env, v.placeId) : null;
        if (!place) place = await geocode(env, v.address);
        if (!place) return json({ ok: false, errors: { address: "I couldn't find that address. Please check it and try again." } }, 422);
        area = areaFor(place.lat, place.lng);
    } else {
        place = { address: v.address };
        const a = AREAS.find(x => x.name.toLowerCase() === v.areaAnswer);
        area = a ? { name: a.name } : null;
    }
    const mode = area && v.mode === 'in_person' ? 'in_person' : 'meet';     // outside both areas: always Google Meet

    const gToken = await googleToken(env);
    const busy = await busyBetween(env, gToken, startMs - 3600000, startMs + 2 * 3600000);
    const requestId = v.requestId || await sha256hex(v.email + '|' + v.start);
    const eventId = 'bk' + (await sha256hex('booking|' + requestId)).slice(0, 40);   // Calendar ids: a-v and 0-9 only
    if (overlapsBusy(startMs, busy)) {
        // a retry of a booking that already went through finds its own event: answer as booked, not "taken"
        const mine = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(env.CALENDAR_ID || 'primary')}/events/${eventId}?conferenceDataVersion=1`,
            { headers: { authorization: 'Bearer ' + gToken } });
        if (!mine.ok) { const a = await availability(env, startMs, now); return json({ ok: false, reason: 'taken', suggestions: a.suggestions }, 409); }
        const ev = await mine.json();
        return booked(ev, startMs, (ev.extendedProperties || {}).private ? ev.extendedProperties.private.mode || mode : mode, place, area, true);
    }

    const lines = [
        `Free consultation booked on abstraction-solutions.com`,
        ``,
        `Name: ${v.name}`, `Email: ${v.email}`, v.phone ? `Phone: ${v.phone}` : '', `Organization: ${v.org}`,
        `Nonprofit: ${v.nonprofit ? 'yes' : 'no'}`,
        `Meeting: ${mode === 'meet' ? 'Google Meet (link in this invite)' : 'In person'}`,
        mode === 'meet' ? `Their address or city: ${place.address}${area ? ` (in the ${area.name} area)` : ' (outside the in-person areas)'}` : `Address: ${place.address}`,
        v.note ? `Note: ${v.note}` : '',
        ``, `What they need:`, v.need, ``,
        `The visit is free. Designing solutions around their workflows is billed by the hour; send the rate by email before it starts.`,
        `Questions or a new time: (901) 203-7209 or dylanpogue@abstraction-solutions.com`
    ].filter((l, i, a) => l !== '' || a[i - 1] !== '');
    const endMs = startMs + MEETING_MINUTES * 60000;
    const c = centralParts(startMs), e = centralParts(endMs);
    const ev = {
        id: eventId,
        summary: `Free consultation: ${v.name} (${v.org})`,
        location: mode === 'meet' ? 'Google Meet' : place.address,
        description: lines.join('\n'),
        start: { dateTime: `${c.date}T${c.time}:00`, timeZone: TZ },
        end: { dateTime: `${e.date}T${e.time}:00`, timeZone: TZ },
        attendees: [{ email: v.email, displayName: v.name }],
        reminders: { useDefault: true },
        extendedProperties: { private: { bookedVia: 'website', mode } }
    };
    if (mode === 'meet') ev.conferenceData = { createRequest: { requestId: eventId, conferenceSolutionKey: { type: 'hangoutsMeet' } } };
    let event;
    try {
        event = await insertEvent(env, gToken, ev);
    } catch {
        return json({ ok: false, reason: 'calendar_failed', error: "I couldn't add this to my calendar just now, so nothing was booked. Please try again, or email me instead." }, 502);
    }
    const res = booked(event, startMs, mode, place, area, !!event._existing);
    if (!event._existing) {
        // only once the event exists; a failed email never undoes the booking (it's logged)
        const joinUrl = meetLink(event);
        const job = notify(env, {
            eventId: event.id, eventLink: event.htmlLink || null, start: new Date(startMs).toISOString(), end: new Date(endMs).toISOString(),
            central: labelCentral(startMs), mode, joinUrl, address: place.address, area: area ? area.name : null,
            name: v.name, email: v.email, phone: v.phone, org: v.org, nonprofit: v.nonprofit, need: v.need, note: v.note
        });
        if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(job); else await job;
    }
    return res;
}
function booked(event, startMs, mode, place, area, again) {
    return json({ ok: true, booked: true, again: !!again, eventId: event.id, start: new Date(startMs).toISOString(),
                  end: new Date(startMs + MEETING_MINUTES * 60000).toISOString(), central: labelCentral(startMs), mode,
                  address: place.address, joinUrl: mode === 'meet' ? meetLink(event) : null, area: area ? area.name : null,
                  phone: '(901) 203-7209' }, 200);
}

export default {
    async fetch(req, env, ctx) {
        const url = new URL(req.url);
        const ip = req.headers.get('cf-connecting-ip') || 'local';
        const now = Date.now();

        // The satellite picture is loaded by an <img>, which sends no Origin: it's protected by a signed, expiring link instead
        if (url.pathname === '/api/satellite' && req.method === 'GET') {
            const lat = url.searchParams.get('lat') || '', lng = url.searchParams.get('lng') || '', exp = url.searchParams.get('exp') || '', sig = url.searchParams.get('sig') || '';
            if (!env.GOOGLE_MAPS_KEY) return new Response('Not found', { status: 404 });
            if (!/^-?\d{1,2}\.\d{6}$/.test(lat) || !/^-?\d{1,3}\.\d{6}$/.test(lng) || !/^\d{10}$/.test(exp) || Number(exp) * 1000 < now) return new Response('Not found', { status: 404 });
            if (!safeEqual(await hmac(env, `${lat},${lng},${exp}`), sig)) return new Response('Not found', { status: 404 });
            if (await limited(env, 'LOOKUP_LIMIT', 'img:' + ip)) return new Response('Too many requests', { status: 429 });
            const m = `https://maps.googleapis.com/maps/api/staticmap?center=${lat},${lng}&zoom=18&size=640x360&scale=2&maptype=satellite&markers=color:0x7ee96f%7C${lat},${lng}&key=${encodeURIComponent(env.GOOGLE_MAPS_KEY)}`;
            const r = await fetch(m);
            if (!r.ok) return new Response('Map unavailable', { status: 502 });
            return new Response(r.body, { status: 200, headers: { 'content-type': r.headers.get('content-type') || 'image/png', 'cache-control': 'private, max-age=3600', 'x-content-type-options': 'nosniff' } });
        }

        const h = cors(req, env);
        if (!h) return new Response('Forbidden', { status: 403 });        // only this site (and local testing) may call the API
        if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
        const reply = (data, status) => json(data, status, h);

        try {
            const maps = !!env.GOOGLE_MAPS_KEY;
            if (url.pathname === '/api/health' && req.method === 'GET') return reply({ ok: true, maps }, 200);

            if (url.pathname === '/api/places' && req.method === 'GET') {
                if (await limited(env, 'LOOKUP_LIMIT', 'look:' + ip)) return reply({ ok: false, error: 'Too many lookups. Please wait a minute.' }, 429);
                const q = (url.searchParams.get('q') || '').trim().slice(0, 200);
                const s = (url.searchParams.get('session') || '').slice(0, 64);
                if (q.length < 3 || !maps) return reply({ ok: true, suggestions: [], maps }, 200);
                return reply({ ok: true, suggestions: await placeSuggestions(env, q, s) }, 200);
            }

            if (url.pathname === '/api/place' && req.method === 'GET') {
                if (await limited(env, 'LOOKUP_LIMIT', 'look:' + ip)) return reply({ ok: false, error: 'Too many lookups. Please wait a minute.' }, 429);
                const id = url.searchParams.get('id') || '', q = (url.searchParams.get('q') || '').trim().slice(0, 300);
                const s = (url.searchParams.get('session') || '').slice(0, 64);
                if (!maps) return reply({ ok: false, maps, error: 'Address lookup is off. Please type your city instead.' }, 404);
                let p = null;
                if (id && /^[A-Za-z0-9_-]{10,300}$/.test(id)) { p = await placeById(env, id, s); if (p) p.placeId = id; }
                else if (q.length >= 5) p = await geocode(env, q);
                if (!p) return reply({ ok: false, error: "I couldn't find that address. Please check it and try again." }, 404);
                return reply({ ok: true, place: await describePlace(env, url, p) }, 200);
            }

            if (url.pathname === '/api/availability' && req.method === 'POST') {
                if (await limited(env, 'LOOKUP_LIMIT', 'avail:' + ip)) return reply({ ok: false, error: 'Too many checks. Please wait a minute.' }, 429);
                const b = await readJson(req);
                const date = String(b.date || ''), time = String(b.time || '');
                if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return reply({ ok: false, error: 'Please choose a date and time.' }, 422);
                const startMs = centralToUtcMs(date, time);
                const a = await availability(env, startMs, now);
                return reply({ ok: true, requested: slotView(startMs), ...a }, 200);
            }

            if (url.pathname === '/api/book' && req.method === 'POST') {
                if (await limited(env, 'BOOK_LIMIT', 'book:' + ip)) return reply({ ok: false, error: 'Too many booking attempts. Please wait a minute, or email me instead.' }, 429);
                const res = await book(env, req, url, now, ctx);
                const out = new Response(res.body, res);
                Object.entries(h).forEach(([k, val]) => out.headers.set(k, val));
                return out;
            }
            return reply({ ok: false, error: 'Not found' }, 404);
        } catch (err) {
            const status = err && err.status ? err.status : 500;
            return reply({ ok: false, error: status === 413 ? 'That was too much text.' : 'Something went wrong on my side. Please try again, or email me instead.' }, status);
        }
    }
};
