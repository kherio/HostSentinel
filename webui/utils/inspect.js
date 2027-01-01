// Inspect apps: capture which domains each app asks for and show what would be blocked
import { exec, listPackages, getPackagesInfo } from 'kernelsu-alt';
import { moduleDirectory, shQuote, showPrompt, basePath } from './util.js';
import { getString } from './language.js';
import { openRowMenu } from './menu.js';
import { allowDomains } from './allow.js';

const SH = `sh ${moduleDirectory}/HostSentinel.sh`;
let timer = null;
let conns = [];      // {uid, secs, proto, port, ip} reached by IP
let dataOn = [];     // capture with the blocking active (to compare)
let data = [];       // {uid, count, blocked, name}
let names = {};      // uid -> label
let current = null;  // uid being shown, null = app list
let query = '';      // search filter
let capturedAt = 0;  // epoch of the last capture
let running = false;
let shownCmp = false; // the comparison of a finished capture is offered once
let leftApp = false; // the user went back to the full list during a one-app capture
let secs = 60;       // selected duration
let picking = false; // choosing the app to capture
let apps = [];       // installed user apps for the picker: {uid, pkg, label}
const labels = {};   // uid -> app label

const $ = id => document.getElementById(id);

const FUNCTIONAL = /(^|[.-])(api|auth|login|account|accounts|sso|token|cdn|static|config|update|push|fcm|firebase|play|gstatic|googleapis|img|images|media|app|www|m)([.-]|\d|$)/;
const TRACKER = /(ads?|adservice|adsystem|doubleclick|track|analytics|metrics|telemetry|pixel|beacon|crash|stats?|appsflyer|adjust|branch|moat|taboola|outbrain)/;

// blocked domains of an app ordered by how likely they are to be needed
function suspects(uid) {
    const tokens = (firstPkg(uid) || '').split('.').filter(t => t.length >= 4 && !['android', 'google', 'mobile', 'free'].includes(t));
    return data.filter(e => e.uid === uid && e.blocked).map(e => {
        let score = Math.min(2, Math.log10(e.count + 1)), why = '';
        if (tokens.some(t => e.name.includes(t))) { score += 5; why = 'assist_why_name'; }
        if (FUNCTIONAL.test(e.name)) { score += 3; why ||= 'assist_why_func'; }
        if (TRACKER.test(e.name)) { score -= 4; why = 'assist_why_track'; }
        return { ...e, score, why };
    }).sort((a, b) => b.score - a.score).slice(0, 6);
}

// public encrypted-DNS resolvers: an app talking to them skips the hosts file completely
const DOH = /^(8\.8\.8\.8|8\.8\.4\.4|1\.1\.1\.1|1\.0\.0\.1|9\.9\.9\.\d+|149\.112\.112\.\d+|208\.67\.22[02]\.22[02]|94\.140\.1[45]\.\d+|45\.90\.(28|30)\.\d+|2001:4860:4860|2606:4700:4700)/;
const isDoh = c => c.port === 853 || (c.port === 443 && DOH.test(c.ip));

function connSection(list) {
    const mine = conns.filter(c => c.uid === current).slice(0, 25);
    if (!mine.length) return;
    const h = document.createElement('div');
    h.className = 'inspect-conn-title';
    h.textContent = getString('inspect_conn_title');
    list.appendChild(h);
    if (mine.some(isDoh)) {
        const w = document.createElement('div');
        w.className = 'inspect-conn-warn';
        w.textContent = getString('inspect_conn_warn');
        list.appendChild(w);
    }
    mine.forEach(c => {
        const b = document.createElement('span');
        if (isDoh(c)) { b.className = 'inspect-badge b'; b.textContent = 'DoH/DoT'; }
        list.appendChild(row(`${c.ip}:${c.port}`, getString('inspect_conn_sub', c.secs, c.proto + (c.port === 443 && c.proto === 'udp' ? ' (QUIC)' : '')), () => {}, b.textContent ? b : null));
    });
}

