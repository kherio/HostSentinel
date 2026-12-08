// Inspect apps: capture which domains each app asks for and show what would be blocked
import { exec } from 'kernelsu-alt';
import { moduleDirectory, shQuote, showPrompt, basePath } from './util.js';
import { getString } from './language.js';
import { openRowMenu } from './menu.js';
import { allowDomains } from './allow.js';

const SH = `sh ${moduleDirectory}/HostSentinel.sh`;
let timer = null;
let data = [];       // {uid, count, blocked, name}
let names = {};      // uid -> label
let current = null;  // uid being shown, null = app list

const $ = id => document.getElementById(id);

async function loadNames() {
    names = {};
    const r = await exec('cmd package list packages -U 2>/dev/null');
    r.stdout.split('\n').forEach(l => {
        const m = l.match(/package:(\S+)\s+uid:(\d+)/);
        if (m) names[m[2]] = names[m[2]] ? names[m[2]] + ', ' + m[1] : m[1];
    });
}

function label(uid) {
    return names[uid] || (uid === '0' ? 'root' : uid === '1000' ? 'system' : `uid ${uid}`);
}

async function loadResult() {
    const r = await exec(`cat ${basePath}/inspect_result 2>/dev/null; true`);
    data = r.stdout.split('\n').map(l => l.trim().split(' ')).filter(a => a.length >= 4)
        .map(([uid, count, kind, ...n]) => ({ uid, count: +count, blocked: kind === 'B', name: n.join(' ') }));
}

function row(title, sub, onClick, extra) {
    const d = document.createElement('div');
    d.className = 'inspect-row';
    d.innerHTML = '<div class="inspect-main"><div class="inspect-title"></div><div class="inspect-sub"></div></div>';
    d.querySelector('.inspect-title').textContent = title;
    d.querySelector('.inspect-sub').textContent = sub;
    if (extra) d.appendChild(extra);
    d.onclick = onClick;
    return d;
}

function render() {
    const list = $('inspect-list');
    list.innerHTML = '';
    $('inspect-back').style.display = current === null ? 'none' : '';
    $('inspect-start').style.display = current === null ? '' : 'none';
    if (!data.length) { list.textContent = getString('inspect_empty'); return; }
    if (current === null) {
        const apps = {};
        data.forEach(e => {
            const a = apps[e.uid] ||= { uid: e.uid, total: 0, blocked: 0 };
            a.total += e.count;
            if (e.blocked) a.blocked += 1;
        });
        Object.values(apps).sort((a, b) => b.total - a.total).forEach(a => {
            list.appendChild(row(label(a.uid), getString('inspect_app_sub', a.total, a.blocked), () => { current = a.uid; render(); }));
        });
        return;
    }
    $('inspect-title').textContent = label(current);
    data.filter(e => e.uid === current).sort((a, b) => (b.blocked - a.blocked) || (b.count - a.count)).forEach(e => {
        const badge = document.createElement('span');
        badge.className = 'inspect-badge ' + (e.blocked ? 'b' : 'a');
        badge.textContent = getString(e.blocked ? 'inspect_blocked' : 'inspect_allowed');
        const block = async () => {
            const ok = (await exec(`${SH} --blacklist ${shQuote(e.name)}`)).errno === 0;
            showPrompt(getString(ok ? 'inspect_block_done' : 'query_remove_error', e.name), ok);
            if (ok) { data.forEach(x => { if (x.name === e.name) x.blocked = true; }); render(); }
        };
        const unblock = async () => {
            if (await allowDomains([e.name], 0)) { data.forEach(x => { if (x.name === e.name) x.blocked = false; }); render(); }
        };
        const r = row(e.name, `${e.count}×`, () => {
            openRowMenu(r, e.blocked
                ? [{ icon: 'check', label: getString('allow_always'), run: unblock },
                   { icon: 'timer', label: getString('allow_one_hour'), run: async () => { if (await allowDomains([e.name], 60)) { data.forEach(x => { if (x.name === e.name) x.blocked = false; }); render(); } } }]
                : [{ icon: 'pause', label: getString('inspect_block'), run: block }]);
        }, badge);
        badge.style.cursor = 'pointer';
        badge.onclick = ev => { ev.stopPropagation(); (e.blocked ? unblock : block)(); };
        list.appendChild(r);
    });
}

function setRunning(running, left = 0) {
    $('inspect-start').style.display = running ? 'none' : '';
    $('inspect-stop').style.display = running ? '' : 'none';
    $('inspect-status').textContent = running ? getString('inspect_running', left) : '';
}

async function poll() {
    const r = await exec(`cat ${basePath}/inspect_state 2>/dev/null; date +%s`);
    const [st, now] = r.stdout.trim().split('\n');
    const [state, end] = (st || '').split(' ');
    if (state === 'running' && +end > 0) {
        setRunning(true, Math.max(0, +end - +now));
        timer = setTimeout(poll, 1000);
    } else {
        timer = null;
        setRunning(false);
        await loadResult();
        await loadNames();
        current = null;
        render();
    }
}

async function start(secs) {
    const r = await exec(`${SH} --inspect-app ${secs}`, { env: { WEBUI_QUIET: 'true' } });
    const out = r.stdout.trim();
    if (out === 'started' || out === 'busy') {
        showPrompt(getString('inspect_hint'), true, 4000);
        setRunning(true, secs);
        clearTimeout(timer);
        timer = setTimeout(poll, 1500);
    } else {
        showPrompt(getString(out === 'unsupported' ? 'inspect_unsupported' : 'inspect_failed'), false);
    }
}

export function openInspect() {
    const dialog = $('inspect-dialog');
    current = null;
    dialog.show();
    $('inspect-back').onclick = () => { current = null; render(); };
    $('inspect-stop').onclick = () => exec(`${SH} --inspect-stop`);
    document.querySelectorAll('#inspect-start [data-secs]').forEach(b => { b.onclick = () => start(+b.dataset.secs); });
    dialog.addEventListener('closed', () => { clearTimeout(timer); timer = null; }, { once: true });
    poll();
}
