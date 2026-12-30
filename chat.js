/* chat.js: the site assistant. Loaded by nav.js; uses BASE, PHONE and PHONE_TEL from nav.js. */
/* ---------------------------------------------------------
   SITE ASSISTANT (chat bubble, bottom right)
   Searches this website's own pages right in the visitor's browser: no server, so it's always on and instant.
   The search index lives in chatbot/index/ and is rebuilt from the pages by a GitHub Action on every push.
     - keyword search (BM25) works immediately
     - when chatbot/index/vectors.json exists, it also loads the MiniLM model in the browser for smarter matching
   What loads when (so pages stay light):
     - the "Ask our site" button: straight away, it's just a few lines of HTML
     - gideon.js (the face and typing): on first hover/focus/tap of the button, or when the browser is idle
     - the search index (chunks.json, ~870 KB with vectors.json): only when the chat is opened, then kept in the
       browser's Cache Storage so repeat visits don't download it again
     - the MiniLM model (~23 MB): only after the chat is open, never with data saver on, and the first answers
       never wait for it (keyword search answers until it's ready)
   Set CHAT_ON to false to hide the bubble.
   --------------------------------------------------------- */
const CHAT_ON = true;
const CHAT_MIN = /\.min\.js/.test((document.currentScript || {}).src || '');   // the condensed copy loads condensed copies