function compareText(uid) {
    const a = data.filter(e => e.uid === uid), b = dataOn.filter(e => e.uid === uid);
    if (!b.length) return '';
    const q1 = a.reduce((n, e) => n + e.count, 0), q2 = b.reduce((n, e) => n + e.count, 0);
    const names = new Set(a.map(e => e.name));
    const extra = b.filter(e => !names.has(e.name)).length;
    let t = getString('assist_cmp', a.length, q1, b.length, q2, extra);
    t += ' ' + getString(q2 < q1 * 0.5 ? 'assist_cmp_low' : 'assist_cmp_ok');
    return t;
}

function launch(uid) {
    const pkg = firstPkg(uid);
    if (pkg) exec(`monkey -p ${shQuote(pkg)} -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1`);
}

function openAssist() {
    const uid = current;
    if (uid === null) return;
    const dlg = $('assist-dialog');
    const box = $('assist-list');
    box.innerHTML = '';
    const sus = suspects(uid);
    $('assist-cmp').textContent = compareText(uid);
    $('assist-msg').textContent = getString(sus.length ? 'assist_msg' : 'assist_none');
    sus.forEach((e, i) => {
        const l = document.createElement('label');
        l.className = 'assist-item';
        const c = document.createElement('input');
        c.type = 'checkbox';
        c.checked = i < 3 && e.score >= 3;
        c.value = e.name;
        const t = document.createElement('span');
        t.textContent = e.name + (e.why ? ' · ' + getString(e.why) : '');
        l.append(c, t);
        box.appendChild(l);
    });
    const picked = () => [...box.querySelectorAll('input:checked')].map(c => c.value);
    $('assist-allow').style.display = sus.length ? '' : 'none';
    $('assist-allow').onclick = async () => {
        const ds = picked();
        if (!ds.length) return;
        dlg.close();
        if (await allowDomains(ds, 60)) { data.forEach(x => { if (ds.includes(x.name)) x.blocked = false; }); render(); launch(uid); }
    };
    $('assist-compare').onclick = () => { dlg.close(); start(300, uid, firstPkg(uid), true); };
    dlg.show();
}

async function loadNames() {
    names = {};
    const r = await exec('cmd package list packages -U 2>/dev/null');
    r.stdout.split('\n').forEach(l => {
        const m = l.match(/package:(\S+)\s+uid:(\d+)/);
        if (m) names[m[2]] = names[m[2]] ? names[m[2]] + ', ' + m[1] : m[1];
    });
}

function firstPkg(uid) { return (names[uid] || '').split(', ')[0]; }

function icon(uid) {
    const img = document.createElement('img');
    img.className = 'inspect-icon';
    const pkg = firstPkg(uid);
    if (pkg) img.src = `ksu://icon/${pkg}`;
    img.onerror = () => { img.style.display = 'none'; };
    return img;
}

function label(uid) {
    // shared uid with a cryptic list of packages, and the app most lookups go through
    if ((names[uid] || '').split(', ').includes('com.google.android.gms')) return getString('inspect_gms');
    return labels[uid] || names[uid] || (uid === '0' ? 'root' : uid === '1000' ? 'system' : `uid ${uid}`);
}

async function loadApps() {
    if (apps.length) return;
    try {
        // old managers never answer these calls: give up after a moment and use the shell
        const wait = p => Promise.race([p, new Promise((_, rej) => setTimeout(rej, 2500))]);
        const pkgs = await wait(listPackages('user'));
        const info = await wait(getPackagesInfo(pkgs));
        apps = info.map(i => ({ uid: String(i.uid), pkg: i.packageName, label: i.appLabel || i.packageName }));
    } catch {
        const r = await exec('cmd package list packages -3 -U 2>/dev/null');
        apps = r.stdout.split('\n').map(l => l.match(/package:(\S+)\s+uid:(\d+)/)).filter(Boolean)
            .map(m => ({ uid: m[2], pkg: m[1], label: m[1] }));
    }
    apps.forEach(a => { labels[a.uid] = a.label; });
    apps.sort((a, b) => a.label.localeCompare(b.label));
}

