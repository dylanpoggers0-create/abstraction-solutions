import { centralToUtcMs } from '../src/rules.js';
// Stand-ins for Google (Places, Geocoding, Static Maps, OAuth, Calendar with Meet) and the quote engine's email endpoint,
// so the Worker can be tested and
// the form can be tried locally with no real accounts. Nothing here talks to the network.
export const PLACES = {
    'place_memphis_germantown_0001': { address: '2290 S Germantown Rd, Germantown, TN 38138, USA', lat: 35.0868, lng: -89.8101 },
    'place_gainesville_downtown_02': { address: '200 E University Ave, Gainesville, FL 32601, USA', lat: 29.6519, lng: -82.3229 },
    'place_nashville_broadway_0003': { address: '1 Broadway, Nashville, TN 37203, USA', lat: 36.1612, lng: -86.7757 },
    'place_southaven_ms_000000004': { address: '8710 Northwest Dr, Southaven, MS 38671, USA', lat: 34.9739, lng: -90.0090 }
};

export function makeFakes(state) {
    state.calls = state.calls || [];
    state.events = state.events || [];
    state.busy = state.busy || [];
    state.notified = state.notified || [];
    const ok = (d, ct = 'application/json') => new Response(ct === 'application/json' ? JSON.stringify(d) : d, { status: 200, headers: { 'content-type': ct } });

    return async function fakeFetch(input, init = {}) {
        const url = new URL(typeof input === 'string' ? input : input.url);
        const method = (init.method || 'GET').toUpperCase();
        const body = init.body ? (typeof init.body === 'string' ? init.body : init.body.toString()) : '';
        state.calls.push({ host: url.host, path: url.pathname, method });

        if (url.host === 'places.googleapis.com' && url.pathname === '/v1/places:autocomplete') {
            const q = JSON.parse(body).input.toLowerCase();
            return ok({ suggestions: Object.entries(PLACES).filter(([, p]) => p.address.toLowerCase().includes(q.split(' ')[0]) || q.includes('test'))
                .map(([id, p]) => ({ placePrediction: { placeId: id, text: { text: p.address } } })) });
        }
        if (url.host === 'places.googleapis.com' && url.pathname.startsWith('/v1/places/')) {
            const p = PLACES[decodeURIComponent(url.pathname.slice('/v1/places/'.length))];
            return p ? ok({ formattedAddress: p.address, location: { latitude: p.lat, longitude: p.lng } }) : new Response('{}', { status: 404 });
        }
        if (url.host === 'maps.googleapis.com' && url.pathname === '/maps/api/geocode/json') {
            const a = (url.searchParams.get('address') || '').toLowerCase();
            const hit = Object.entries(PLACES).find(([, p]) => p.address.toLowerCase().includes(a.split(',')[0].trim()));
            return ok({ results: hit ? [{ formatted_address: hit[1].address, place_id: hit[0], geometry: { location: { lat: hit[1].lat, lng: hit[1].lng } } }] : [] });
        }
        if (url.host === 'maps.googleapis.com' && url.pathname === '/maps/api/staticmap') {
            // a small stand-in "satellite" picture
            const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#33402f"/><rect x="60" y="40" width="200" height="120" fill="#4b5a44"/><rect x="330" y="170" width="250" height="140" fill="#565e52"/><path d="M0 200 L640 150" stroke="#8a8f85" stroke-width="18"/><circle cx="320" cy="180" r="12" fill="#7ee96f" stroke="#000" stroke-width="3"/><text x="16" y="340" fill="#cfd6cc" font-family="sans-serif" font-size="16">Test satellite picture (fake)</text></svg>`;
            return ok(svg, 'image/svg+xml');
        }
        if (url.host === 'oauth2.googleapis.com') return ok({ access_token: 'fake-google-token', expires_in: 3600 });
        if (url.host === 'www.googleapis.com' && url.pathname === '/calendar/v3/freeBusy') {
            const q = JSON.parse(body);
            const from = Date.parse(q.timeMin), to = Date.parse(q.timeMax);
            const busy = state.busy.concat(state.events.map(e => ({ start: e._start, end: e._end })))
                .filter(b => Date.parse(b.start) < to && Date.parse(b.end) > from);
            return ok({ calendars: { [q.items[0].id]: { busy } } });
        }
        if (url.host === 'www.googleapis.com' && url.pathname.startsWith('/calendar/v3/calendars/') && method === 'POST') {
            if (state.calendarFail) return new Response('{}', { status: 500 });
            const ev = JSON.parse(body);
            if (ev.id && state.events.some(e => e.id === ev.id)) return new Response('{"error":{"code":409}}', { status: 409 });   // id already used
            const toUtc = (dt) => centralToUtcMs(dt.dateTime.slice(0, 10), dt.dateTime.slice(11, 16), dt.timeZone);
            ev.id = ev.id || 'evt' + (state.events.length + 1);
            ev.htmlLink = 'https://calendar.google.com/event?eid=' + ev.id;
            ev._sendUpdates = url.searchParams.get('sendUpdates');
            ev._conferenceVersion = url.searchParams.get('conferenceDataVersion');
            if (ev.conferenceData && ev.conferenceData.createRequest && ev._conferenceVersion === '1')
                ev.hangoutLink = 'https://meet.google.com/abc-defg-' + String(state.events.length).padStart(3, '0');
            ev._start = new Date(toUtc(ev.start)).toISOString(); ev._end = new Date(toUtc(ev.end)).toISOString();
            state.events.push(ev);
            if (state.onInsert) state.onInsert(ev);
            return ok(ev);
        }
        if (url.host === 'www.googleapis.com' && url.pathname.startsWith('/calendar/v3/calendars/') && method === 'GET') {
            const id = decodeURIComponent(url.pathname.split('/events/')[1] || '');
            const ev = state.events.find(e => e.id === id);
            return ev ? ok(ev) : new Response('{}', { status: 404 });
        }
        if (url.host === 'quote.example' && url.pathname === '/booking/notify') {
            const h = init.headers || {};
            state.notified.push({ secret: h['x-booking-secret'], body: JSON.parse(body) });
            return state.notifyFail ? new Response('{}', { status: 500 }) : ok({ ok: true });
        }
        throw new Error('Unexpected network call in a test: ' + url.href);
    };
}

export const TEST_ENV = {
    ALLOWED_ORIGINS: 'https://abstraction-solutions.com,http://localhost:8765',
    CALENDAR_ID: 'primary',
    GOOGLE_MAPS_KEY: 'test-maps-key', GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-secret-value', GOOGLE_REFRESH_TOKEN: 'test-refresh',
    NOTIFY_URL: 'https://quote.example/booking/notify', NOTIFY_SECRET: 'test-notify-secret-0123456789',
    SIGNING_SECRET: 'test-signing-secret-0123456789abcdef',
    RATE_FALLBACK: 'off'   // the tests check the rate limits through the binding instead
};