(function () {
    if (!CHAT_ON) return;
    const INDEX = BASE + 'chatbot/index/';
    const EMAIL = 'dylanpogue@abstraction-solutions.com';
    const MIN_SEMANTIC = 0.35;   // same cutoff as chatbot/rag.py
    const MIN_COVERAGE = 0.34;   // keyword search: about a third of the question's important words must match

    const css = document.createElement('style');
    css.textContent =
        '.chat-btn{position:fixed;right:18px;bottom:18px;z-index:250;display:flex;align-items:center;gap:8px;padding:12px 18px;' +
            'border-radius:50px;border:1px solid var(--green,#7ee96f);background:#fffcf6;color:#1a1a18;font:inherit;font-weight:bold;' +
            'cursor:pointer;box-shadow:0 6px 24px rgba(60,50,35,0.21)}' +
        '.chat-btn>svg{width:20px;height:20px;stroke:var(--green-text,#0b6614);fill:none;stroke-width:2}.chat-btn[hidden]{display:none}' +
        '.chat-btn{overflow:visible}.chat-btn:hover>svg,.chat-btn:focus-visible>svg{stroke:#061006}' +
        '.chat-avatar{display:flex;width:34px;height:34px;flex:none}' +
        '.chat-box{position:fixed;right:18px;bottom:18px;z-index:260;width:360px;max-width:calc(100vw - 36px);height:520px;' +
            'max-height:calc(100vh - 36px);display:flex;flex-direction:column;background:#fffcf6;border:1px solid var(--line,#1e2a20);' +
            'border-radius:18px;box-shadow:0 10px 40px rgba(60,50,35,0.24);overflow:hidden}' +
        '.chat-box[hidden]{display:none}' +
        '.chat-box{transform-origin:bottom right;transition:opacity .2s cubic-bezier(0.23,1,0.32,1),transform .25s cubic-bezier(0.23,1,0.32,1)}' +
        '.chat-box.closed{opacity:0;transform:translateY(14px) scale(.97);pointer-events:none}' +
        '@media(prefers-reduced-motion:reduce){.chat-box{transition:none}}' +
        '.chat-grab{display:none}' +
        '.chat-head{display:flex;align-items:center;gap:8px;padding:14px 16px;border-bottom:1px solid var(--line,#1e2a20);font-weight:bold}' +
        '.chat-head .demo{font-size:.65rem;letter-spacing:1.5px;color:#7a5200;border:1px solid #7a5200;border-radius:50px;padding:2px 8px}' +
        '.chat-head button{margin-left:auto;background:none;border:0;color:#55524b;font-size:1.4rem;cursor:pointer;line-height:1}' +
        '.chat-note{margin:0;padding:10px 16px;font-size:.78rem;color:#55524b;border-bottom:1px solid var(--line,#1e2a20)}' +
        '.chat-log{flex:1;overflow-y:auto;padding:14px 16px;display:flex;flex-direction:column;gap:10px}' +
        '.chat-msg{max-width:88%;padding:10px 13px;border-radius:14px;line-height:1.5;font-size:.92rem;word-wrap:break-word}' +
        '.chat-msg.me{align-self:flex-end;background:var(--green-soft,rgba(126,233,111,.12));border:1px solid var(--green-dim,rgba(126,233,111,.35))}' +
        '.chat-msg.bot{align-self:flex-start;background:#f1ede4;border:1px solid var(--line,#1e2a20)}' +
        '.chat-src{margin-top:8px;font-size:.78rem;color:#55524b}' +
        '.chat-src a{color:var(--green-text,#0b6614);margin-right:10px}' +
        '.chat-form{display:flex;gap:8px;padding:12px;border-top:1px solid var(--line,#1e2a20)}' +
        '.chat-form input{flex:1;min-width:0;padding:11px 14px;border-radius:50px;border:1px solid var(--line,#1e2a20);background:#ffffff;color:#1a1a18;font:inherit}' +
        '.chat-form input:focus{outline:none;border-color:var(--green,#7ee96f)}' +
        '.chat-form button{padding:10px 16px;border-radius:50px;border:0;background:var(--green,#7ee96f);color:#061006;font:inherit;font-weight:bold;cursor:pointer}' +
        '.chat-p{margin:0 0 8px}' +
        '.chat-lead{color:#55524b;font-size:.85rem}' +
        '.chat-quote{margin:0;padding:8px 12px;border-left:3px solid var(--green,#7ee96f);background:#f1ede4;border-radius:0 10px 10px 0;white-space:pre-line}' +
        '.chat-msg.bot a{color:var(--green-text,#0b6614)}' +
        '.chat-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}' +
        '.chat-head .chat-title{display:flex;flex-direction:column;line-height:1.25}' +
        '.chat-list{margin:4px 0 8px;padding-left:18px}.chat-list li{margin-bottom:6px}' +
        '.chat-list strong{color:#1a1a18}' +
        '.chat-chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}' +
        '.chat-chip{padding:8px 12px;border-radius:50px;border:1px solid var(--line,#1e2a20);background:#ffffff;color:#2c2b27;' +
            'font:inherit;font-size:.85rem;cursor:pointer}' +
        '.chat-chip:hover{border-color:var(--green,#7ee96f);color:#1a1a18}' +
        // PHONES: the chat opens as its own full screen (like a messaging app) instead of a small floating panel,
        // and the button shrinks to a round icon so it doesn't cover the page
        // TABLETS AND PHONES: a small round icon in the corner, and room under the page so the last lines never sit beneath it
        '@media(max-width:1100px){' +
            '.chat-btn{right:14px;bottom:14px;width:52px;height:52px;padding:0;justify-content:center;border-radius:50%}' +
            '.chat-btn .chat-label{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}' +
            '.chat-btn>svg{width:24px;height:24px}' +
            'body{padding-bottom:76px}' +
        '}' +
        '@media(max-width:600px){' +
            '.chat-box{inset:0;right:0;bottom:0;width:100%;max-width:none;height:100%;height:100dvh;max-height:none;' +
                'border:0;border-radius:0;z-index:400}' +
            '.chat-head{padding:14px 16px;padding-top:calc(14px + env(safe-area-inset-top));touch-action:none}' +
            '.chat-box.closed{transform:translateY(100%)}' +
            '.chat-grab{display:block;position:absolute;left:50%;top:calc(5px + env(safe-area-inset-top));width:40px;height:4px;margin-left:-20px;border-radius:4px;background:#b9b2a4}' +
            '.chat-head button{font-size:2rem;width:44px;height:44px}' +
            '.chat-form{padding:10px 12px calc(10px + env(safe-area-inset-bottom))}' +
            '.chat-form input{font-size:16px}' +          // 16px stops iPhones zooming in on the box
            '.chat-msg{max-width:92%;font-size:1rem}' +
        '}';
    document.head.appendChild(css);

    // ---------- search ----------
    const STOP = new Set(('a an the and or but of to in on for with at by from is are was were be been being do does did ' +
        'can could you your yours we our ours us i me my it its this that these those what how who whom when where which ' +
        'why about have has had will would should shall may might must any some there their they them as if so not no ' +
        'yes just also into than then too very get got make made want need tell know please hi hello thanks thank ' +
        'offer offers offered provide provides available use using used work works anything something').split(' '));
    const ALIAS = { contact: ['email'], reach: ['email'], phone: ['email', 'call'], call: ['email', 'call'], calls: ['email', 'call'],
                    cancel: ['refund'], money: ['refund'], ml: ['machine', 'learning'], data: ['information', 'privacy'],
                    payment: ['pay', 'stripe'], payments: ['pay', 'stripe'], pay: ['payment'], founded: ['founder'],
                    owner: ['founder'], who: ['founder'], located: ['memphis', 'tennessee'], where: ['memphis'],
                    nonprofit: ['club'], nonprofits: ['club'],
                    dues: ['club'], rsvp: ['event', 'signup'], volunteer: ['club'], discount: ['50', 'off', 'club'],
                    discounts: ['50', 'off', 'club'], charity: ['nonprofit', 'club'] };

    function stem(w) {
        if (w.length <= 4) return w;
        if (/ies$/.test(w)) return w.slice(0, -3) + 'y';
        return w.replace(/(ing|ed|es|s)$/, '');
    }
    function words(text) {
        const out = [];
        (text.toLowerCase().match(/[a-z0-9]+/g) || []).forEach(function (w) {
            (ALIAS[w] || []).forEach(function (a) { if (a !== w) out.push(stem(a)); });
            if (STOP.has(w) || w.length < 2) return;
            out.push(stem(w));
        });
        return out;
    }

    let chunks = null, bm = null, vectors = null, model = null, loading = null;

    function buildBM25() {
        const docs = chunks.map(function (c) {   // the page title and section heading count double
            const t = words(c.title + ' ' + (c.heading || ''));
            return t.concat(t, words(c.text));
        });
        const df = {};
        docs.forEach(function (d) { new Set(d).forEach(function (w) { df[w] = (df[w] || 0) + 1; }); });
        const N = docs.length;
        const idf = {};
        Object.keys(df).forEach(function (w) { idf[w] = Math.log(1 + (N - df[w] + 0.5) / (df[w] + 0.5)); });
        const avg = docs.reduce(function (s, d) { return s + d.length; }, 0) / N;
        const tf = docs.map(function (d) { const m = {}; d.forEach(function (w) { m[w] = (m[w] || 0) + 1; }); return m; });
        const heads = chunks.map(function (c) { return new Set(words(c.heading || '')); });
        // every word on the site as written (most common first), so a typo can be matched to the word it was meant to be
        const seen = {};
        chunks.forEach(function (c) {
            ((c.title + ' ' + (c.heading || '') + ' ' + c.text).toLowerCase().match(/[a-z]{4,}/g) || [])
                .forEach(function (w) { if (!STOP.has(w)) seen[w] = (seen[w] || 0) + 1; });
        });
        // everyday words ("what", "your") go first, so "waht" becomes "what", not "wait"
        const spelled = Array.from(STOP).filter(function (w) { return w.length >= 4; })
            .concat(Object.keys(seen).sort(function (a, b) { return seen[b] - seen[a]; }));
        bm = { docs: docs, idf: idf, avg: avg, tf: tf, heads: heads, spelled: spelled, fixed: {} };
    }

    // "how much does a chatbto cost" -> "how much does a chatbot cost": each word the site doesn't use is swapped for
    // the closest word it does use (Fuzzy, above). Words it already knows, and short words, are left alone.
    function fixTypos(q) {
        return q.toLowerCase().replace(/[a-z]+/g, function (w) {
            if (w.length < 4 || STOP.has(w) || ALIAS[w] || bm.idf[stem(w)] !== undefined) return w;
            if (!(w in bm.fixed)) bm.fixed[w] = window.Fuzzy.closest(w, bm.spelled) || w;
            return bm.fixed[w];
        });
    }

    // Terms, Privacy and Returns use everyday words too ("Our services", "data"), so they only come first when the
    // question is actually about policies; otherwise their matches count for much less.
    const LEGAL_PAGE = /\/(terms|privacy|returns)\.html$/;
    const LEGAL_QUESTION = /\b(terms|privacy|polic(y|ies)|refunds?|returns?|cancel\w*|legal|liabilit\w*|warrant\w*|guarantee\w*|data|cookies?|robots?|bots?|captcha|turnstile|human|personal|information|law|dispute|bug ?fix\w*|own\w*|rights?)\b/i;

    function keywordSearch(q) {
        q = fixTypos(q);
        const legal = LEGAL_QUESTION.test(q);
        const qs = Array.from(new Set(words(q)));   // words not on the site count too, so off-topic questions don't match
        const total = qs.reduce(function (s, w) { return s + (bm.idf[w] || Math.log(1 + bm.docs.length)); }, 0);
        if (!total) return [];
        return chunks.map(function (c, i) {
            let score = 0, matched = 0;
            qs.forEach(function (w) {
                const f = bm.tf[i][w];
                if (!f) return;
                matched += bm.idf[w];
                score += bm.idf[w] * f * 2.2 / (f + 1.2 * (0.25 + 0.75 * bm.docs[i].length / bm.avg));
                if (bm.heads[i].has(w)) score += bm.idf[w] * 1.5;   // the section is about this word
            });
            if (LEGAL_PAGE.test(chunks[i].url)) score *= legal ? 1.6 : 0.35;
            else if (legal) score *= 0.5;       // a policy question: policy pages first
            return { i: i, score: score, coverage: matched / total };
        }).filter(function (h) { return h.coverage >= MIN_COVERAGE; })
          .sort(function (a, b) { return b.score - a.score; }).slice(0, 3);
    }

    async function semanticSearch(q) {
        const legal = LEGAL_QUESTION.test(q);
        const out = await model(q, { pooling: 'mean', normalize: true });
        const v = out.data;
        return vectors.map(function (row, i) {
            let s = 0;
            for (let j = 0; j < row.length; j++) s += row[j] * v[j];
            if (LEGAL_PAGE.test(chunks[i].url)) s += legal ? 0.05 : -0.12;
            else if (legal) s -= 0.05;
            return { i: i, score: s };
        }).filter(function (h) { return h.score >= MIN_SEMANTIC; })
          .sort(function (a, b) { return b.score - a.score; }).slice(0, 3);
    }

    // Cache Storage copy of the index: answer from the saved copy at once, refresh it quietly in the background
    const CACHE = 'as-chat-index-v1';
    function getJSON(url, ms) {
        const ctrl = 'AbortController' in window ? new AbortController() : null;
        const t = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms || 10000);   // never wait in silence
        const net = fetch(url, ctrl ? { signal: ctrl.signal, cache: 'no-cache' } : {}).then(function (r) {
            clearTimeout(t);
            if (!r.ok) throw new Error('http ' + r.status);
            if (window.caches) caches.open(CACHE).then(function (c) { c.put(url, r.clone()); }).catch(function () {});
            return r.json();
        });
        if (!window.caches) return net;
        return caches.open(CACHE).then(function (c) { return c.match(url); }).then(function (hit) {
            if (!hit) return net;
            net.catch(function () {});                // the saved copy is used; the fresh one replaces it for next time
            return hit.json();
        }, function () { return net; });
    }

    function load() {   // the index only: small and fast. The model is started separately, after the chat opens.
        if (loading) return loading;
        loading = getJSON(INDEX + 'chunks.json').then(function (data) {
            chunks = data;
            buildBM25();
        });
        loading.catch(function () { loading = null; });   // a failed load can be retried next question
        return loading;
    }

    let modelStarted = false;
    function warmModel() {   // MiniLM (~23 MB): only once the chat is open, never with data saver on
        if (modelStarted || (navigator.connection && navigator.connection.saveData)) return;
        modelStarted = true;
        ['https://cdn.jsdelivr.net', 'https://huggingface.co'].forEach(function (o) {
            const l = document.createElement('link'); l.rel = 'preconnect'; l.href = o; l.crossOrigin = 'anonymous';
            document.head.appendChild(l);
        });
        load().then(function () {
            return getJSON(INDEX + 'vectors.json', 20000);
        }).then(function (vj) {
            if (!vj || !chunks || vj.vectors.length !== chunks.length) return;
            return import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2').then(function (t) {
                return t.pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
            }).then(function (m) { model = m; vectors = vj.vectors; });   // later questions use it from here on
        }).catch(function () { model = null; modelStarted = false; });  // keyword search keeps working without it
    }

    function passage(text) {
        let t = text.replace(/\s+\n/g, '\n').trim();
        // drop small page labels at the top of a section ("LEGAL", "Effective November 4, 2026")
        t = t.replace(/^(?:(?:[A-Z0-9&·' -]{2,40}|Effective [^\n]{0,40})\n)+/, '').trim();
        if (/^[a-z]/.test(t)) {                    // starts mid-sentence (chunk overlap): skip to the next line or sentence
            const cut = t.search(/\n|\. /);
            if (cut > -1 && cut < 120) t = t.slice(cut + 1).trim();
        }
        if (t.length > 420) {
            const end = t.lastIndexOf('. ', 420);
            t = t.slice(0, end > 200 ? end + 1 : 420).trim() + (end > 200 ? '' : '…');
        }
        return t;
    }

    // "What do you do?", "What services do you offer?", "Who are you?": questions about the company as a whole.
    // They have almost no searchable words, so they get the list of services straight from the Services page.
    const ABOUT_US = /\b(you|your|y'?all|abstraction|company|business|team)\b/i;
    const GENERAL = new Set(['servic', 'service', 'offer', 'product', 'help', 'build', 'make', 'sell', 'provide', 'company',
                             'business', 'abstraction', 'solution', 'team', 'about', 'kind', 'type', 'thing', 'stuff']);
    function isOverview(q) {
        if (!/\b(what|who|tell|about|services?|offer\w*|do you do)\b/i.test(q)) return false;
        if (!ABOUT_US.test(q) && !/\bservices?\b/i.test(q)) return false;
        return words(q).filter(function (w) { return !GENERAL.has(w); }).length === 0;
    }
    function overview() {
        const services = [];
        chunks.forEach(function (c) {
            if (!/\/services\.html$/.test(c.url) || !c.heading || /made simple|not sure|recipes/i.test(c.heading)) return;
            if (services.some(function (s) { return s.heading === c.heading; })) return;
            services.push(c);
        });
        return services;
    }

    async function answer(q) {
        await load();
        if (isOverview(q)) return { overview: overview(), hits: [], notes: [] };
        // "Do you build websites?": answer from the sections that are about websites
        if (/\bwebsites?\b|\bweb ?sites?\b/i.test(q) && /\b(build|make|design|do|create|offer|help)\b/i.test(q)) {
            const about = chunks.filter(function (c) { return /website/i.test(c.heading || ''); });
            about.sort(function (a, b) { return (/\.com\/$/.test(b.url) ? 1 : 0) - (/\.com\/$/.test(a.url) ? 1 : 0); });   // homepage first
            if (about.length) return { hits: about.slice(0, 3), notes: [] };
        }
        let hits = [];
        if (model) {
            try { hits = await semanticSearch(q); } catch (e) { hits = []; }
        }
        if (!hits.length) hits = keywordSearch(q);
        const notes = [];
        if (/\b(quote|quotes|estimate|estimates)\b/i.test(q) && /\b(how|where|get|can i|want|need|request)\b/i.test(q))
            return { hits: [], notes: [{ text: 'Describe your project in the free instant quote on our homepage and you get an ' +
                'estimate in seconds. Like it? Tap "Accept this quote" to open the order form with everything filled in.',
                href: BASE + 'index.html#quote', link: 'Get a free quote' }] };
        if (/\b(price|prices|pricing|cost|costs|how much|charge|rate|rates|fee|fees|expensive|cheap|budget)\b/i.test(q))
            notes.push({ text: 'We don\'t list prices. The free instant quote gives you an estimate in seconds.', href: BASE + 'index.html#quote', link: 'Get a free quote' });
        if (/\b(call|calls|phone|meeting|meet|zoom)\b/i.test(q))
            notes.push({ text: 'Call or book: ' + PHONE + '. An AI receptionist answers and can book a free consultation. Or email ' + EMAIL + '.',
                         href: 'tel:' + PHONE_TEL, link: 'Call ' + PHONE });
        return { hits: hits.map(function (h) { return chunks[h.i]; }), notes: notes };   // chunk objects, best first
    }

    // ---------- chat window ----------
    const btn = document.createElement('button');
    btn.className = 'chat-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Ask our site');
    btn.setAttribute('data-af', 'btn accent');        // same highlight, spring and bounce as every other button (float.js, feel.js)
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>' +
                    '<span class="chat-label">Ask our site</span>';

    const box = document.createElement('div');
    box.className = 'chat-box closed';
    box.hidden = true;
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Site assistant');
    box.innerHTML =
        '<div class="chat-head"><span class="chat-grab" aria-hidden="true"></span>' +
            '<span class="chat-avatar"></span><span class="chat-title">Ask Gideon!</span>' +
            '<button type="button" aria-label="Close chat">&times;</button></div>' +
        '<div class="chat-log" aria-live="polite"></div>' +
        '<form class="chat-form">' +
            '<label class="chat-sr" for="chatInput">Your question</label>' +
            '<input id="chatInput" type="text" maxlength="300" autocomplete="off" placeholder="Ask about our services…" required>' +
            '<button type="submit">Send</button>' +
        '</form>';

    function ready() { document.body.append(btn, box); }
    if (document.body) ready();                       // the button shows as soon as the page can paint
    else document.addEventListener('DOMContentLoaded', ready);

    const log = box.querySelector('.chat-log');
    const form = box.querySelector('form');
    const input = box.querySelector('input');

    function el(tag, cls, text) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text) e.textContent = text;
        return e;
    }
    function link(href, text) {
        const a = el('a', '', text);
        a.href = href;
        return a;
    }
    // Follow-along: the log sticks to the newest text while you're at the bottom. Scroll up to read
    // something and it leaves you there; scroll back to the bottom and it follows again.
    let following = true;
    log.addEventListener('scroll', function () {
        following = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    }, { passive: true });
    function pin() { if (following) log.scrollTop = log.scrollHeight; }

    function say(cls, text) {
        const m = el('div', 'chat-msg ' + cls, text);
        log.appendChild(m);
        if (cls === 'me') following = true;          // you just asked something: show the reply as it comes
        pin();
        return m;
    }

    const phone = window.matchMedia('(max-width: 600px)');
    const SUGGESTIONS = ['What do you do?', 'Nonprofit discount', 'How do refunds work?', 'How do I get a quote?'];

    // Open/close animate with CSS transitions, so a quick close-then-reopen just reverses from wherever it is.
    let hideTimer = null, chatWatcher = null;
    function openChat() {
        clearTimeout(hideTimer);
        box.hidden = false;
        box.getBoundingClientRect();              // start the transition from the closed state
        box.classList.remove('closed');
        box.style.transform = '';
        btn.hidden = true;
        if (!chatWatcher && window.UX && UX.closeWatch) chatWatcher = UX.closeWatch(function () { chatWatcher = null; closeChat(); });
        if (phone.matches) document.documentElement.style.overflow = 'hidden';   // the page behind stays still
        load().catch(function () {});
        warmModel();
        loadGideon();
        if (!log.children.length) {
            // Gideon says up front that he's automated and answers from our website
            const hi = say('bot', 'Hi, I\'m Gideon, Abstraction Solutions\' automated assistant. I answer from our website. ' +
                                  'Ask me anything, or tap a question:');
            const chips = el('div', 'chat-chips');
            SUGGESTIONS.forEach(function (text) {
                const chip = el('button', 'chat-chip', text);
                chip.type = 'button';
                chip.addEventListener('click', function () { ask(text); });
                chips.appendChild(chip);
            });
            hi.appendChild(chips);
        }
        if (!phone.matches) input.focus();   // on phones, don't pop the keyboard over the suggestions
    }
    function closeChat() {
        box.classList.add('closed');
        box.style.transform = '';
        clearTimeout(hideTimer);
        hideTimer = setTimeout(function () { box.hidden = true; }, 240);
        if (chatWatcher) { chatWatcher.done(); chatWatcher = null; }
        btn.hidden = false;
        document.documentElement.style.overflow = '';
        btn.focus();
    }
    btn.addEventListener('click', openChat);
    window.SiteChat = { open: openChat, close: closeChat };

    // PHONES: drag the chat's top bar down to dismiss it (it follows your finger; let go early and it springs back)
    (function () {
        const head = box.querySelector('.chat-head');
        let y0 = null, dy = 0, t0 = 0;
        head.addEventListener('touchstart', function (e) {
            if (!phone.matches || e.target.closest('button')) return;
            y0 = e.touches[0].clientY; dy = 0; t0 = performance.now();
        }, { passive: true });
        head.addEventListener('touchmove', function (e) {
            if (y0 === null) return;
            // down follows your finger; up meets resistance (rubber band) instead of a hard stop
            const raw = e.touches[0].clientY - y0;
            dy = raw >= 0 ? raw : -Math.min(28, Math.sqrt(-raw) * 3);
            box.style.transition = 'none';
            box.style.transform = 'translateY(' + dy + 'px)';
        }, { passive: true });
        function end() {
            if (y0 === null) return;
            const fast = dy / Math.max(1, performance.now() - t0) > 0.5;
            box.style.transition = '';
            if (dy > innerHeight * 0.25 || (fast && dy > 30)) closeChat(); else box.style.transform = '';   // springs back
            y0 = null;
        }
        head.addEventListener('touchend', end); head.addEventListener('touchcancel', end);
    })();
    box.querySelector('.chat-head button').addEventListener('click', closeChat);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !box.hidden) closeChat(); });

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        ask(input.value.trim());
    });

    // Junk and floods get a short reply instead of a search (the same checks the server runs on quotes and orders)
    const askTimes = [];
    function junkQuestion(q) {
        const letters = (q.match(/\p{L}/gu) || []).length, words = q.toLowerCase().match(/\p{L}{2,}/gu) || [];
        const long = words.filter(function (w) { return w.length >= 5; });
        return letters < Math.max(2, q.length * 0.45) || /(.)\1{7,}/.test(q) ||
            (q.match(/https?:\/\/|www\./gi) || []).length > 1 ||
            (words.length >= 8 && new Set(words).size < words.length / 5) ||
            (long.length >= 3 && long.filter(function (w) { return !/[aeiouyáéíóúàèìòùäëïöü]/.test(w); }).length / long.length > 0.4);
    }
    async function ask(q) {
        if (q.length < 2) return;
        const now = Date.now();
        while (askTimes.length && now - askTimes[0] > 60000) askTimes.shift();
        if (askTimes.length && now - askTimes[askTimes.length - 1] < 1200) return;     // a double press, or holding Enter
        if (askTimes.length >= 15) { say('bot', 'That\'s a lot of questions at once. Give me a minute, then ask again.'); pin(); return; }
        askTimes.push(now);
        say('me', q);
        input.value = '';
        if (junkQuestion(q)) { say('bot', 'Ask me a question in words and I\'ll look it up on the site.'); pin(); return; }
        const m = say('bot', '');
        if (window.CrisisSupport && CrisisSupport.test(q)) {      // help first, no search results
            m.appendChild(CrisisSupport.card());
            pin();
            return;
        }
        window.trackEvent && trackEvent('chat-question');

        // Gideon's thinking dots show while the search runs; the answer starts the moment it's ready
        // (with a brief minimum so the dots don't just flicker)
        const G = window.Gideon;
        const stopThinking = G ? G.thinking(m) : function () {};
        if (avatar) avatar.think(true);
        pin();
        let res = null;
        await Promise.all([
            answer(q).then(function (r) { res = r; }, function () { res = null; }),
            promptProcess()
        ]);
        stopThinking();
        if (avatar) avatar.think(false);
        if (!res) {
            m.classList.add('chat-error');
            m.textContent = 'Sorry, I couldn\'t reach the site\'s search just now. Check your connection and ask again, ' +
                            'or email ' + EMAIL + '.';
            pin();
            return;
        }
        if (res.overview && res.overview.length) {
            m.appendChild(el('p', 'chat-p', 'We help people and businesses put AI to work. What we do:'));
            const list = el('ul', 'chat-list');
            res.overview.forEach(function (s) {
                const li = el('li');
                li.appendChild(el('strong', '', s.heading + ': '));
                const first = passage(s.text).split(/\.\s/)[0].replace(/\.$/, '');   // just the first sentence
                li.appendChild(document.createTextNode(first + '.'));
                list.appendChild(li);
            });
            m.appendChild(list);
            const src = el('div', 'chat-src', 'From: ');
            src.appendChild(link(BASE + 'services.html', 'Services'));
            src.appendChild(link(BASE + 'index.html#quote', 'Get a free quote'));
            m.appendChild(src);
            await reply(m);
            return;
        }
        res.notes.forEach(function (n) {
            const p = el('p', 'chat-p', n.text + ' ');
            if (n.href) p.appendChild(link(n.href, n.link));
            m.appendChild(p);
        });
        if (res.hits.length) {
            const top = res.hits[0];
            m.appendChild(el('p', 'chat-p chat-lead', 'Here\'s what our site says:'));
            m.appendChild(el('blockquote', 'chat-quote', passage(top.text)));
            const src = el('div', 'chat-src', 'From: ');
            src.appendChild(link(top.url, top.title + (top.heading && top.heading !== top.title ? ' › ' + top.heading : '')));
            m.appendChild(src);
            const more = [];
            res.hits.slice(1).forEach(function (h) {
                if (h.url !== top.url && more.every(function (x) { return x.url !== h.url; })) more.push(h);
            });
            if (more.length) {
                const rel = el('div', 'chat-src', 'Related: ');
                more.forEach(function (h) { rel.appendChild(link(h.url, h.title)); });
                m.appendChild(rel);
            }
        } else if (!res.notes.length) {
            const p = el('p', 'chat-p', 'I couldn\'t find that on our website. For a project estimate, try the ');
            p.appendChild(link(BASE + 'index.html#quote', 'free instant quote'));
            p.appendChild(document.createTextNode(', or email ' + EMAIL + '.'));
            m.appendChild(p);
        }
        await reply(m);
        if (!phone.matches) input.focus();
    }

    // A short beat for the thinking dots: runs alongside the search (Promise.all above), so it only
    // matters when the search is near-instant. (It used to be a fixed 2.5 seconds.)
    function promptProcess() {
        return new Promise(function (resolve) { setTimeout(resolve, 350); });
    }

    // Shows a finished answer one word at a time, and Gideon's mouth moves with each word.
    // The log follows the words as they appear, unless you've scrolled up (see pin()).
    function reply(m) {
        if (!window.Gideon) { pin(); return Promise.resolve(); }
        return Gideon.typeOut(m, {
            pin: pin,
            onWord: function (w, i) { if (avatar && i % 2 === 0) avatar.talk(); }
        }).then(pin);
    }

    // Gideon's face: small in the chat's header, and popping up over the button on hover (gideon.js)
    let avatar = null;
    function meetGideon() {
        if (!window.Gideon || avatar) return;
        avatar = Gideon.face(34);
        avatar.smile(true);
        box.querySelector('.chat-avatar').appendChild(avatar.el);
        Gideon.attachPeek(btn);
    }
    if (window.Gideon) meetGideon(); else document.addEventListener('gideon-ready', meetGideon, { once: true });

    // gideon.js isn't needed to show the page: load it on first hover, focus or tap of the button,
    // when the chat opens, or when the browser is idle after the page has loaded, whichever comes first
    let gideonAsked = false;
    function loadGideon() {
        if (gideonAsked || window.Gideon) return;
        gideonAsked = true;
        const s = document.createElement('script');
        s.src = BASE + (CHAT_MIN ? 'gideon.min.js' : 'gideon.js');
        s.onerror = function () { gideonAsked = false; };   // the chat still works without the face
        document.head.appendChild(s);
    }
    ['pointerenter', 'focus', 'touchstart'].forEach(function (ev) { btn.addEventListener(ev, loadGideon, { once: true, passive: true }); });
    window.addEventListener('load', function () {
        if ('requestIdleCallback' in window) requestIdleCallback(loadGideon, { timeout: 4000 });
        else setTimeout(loadGideon, 2500);
    });
})();