async function loadResult() {
    const r = await exec(`cat ${basePath}/inspect_result 2>/dev/null; true`);
    const t = await exec(`stat -c %Y ${basePath}/inspect_result 2>/dev/null`);
    capturedAt = parseInt(t.stdout.trim()) || 0;
    if (capturedAt < 1e9) capturedAt = 0;
    const c = await exec(`cat ${basePath}/inspect_result_conn 2>/dev/null; true`);
    conns = c.stdout.split('\n').map(l => l.trim().split(' ')).filter(a => a.length === 5)
        .map(([uid, secs, proto, port, ip]) => ({ uid, secs: +secs, proto, port: +port, ip }));
    const o = await exec(`cat ${basePath}/inspect_result_on 2>/dev/null; true`);
    dataOn = o.stdout.split('\n').map(l => l.trim().split(' ')).filter(a => a.length >= 4)
        .map(([uid, count, , ...n]) => ({ uid, count: +count, name: n.join(' ') }));
    data = r.stdout.split('\n').map(l => l.trim().split(' ')).filter(a => a.length >= 4)
        .map(([uid, count, kind, ...n]) => ({ uid, count: +count, blocked: kind === 'B', name: n.join(' ') }));
}

function row(title, sub, onClick, extra, lead) {
    const d = document.createElement('div');
    d.className = 'inspect-row';
    if (lead) d.appendChild(lead);
    d.insertAdjacentHTML('beforeend', '<div class="inspect-main"><div class="inspect-title"></div><div class="inspect-sub"></div></div>');
    d.querySelector('.inspect-title').textContent = title;
    d.querySelector('.inspect-sub').textContent = sub;
    if (extra) d.appendChild(extra);
    d.onclick = onClick;
    return d;
}

function when() {
    if (!capturedAt) return '';
    return getString('inspect_last', new Date(capturedAt * 1000).toLocaleString(document.documentElement.lang || undefined, { dateStyle: 'medium', timeStyle: 'short' }));
}

async function blockMany(domains) {
    const ok = (await exec(`${SH} --blacklist ${domains.map(shQuote).join(' ')}`)).errno === 0;
    showPrompt(getString(ok ? 'inspect_block_done' : 'query_remove_error', domains.length > 1 ? `${domains.length}` : domains[0]), ok);
    if (ok) { data.forEach(x => { if (domains.includes(x.name)) x.blocked = true; }); render(); }
}

function confirmBlockAll(domains) {
    const dlg = $('inspect-confirm');
    $('inspect-confirm-msg').textContent = getString('inspect_block_all_msg', domains.length);
    $('inspect-confirm-ok').onclick = () => { dlg.close(); blockMany(domains); };
    dlg.show();
}

function renderPicker() {
    const list = $('inspect-list');
    list.innerHTML = '';
    $('inspect-back').style.display = '';
    $('inspect-new').style.display = 'none';
    $('inspect-start').style.display = 'none';
    $('inspect-search').style.display = '';
    $('inspect-last').textContent = getString('inspect_pick');
    $('inspect-block-all').style.display = 'none';
    $('inspect-title').textContent = getString('inspect_item');
    const q = query.trim().toLowerCase();
    apps.filter(a => !q || a.label.toLowerCase().includes(q) || a.pkg.toLowerCase().includes(q)).forEach(a => {
        const img = document.createElement('img');
        img.className = 'inspect-icon';
        img.src = `ksu://icon/${a.pkg}`;
        img.onerror = () => { img.style.display = 'none'; };
        list.appendChild(row(a.label, a.pkg, () => running ? followApp(a) : start(300, a.uid, a.pkg), null, img));
    });
}

