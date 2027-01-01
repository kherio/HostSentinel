// Pause blocking while one of the chosen apps is on screen
import { exec, getPackagesInfo } from 'kernelsu-alt';
import { moduleDirectory, basePath, shQuote, showPrompt } from './util.js';
import { getString } from './language.js';

const $ = id => document.getElementById(id);

// every app with a launcher icon, preinstalled ones included
async function launchableApps() {
    const r = await exec('cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER 2>/dev/null');
    const pkgs = [...new Set(r.stdout.split('\n').map(l => l.trim().match(/^([\w.]+)\//)?.[1]).filter(Boolean))];
    try {
        // old managers never answer this call: give up after a moment and show package names
        const info = await Promise.race([getPackagesInfo(pkgs), new Promise((_, rej) => setTimeout(rej, 2500))]);
        return info.map(i => ({ pkg: i.packageName, label: i.appLabel || i.packageName }));
    } catch {
        return pkgs.map(pkg => ({ pkg, label: pkg }));
    }
}

export async function openAutopause() {
    const dialog = $('autopause-dialog');
    const list = $('autopause-list');
    const search = $('autopause-search');
    list.textContent = '…';
    search.value = '';
    $('autopause-save').disabled = true;
    dialog.show();

    const saved = await exec(`cat ${basePath}/autopause_apps 2>/dev/null; true`);
    const chosen = new Set(saved.stdout.split('\n').map(l => l.trim()).filter(Boolean));
    const apps = await launchableApps();
    // chosen apps first
    apps.sort((a, b) => (chosen.has(b.pkg) - chosen.has(a.pkg)) || a.label.localeCompare(b.label));
    list.innerHTML = '';
    const rows = apps.map(a => {
        const row = document.createElement('label');
        row.className = 'assist-item';
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = chosen.has(a.pkg);
        box.onchange = () => box.checked ? chosen.add(a.pkg) : chosen.delete(a.pkg);
        const img = document.createElement('img');
        img.className = 'inspect-icon';
        img.src = `ksu://icon/${a.pkg}`;
        img.onerror = () => { img.style.display = 'none'; };
        const text = document.createElement('span');
        text.textContent = a.label;
        row.append(box, img, text);
        list.appendChild(row);
        return { row, key: `${a.label} ${a.pkg}`.toLowerCase() };
    });
    search.oninput = () => {
        const q = search.value.trim().toLowerCase();
        rows.forEach(r => { r.row.style.display = r.key.includes(q) ? '' : 'none'; });
    };
    $('autopause-save').disabled = false;
    $('autopause-save').onclick = async () => {
        const r = await exec(`sh ${moduleDirectory}/HostSentinel.sh --autopause-apps ${[...chosen].map(shQuote).join(' ')}`);
        dialog.close();
        showPrompt(getString(r.errno === 0 ? 'autopause_saved' : 'autopause_error'), r.errno === 0);
    };
}
