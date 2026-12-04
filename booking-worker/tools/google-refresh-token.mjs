// One-time: get a Google Calendar refresh token for dylanpoggers0@gmail.com and put it straight into the Worker's
// secrets, without printing or saving it.
//   cd booking-worker && node tools/google-refresh-token.mjs
// It asks for the OAuth client ID and secret (a "Desktop app" client; the secret is typed hidden), opens Google's
// consent page (scopes calendar.events + calendar.freebusy, access_type=offline, prompt=consent), catches the answer on
// a local address, swaps the code for tokens, and pipes the refresh token into `npx wrangler@4 secret put
// GOOGLE_REFRESH_TOKEN`. Run `npx wrangler@4 login` first. Nothing is written to disk.
import http from 'node:http';
import { spawn } from 'node:child_process';
import readline from 'node:readline';
import crypto from 'node:crypto';

const SCOPES = ['https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/calendar.freebusy'];

function ask(question, hidden) {
    return new Promise((resolve) => {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
        if (hidden) rl._writeToOutput = (s) => { if (s.includes(question)) rl.output.write(s); };
        rl.question(question, (a) => { rl.close(); if (hidden) process.stdout.write('\n'); resolve(a.trim()); });
    });
}

const clientId = process.env.GOOGLE_CLIENT_ID || await ask('OAuth client ID: ');
const clientSecret = process.env.GOOGLE_CLIENT_SECRET || await ask('OAuth client secret (hidden): ', true);
if (!clientId || !clientSecret) { console.error('Both are needed.'); process.exit(1); }

const state = crypto.randomBytes(16).toString('hex');
const verifier = crypto.randomBytes(32).toString('base64url');
const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');

const server = http.createServer();
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const redirect = `http://127.0.0.1:${server.address().port}/callback`;
const auth = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: clientId, redirect_uri: redirect, response_type: 'code', scope: SCOPES.join(' '),
    access_type: 'offline', prompt: 'consent', state, code_challenge: challenge, code_challenge_method: 'S256',
    login_hint: 'dylanpoggers0@gmail.com'
});
console.log('\nOpen this in your browser and sign in as dylanpoggers0@gmail.com:\n\n' + auth + '\n');

const code = await new Promise((resolve, reject) => {
    server.on('request', (req, res) => {
        const u = new URL(req.url, redirect);
        if (u.pathname !== '/callback') { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
        if (u.searchParams.get('state') !== state || !u.searchParams.get('code')) {
            res.end('That did not work. Close this tab and run the script again.'); return reject(new Error(u.searchParams.get('error') || 'bad state'));
        }
        res.end('Done. You can close this tab and go back to the terminal.');
        resolve(u.searchParams.get('code'));
    });
});
server.close();

const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirect,
                                grant_type: 'authorization_code', code_verifier: verifier })
});
const tokens = await r.json();
if (!r.ok || !tokens.refresh_token) {
    console.error('Google did not return a refresh token (' + (tokens.error || r.status) + '). Check the consent screen is "In production" and try again.');
    process.exit(1);
}
const granted = (tokens.scope || '').split(' ');
if (!SCOPES.every((s) => granted.includes(s))) console.warn('Warning: not every Calendar scope was granted. Booking needs both.');

// straight into Cloudflare: the token goes to wrangler's standard input, never to the screen or a file
// shell: true so Windows finds npx.cmd; the arguments are fixed, no user input reaches the shell
const w = spawn('npx wrangler@4 secret put GOOGLE_REFRESH_TOKEN', { shell: true, stdio: ['pipe', 'inherit', 'inherit'] });
w.stdin.end(tokens.refresh_token);
w.on('close', (c) => { console.log(c === 0 ? 'GOOGLE_REFRESH_TOKEN saved on the Worker.' : 'wrangler failed (' + c + '). Run `npx wrangler@4 login` and try again.'); process.exit(c); });