// capture already running: it records every app, so just open the chosen one and show it
function followApp(a) {
    picking = false;
    leftApp = true;
    current = a.uid;
    launch(a.uid);
    render();
}

function render() {
    if (picking) { renderPicker(); return; }
    const list = $('inspect-list');
    list.innerHTML = '';
    $('inspect-back').style.display = current === null ? 'none' : '';
    $('inspect-start').style.display = 'none';
    $('inspect-new').style.display = current === null && data.length && !picking ? '' : 'none';
    $('inspect-search').style.display = data.length && current === null ? '' : 'none';
    $('inspect-last').textContent = current === null && data.length ? when() : '';
    $('inspect-block-all').style.display = 'none';
    $('inspect-title').textContent = current === null ? getString('inspect_item') : label(current);
    if (!data.length) { list.textContent = getString('inspect_empty'); return; }
    const q = query.trim().toLowerCase();
    if (current === null) {
        const apps = {};
        data.forEach(e => {
            const a = apps[e.uid] ||= { uid: e.uid, total: 0, blocked: 0, hit: false };
            a.total += e.count;
            if (e.blocked) a.blocked += 1;
            if (q && e.name.includes(q)) a.hit = true;
        });
        Object.values(apps)
            .filter(a => !q || label(a.uid).toLowerCase().includes(q) || a.hit)
            .sort((a, b) => b.total - a.total)
            .forEach(a => {
                list.appendChild(row(label(a.uid), getString('inspect_app_sub', a.total, a.blocked), () => { current = a.uid; render(); }, null, icon(a.uid)));
            });
        return;
    }
    const mine = data.filter(e => e.uid === current);
    if (!mine.length) { list.textContent = getString('inspect_none_app'); connSection(list); return; }
    const help = document.createElement('div');
    const hb = document.createElement('md-text-button');
    hb.textContent = getString('assist_btn');
    hb.onclick = () => openAssist();
    help.appendChild(hb);
    list.appendChild(help);
    const open = mine.filter(e => !e.blocked).map(e => e.name);
    const bAll = $('inspect-block-all');
    if (open.length > 1) {
        bAll.style.display = '';
        bAll.textContent = getString('inspect_block_all', open.length);
        bAll.onclick = () => confirmBlockAll([...new Set(open)]);
    }
    mine.sort((a, b) => (b.blocked - a.blocked) || (b.count - a.count)).forEach(e => {
        const badge = document.createElement('span');
        badge.className = 'inspect-badge ' + (e.blocked ? 'b' : 'a');
        badge.textContent = getString(e.blocked ? 'inspect_blocked' : 'inspect_allowed');
        const setState = v => { data.forEach(x => { if (x.name === e.name) x.blocked = v; }); render(); };
        const block = () => blockMany([e.name]);
        const unblock = async () => { if (await allowDomains([e.name], 0)) setState(false); };
        const r = row(e.name, `${e.count}×`, () => {
            openRowMenu(r, e.blocked
                ? [{ icon: 'check', label: getString('allow_always'), run: unblock },
                   { icon: 'timer', label: getString('allow_one_hour'), run: async () => { if (await allowDomains([e.name], 60)) setState(false); } }]
                : [{ icon: 'pause', label: getString('inspect_block'), run: block }]);
        }, badge);
        badge.style.cursor = 'pointer';
        badge.onclick = ev => { ev.stopPropagation(); (e.blocked ? unblock : block)(); };
        list.appendChild(r);
    });
    connSection(list);
}

function setRunning(on, left = 0) {
    running = on;
    $('inspect-stop').style.display = on ? '' : 'none';
    $('inspect-start').style.display = 'none';
    $('inspect-status').textContent = on ? getString('inspect_running', left) : '';
}

