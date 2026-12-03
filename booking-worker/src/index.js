// Abstraction Solutions booking backend (Cloudflare Worker).
// The site is static with a strict CSP, so every outside call happens here: address suggestions and lookup (Google Places),
// the satellite preview (Google Static Maps, proxied so no key reaches the browser), availability (Google Calendar freebusy),
// the Zoom meeting (Zoom Server-to-Server OAuth) and the calendar event (Google Calendar, invite sent to the visitor).
// Secrets live only in Worker environment variables (see README.md). Nothing secret is in this file.
import {
    TZ, MEETING_MINUTES, LOOKAHEAD_DAYS, areaFor, centralToUtcMs, centralParts, labelCentral,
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

async function insertEvent(env, token, ev) {
    const cal = encodeURIComponent(env.CALENDAR_ID || 'primary');
    const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${cal}/events?sendUpdates=all`, {
        method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(ev)
    });
    if (!r.ok) throw Object.assign(new Error('calendar insert ' + r.status), { status: 502 });
    return r.json();
}

// ---------- Zoom (Server-to-Server OAuth) ----------
async function zoomToken(env) {
    const r = await fetch('https://zoom.us/oauth/token?grant_type=account_credentials&account_id=' + encodeURIComponent(env.ZOOM_ACCOUNT_ID), {
        method: 'POST', headers: { authorization: 'Basic ' + btoa(env.ZOOM_CLIENT_ID + ':' + env.ZOOM_CLIENT_SECRET) }
    });
    if (!r.ok) throw Object.assign(new Error('zoom auth ' + r.status), { status: 502 });
    return (await r.json()).access_token;
}
async function createZoom(env, token, topic, startMs) {
    const r = await fetch('https://api.zoom.us/v2/users/me/meetings', {
        method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
        body: JSON.stringify({ topic: topic.slice(0, 190), type: 2, start_time: new Date(startMs).toISOString().replace(/\.\d{3}Z$/, 'Z'),
                               duration: MEETING_MINUTES, timezone: TZ,
                               settings: { join_before_host: false, waiting_room: true, mute_upon_entry: false } })
    });
    if (!r.ok) throw Object.assign(new Error('zoom create ' + r.status), { status: 502 });
    const d = await r.json();
    if (!d.join_url) throw Object.assign(new Error('zoom no link'), { status: 502 });
    return { id: d.id, joinUrl: d.join_url };
}
async function deleteZoom(env, token, id) {
    try { await fetch('https://api.zoom.us/v2/meetings/' + encodeURIComponent(id), { method: 'DELETE', headers: { authorization: 'Bearer ' + token } }); } catch { /* best effort */ }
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

async function book(env, req, url, now) {
    const body = await readJson(req);
    const { ok, errors, v } = checkBooking(body);
    if (v.honeypot) return json({ ok: true, booked: false }, 200);          // a bot filled the hidden field: say nothing useful
    const opened = Number(body.openedAt || 0);
    if (opened && now - opened < 4000) return json({ ok: false, error: 'Please take a moment to check the form, then try again.' }, 429);
    if (!ok) return json({ ok: false, errors }, 422);

    const startMs = Date.parse(v.start);
    if (!isAllowedStart(startMs, now)) {
        const a = await availability(env, startMs, now);
        return json({ ok: false, reason: 'not_allowed', suggestions: a.suggestions }, 409);
    }

    // Find the place again here: the form's own claim about where it is (or whether it's in range) isn't trusted
    let place = v.placeId ? await placeById(env, v.placeId) : null;
    if (!place) place = await geocode(env, v.address);
    if (!place) return json({ ok: false, errors: { address: "I couldn't find that address. Please check it and try again." } }, 422);
    const area = areaFor(place.lat, place.lng);
    const mode = area && v.mode === 'in_person' ? 'in_person' : 'zoom';     // outside both areas: always Zoom

    const gToken = await googleToken(env);
    const recheck = async () => {
        const busy = await busyBetween(env, gToken, startMs - 3600000, startMs + 2 * 3600000);
        return !overlapsBusy(startMs, busy);
    };
    const taken = async () => {
        const a = await availability(env, startMs, now);
        return json({ ok: false, reason: 'taken', suggestions: a.suggestions }, 409);
    };
    if (!(await recheck())) return taken();

    let zoom = null, zToken = null;
    if (mode === 'zoom') {
        try {
            zToken = await zoomToken(env);
            zoom = await createZoom(env, zToken, `Free consultation: ${v.name} (${v.org})`, startMs);
        } catch {
            return json({ ok: false, reason: 'zoom_failed', error: "I couldn't set up the Zoom meeting just now, so nothing was booked. Please try again, or email me instead." }, 502);
        }
        if (!(await recheck())) { await deleteZoom(env, zToken, zoom.id); return taken(); }   // checked again right before the insert
    }

    const where = mode === 'zoom' ? zoom.joinUrl : place.address;
    const lines = [
        `Free consultation booked on abstraction-solutions.com`,
        ``,
        `Name: ${v.name}`, `Email: ${v.email}`, `Organization: ${v.org}`,
        `Meeting: ${mode === 'zoom' ? 'Zoom' : 'In person'}`,
        mode === 'zoom' ? `Zoom link: ${zoom.joinUrl}` : `Address: ${place.address}`,
        mode === 'zoom' ? `Their address: ${place.address}${area ? ` (in the ${area.name} area)` : ' (outside the in-person areas)'}` : '',
        v.note ? `Note: ${v.note}` : '',
        ``, `What they need:`, v.need, ``,
        `The visit is free. Designing solutions around their workflows is billed by the hour; send the rate by email before it starts.`
    ].filter((l, i, a) => l !== '' || a[i - 1] !== '');
    const endMs = startMs + MEETING_MINUTES * 60000;
    const c = centralParts(startMs), e = centralParts(endMs);
    let event;
    try {
        event = await insertEvent(env, gToken, {
            summary: `Free consultation: ${v.name} (${v.org})`,
            location: where,
            description: lines.join('\n'),
            start: { dateTime: `${c.date}T${c.time}:00`, timeZone: TZ },
            end: { dateTime: `${e.date}T${e.time}:00`, timeZone: TZ },
            attendees: [{ email: v.email, displayName: v.name }],
            reminders: { useDefault: true },
            extendedProperties: { private: { bookedVia: 'website', mode } }
        });
    } catch {
        if (zoom) await deleteZoom(env, zToken, zoom.id);
        return json({ ok: false, reason: 'calendar_failed', error: "I couldn't add this to my calendar just now, so nothing was booked. Please try again, or email me instead." }, 502);
    }
    return json({ ok: true, booked: true, eventId: event.id, start: new Date(startMs).toISOString(), end: new Date(endMs).toISOString(),
                  central: labelCentral(startMs), mode, address: place.address, joinUrl: zoom ? zoom.joinUrl : null, area: area ? area.name : null }, 200);
}

export default {
    async fetch(req, env) {
        const url = new URL(req.url);
        const ip = req.headers.get('cf-connecting-ip') || 'local';
        const now = Date.now();

        // The satellite picture is loaded by an <img>, which sends no Origin: it's protected by a signed, expiring link instead
        if (url.pathname === '/api/satellite' && req.method === 'GET') {
            const lat = url.searchParams.get('lat') || '', lng = url.searchParams.get('lng') || '', exp = url.searchParams.get('exp') || '', sig = url.searchParams.get('sig') || '';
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
            if (url.pathname === '/api/health' && req.method === 'GET') return reply({ ok: true }, 200);

            if (url.pathname === '/api/places' && req.method === 'GET') {
                if (await limited(env, 'LOOKUP_LIMIT', 'look:' + ip)) return reply({ ok: false, error: 'Too many lookups. Please wait a minute.' }, 429);
                const q = (url.searchParams.get('q') || '').trim().slice(0, 200);
                const s = (url.searchParams.get('session') || '').slice(0, 64);
                if (q.length < 3) return reply({ ok: true, suggestions: [] }, 200);
                return reply({ ok: true, suggestions: await placeSuggestions(env, q, s) }, 200);
            }

            if (url.pathname === '/api/place' && req.method === 'GET') {
                if (await limited(env, 'LOOKUP_LIMIT', 'look:' + ip)) return reply({ ok: false, error: 'Too many lookups. Please wait a minute.' }, 429);
                const id = url.searchParams.get('id') || '', q = (url.searchParams.get('q') || '').trim().slice(0, 300);
                const s = (url.searchParams.get('session') || '').slice(0, 64);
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
                const res = await book(env, req, url, now);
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