async function poll() {
    const r = await exec(`cat ${basePath}/inspect_state 2>/dev/null; date +%s`);
    const [st, now] = r.stdout.trim().split('\n');
    const [state, end, uid, mode] = (st || '').split(' ');
    if (state === 'running' && +end > 0 && +now < +end + 10) {
        picking = false;
        setRunning(true, Math.max(0, +end - +now));
        // live view: refresh the list every couple of seconds
        await loadNames();
        await loadResult();
        if (uid && !leftApp) current = uid;
        render();
        timer = setTimeout(poll, 2000);
    } else {
        timer = null;
        const wasRunning = running;
        setRunning(false);
        await loadResult();
        await loadNames();
        if (!wasRunning && !picking) current = uid && data.some(e => e.uid === uid) ? uid : null;
        if (!picking && state === 'done' && mode === 'keep' && uid && !shownCmp) { shownCmp = true; current = uid; render(); openAssist(); return; }
        if (!data.length && !wasRunning && !picking) { await loadApps(); picking = true; query = ''; $('inspect-search').value = ''; }
        render();
    }
}

// private DNS hides the names: offer to switch it off for the capture (the script restores it)
async function askDns() {
    let mode;
    try { mode = (await exec('settings get global private_dns_mode 2>/dev/null')).stdout.trim(); } catch { mode = ''; }
    if (mode === 'off') return 'keep';
    return new Promise(resolve => {
        const dlg = $('inspect-dns-dialog');
        let done = false;
        const finish = v => { if (done) return; done = true; dlg.close(); resolve(v); };
        $('inspect-dns-off').onclick = () => finish('dnsoff');
        $('inspect-dns-keep').onclick = () => finish('keep');
        dlg.addEventListener('closed', () => finish('cancel'), { once: true });
        dlg.show();
    });
}

async function start(seconds, uid = '', pkg = '', keep = false) {
    const dns = await askDns();
    if (dns === 'cancel') return;
    const r = await exec(`${SH} --inspect-app ${seconds} ${uid || '-'} ${dns === 'dnsoff' ? 'dnsoff' : '-'} ${keep ? 'keep' : ''}`, { env: { WEBUI_QUIET: 'true' } });
    const out = r.stdout.trim();
    if (out === 'started' || out === 'busy') {
        showPrompt(getString('inspect_hint'), true, 4000);
        // open the app so the capture follows what it does; coming back shows its domains
        if (pkg && out === 'started') exec(`monkey -p ${shQuote(pkg)} -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1`);
        picking = false;
        shownCmp = false;
        if (!keep) data = [];
        leftApp = false;
        current = uid || null;
        setRunning(true, seconds);
        clearTimeout(timer);
        timer = setTimeout(poll, 1500);
    } else {
        showPrompt(getString(out === 'unsupported' ? 'inspect_unsupported' : out === 'paused' ? 'inspect_paused' : 'inspect_failed'), false);
    }
}

export function openInspect() {
    const dialog = $('inspect-dialog');
    current = null;
    query = '';
    $('inspect-search').value = '';
    $('inspect-search').oninput = ev => { query = ev.target.value; render(); };
    dialog.show();
    picking = false;
    $('inspect-new').onclick = async () => { await loadApps(); picking = true; query = ''; $('inspect-search').value = ''; render(); };
    $('inspect-back').onclick = () => {
        if (!data.length) { $('inspect-dialog').close(); return; }
        picking = false; leftApp = true; current = null; render();
    };
    $('inspect-stop').onclick = () => exec(`${SH} --inspect-stop`);
    const chips = document.querySelectorAll('#inspect-start [data-secs]');
    chips.forEach(b => {
        b.classList.toggle('sel', +b.dataset.secs === secs);
        b.onclick = () => { secs = +b.dataset.secs; chips.forEach(c => c.classList.toggle('sel', c === b)); };
    });
    $('inspect-all').onclick = () => start(secs);
    $('inspect-one').onclick = async () => { await loadApps(); picking = true; query = ''; $('inspect-search').value = ''; render(); };
    dialog.addEventListener('closed', () => { clearTimeout(timer); timer = null; }, { once: true });
    poll();
}
