import { exec, spawn } from 'kernelsu-alt';
import { showPrompt, reboot, basePath, moduleDirectory, setDeveloperOption, developerOption, fetchText, updateUIVisibility, escapeHtml, shQuote, linkRedirect } from '../../utils/util.js';
import { readUpdateStatus, runInDialog, startUpdate } from '../../utils/updater.js';
import { setupDocsMenu } from '../../utils/docs.js';
import { openAllowMenu } from '../../utils/allow.js';
import { getString, lang } from '../../utils/language.js';
import modes from './modes.json';
import { openInspect } from '../../utils/inspect.js';

let clickCount = 0, clickTimeout = 0;

/**
 * Update the status elements with data from specified files.
 * If the file is not found, it attempts to set up the link and retries.
 * @returns {Promise<void>}
 */
/** "Back on at HH:MM" under the buttons while a timed pause runs */
async function updatePauseNote() {
    const note = document.getElementById('pause-note');
    let end = 0;
    if (currentState === 'paused') {
        try { end = parseInt(await fetchText('link/PERSISTENT_DIR/pause_until', '', false)) || 0; } catch { end = 0; }
    }
    note.hidden = !end;
    if (end) note.textContent = getString('pause_until', new Date(end * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
}

function updateStatus() {
    const read = (file) => fetchText("link/MODDIR/" + file, `${moduleDirectory}/${file}`);
    const pick = (data, key) => data.match(new RegExp(`${key}=(.*)`))[1];
    const set = (id, text) => { document.getElementById(id).textContent = text; };

    // module.prop is read once for description and version, mode.sh in parallel
    read('module.prop').then(data => {
        const desc = pick(data, 'description').replace('status: ', '');
        renderStatus(desc);
        updatePauseNote();
        set('status-text', desc);
        set('version-text', pick(data, 'version'));
        try { localStorage.setItem('hs_status', desc); } catch { /* storage is optional */ }
        {
            const b = desc.match(/blocked:\s*(\d+)/)?.[1], c = desc.match(/custom:\s*(\d+)/)?.[1];
            if (b !== undefined) try { localStorage.setItem('hs_counts', JSON.stringify({ blocked: b, custom: c })); } catch { /* optional */ }
        }
    }).catch(error => {
        console.error('Error fetching module.prop:', error);
        set('status-text', 'Unknown');
        set('version-text', 'Unknown');
    });
    read('mode.sh').then(data => {
        set('mode-btn', getString("mode_button", pick(data, 'mode')));
    }).catch(error => {
        console.error('Error fetching mode.sh:', error);
        set('mode-btn', 'Unknown');
    });
}

/** Paint the last known status right away, the fresh one replaces it a moment later */
function renderCachedStatus() {
    try {
        const desc = localStorage.getItem('hs_status');
        if (desc) {
            renderStatus(desc);
            document.getElementById('status-text').textContent = desc;
        }
    } catch { /* storage is optional */ }
}

/**
 * Map the module.prop description to a state
 * @param {string} desc - description without the "status: " prefix
 * @returns {'active'|'paused'|'disabled'|'error'|'adaway'|'ready'}
 */
function parseState(desc) {
    if (/AdAway/i.test(desc)) return 'adaway';
    if (/disabled/i.test(desc)) return 'disabled';
    if (/unwritable|failed/i.test(desc)) return 'error';
    if (/reset/i.test(desc)) return 'paused';
    if (/active/i.test(desc)) return 'active';
    return 'ready';
}

let currentState = 'ready';

/**
 * Show the state, counters and the right quick actions
 * @param {string} desc - description without the "status: " prefix
 * @returns {void}
 */
function renderStatus(desc) {
    const box = document.getElementById('status-box');
    const state = parseState(desc);
    currentState = state;
    box.dataset.state = state;
    box.dataset.parsed = 'true';
    document.getElementById('status-header').textContent = getString(`status_state_${state}`);

    let blocked = desc.match(/blocked:\s*(\d+)/)?.[1];
    let custom = desc.match(/custom:\s*(\d+)/)?.[1];
    if (blocked === undefined) {
        // module.prop has no counters yet (fresh install): show the last known ones
        try {
            const c = JSON.parse(localStorage.getItem('hs_counts') || 'null');
            if (c) ({ blocked, custom } = c);
        } catch { /* storage is optional */ }
    }
    document.getElementById('stat-blocked').textContent = blocked !== undefined ? Number(blocked).toLocaleString(lang) : '-';
    document.getElementById('stat-custom').textContent = custom !== undefined ? Number(custom).toLocaleString(lang) : '-';

    const toggle = document.getElementById('quick-toggle');
    const update = document.getElementById('quick-update');
    const paused = state === 'paused';
    toggle.textContent = getString(paused ? 'action_resume' : 'action_pause');
    // nothing to pause or resume when the module is not in charge of the hosts file
    toggle.disabled = !['active', 'paused'].includes(state);
    update.disabled = ['disabled', 'adaway'].includes(state);
}

/**
 * Show how long ago the hosts file was updated
 * @returns {Promise<void>}
 */
function showUpdated(epoch) {
    const target = document.getElementById('stat-updated');
    const minutes = Math.round((Date.now() / 1000 - epoch) / 60);
    const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto', style: 'short' });
    if (minutes < 60) target.textContent = rtf.format(-Math.max(minutes, 0), 'minute');
    else if (minutes < 60 * 24) target.textContent = rtf.format(-Math.round(minutes / 60), 'hour');
    else target.textContent = rtf.format(-Math.round(minutes / 60 / 24), 'day');
}

/**
 * One shell call for everything the top of Home needs (every exec is a root shell start)
 * @returns {Promise<{epoch: number, cron: string, wifi: boolean}>}
 */
let homeInfoPromise = null;
function loadHomeInfo(fresh = false) {
    if (!homeInfoPromise || fresh) {
        homeInfoPromise = exec(`stat -L -c %Y ${moduleDirectory}/system/etc/hosts; echo "@@"; grep HostSentinel.sh ${basePath}/crontabs/root; echo "@@"; test -f ${basePath}/wifi_only && echo WIFI`)
            .then(r => {
                const [e, c, w] = (r.stdout || '').split('@@\n');
                return { epoch: Number((e || '').trim()) || 0, cron: (c || '').trim().split('\n')[0], wifi: /WIFI/.test(w || '') };
            })
            .catch(() => ({ epoch: 0, cron: '', wifi: false }));
    }
    return homeInfoPromise;
}

async function updateLastModified() {
    const target = document.getElementById('stat-updated');
    // paint the last known value right away
    try {
        const cached = Number(localStorage.getItem('hs_epoch'));
        if (cached) showUpdated(cached);
    } catch { /* storage is optional */ }
    // the hosts file always exists, stat on it is instant; the script is only the fallback
    const { epoch } = await loadHomeInfo(true);
    if (!epoch) {
        target.textContent = getString('status_never');
        return;
    }
    showUpdated(epoch);
    try { localStorage.setItem('hs_epoch', String(epoch)); } catch { /* optional */ }
}

/**
 * Auto-update row: cron switch and next scheduled run
 * @returns {Promise<void>}
 */
async function refreshAutoUpdate() {
    const sw = document.getElementById('auto-switch');
    const info = document.getElementById('auto-next');
    const row = document.getElementById('auto-row');
    if (['disabled', 'adaway'].includes(currentState)) { row.style.display = 'none'; return; }
    row.style.display = '';
    const { cron: line, wifi } = await loadHomeInfo();
    sw.selected = !!line.includes('HostSentinel.sh');
    if (!sw.selected) { info.textContent = getString('auto_update_off'); return; }
    const [min, hour, dom, mon, dow] = line.split(/\s+/);
    let text;
    if (/^\d+$/.test(min) && /^\d+$/.test(hour) && dom === '*' && mon === '*' && /^(\*|[0-6](,[0-6])*)$/.test(dow)) {
        const days = dow === '*' ? [0, 1, 2, 3, 4, 5, 6] : dow.split(',').map(Number);
        const now = new Date();
        let next = null;
        for (let i = 0; i < 8 && !next; i++) {
            const d = new Date(now);
            d.setDate(now.getDate() + i);
            d.setHours(Number(hour), Number(min), 0, 0);
            if (d > now && days.includes(d.getDay())) next = d;
        }
        const when = new Intl.DateTimeFormat(lang, { weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(next);
        text = getString('auto_update_next', when);
    } else {
        text = getString('auto_update_schedule', line.split(/\s+/).slice(0, 5).join(' '));
    }
    info.textContent = wifi ? `${text} · ${getString('schedule_wifi_short')}` : text;
    scheduleState = { hour: Number(hour), min: Number(min), dow, wifi };
}

let scheduleState = { hour: 10, min: 0, dow: '*', wifi: false };

function setupAutoUpdate() {
    const sw = document.getElementById('auto-switch');
    sw.addEventListener('change', async () => {
        const r = await exec(`sh ${moduleDirectory}/HostSentinel.sh --${sw.selected ? 'enable' : 'disable'}-cron`);
        if (r.errno !== 0) showPrompt(getString('run_failed'), false);
        loadHomeInfo(true).then(refreshAutoUpdate);
    });

    // schedule dialog: time, weekdays and wifi only
    const dialog = document.getElementById('schedule-dialog');
    const daysBox = document.getElementById('schedule-days');
    const names = new Intl.DateTimeFormat(lang, { weekday: 'narrow' });
    for (let d = 0; d < 7; d++) {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.day = d;
        b.textContent = names.format(new Date(2023, 0, 1 + d)); // 2023-01-01 is a sunday
        b.onclick = () => b.classList.toggle('on');
        daysBox.appendChild(b);
    }
    document.getElementById('auto-text').onclick = () => {
        const days = scheduleState.dow === '*' ? [0, 1, 2, 3, 4, 5, 6] : scheduleState.dow.split(',').map(Number);
        daysBox.querySelectorAll('button').forEach(b => b.classList.toggle('on', days.includes(Number(b.dataset.day))));
        document.getElementById('schedule-time').value = `${String(scheduleState.hour).padStart(2, '0')}:${String(scheduleState.min).padStart(2, '0')}`;
        document.getElementById('schedule-wifi').selected = scheduleState.wifi;
        dialog.show();
    };
    document.getElementById('schedule-save').onclick = async () => {
        const [hh, mm] = (document.getElementById('schedule-time').value || '10:00').split(':');
        const on = [...daysBox.querySelectorAll('button.on')].map(b => b.dataset.day);
        if (!on.length) { showPrompt(getString('schedule_no_days'), false); return; }
        const days = on.length === 7 ? '*' : on.join(',');
        const wifi = document.getElementById('schedule-wifi').selected ? 1 : 0;
        const r = await exec(`sh ${moduleDirectory}/HostSentinel.sh --set-schedule ${hh} ${mm} ${shQuote(days)} ${wifi}`);
        if (r.errno !== 0) { showPrompt(getString('run_failed'), false); return; }
        dialog.close();
        loadHomeInfo(true).then(refreshAutoUpdate);
    };
}

/**
 * Update now and pause/resume buttons
 * @returns {void}
 */
function setupQuickActions() {
    const refresh = () => {
        updateStatus();
        updateLastModified();
        getHosts();
    };
    document.getElementById('home-inspect').onclick = openInspect;
    document.getElementById('quick-update').onclick = async () => {
        const box = document.getElementById('status-box');
        box.classList.add('busy');
        try { await runInDialog(getString('run_updating_hosts'), ['--force-update']); } finally { box.classList.remove('busy'); }
        refresh();
    };
    const pauseDialog = document.getElementById('pause-dialog');
    document.getElementById('quick-toggle').onclick = async () => {
        if (currentState !== 'paused') { pauseDialog.show(); return; }
        await runInDialog(getString('run_resuming'), ['--resume']);
        refresh();
    };
    pauseDialog.querySelectorAll('[data-min]').forEach(b => {
        b.onclick = async () => {
            pauseDialog.close();
            await runInDialog(getString('run_pausing'), b.dataset.min ? ['--pause', b.dataset.min] : ['--pause']);
            refresh();
        };
    });
}

/**
 * Update banner: shows when update_status says a newer version exists
 * @returns {void}
 */
function setupUpdateBanner() {
    document.getElementById('update-install').onclick = async () => {
        const installed = await startUpdate();
        if (installed) document.getElementById('update-banner').hidden = true;
    };
}

/**
 * Ask the script for a new version (it skips the network if it checked in the last 6 hours)
 * and show the banner when there is one
 * @returns {Promise<void>}
 */
/**
 * Warn about failed sources and a stale hosts file (reads files only, no shell)
 * @returns {Promise<void>}
 */
async function refreshAlerts() {
    const banner = document.getElementById('alert-banner');
    const info = await loadHomeInfo();
    const stats = await fetchText('link/PERSISTENT_DIR/source_stats', '', false).catch(() => '');
    const failed = stats.split('\n').filter(l => /^-1 /.test(l)).length;
    const days = info.epoch ? Math.floor((Date.now() / 1000 - info.epoch) / 86400) : 0;
    // with scheduled updates on, anything older than 3 days means they are not working
    const stale = !!info.cron && days >= 3;
    const problems = [];
    if (failed) problems.push(getString('alert_sources_failed', failed));
    if (stale) problems.push(getString('alert_stale', days));
    banner.hidden = !problems.length;
    if (!problems.length) return;
    document.getElementById('alert-title').textContent = problems[0];
    document.getElementById('alert-sub').textContent = problems[1] || '';
    document.getElementById('alert-review').onclick = () => document.getElementById('hosts')?.click();
}

let bgChecking = false; // one background check per session, even when it fails
/**
 * Ask the script for a new check without blocking the page (it skips the network if the last one is recent)
 * @param {{checked: number}|null} status - Last saved status
 */
function backgroundUpdateCheck(status) {
    const stale = !status || Date.now() / 1000 - status.checked > 6 * 3600;
    if (!stale || bgChecking) return;
    bgChecking = true;
    const proc = spawn('sh', [`${moduleDirectory}/HostSentinel.sh`, '--check-update'], { env: { WEBUI_QUIET: 'true' } });
    proc.on('exit', () => refreshUpdateBanner());
}

async function refreshUpdateBanner() {
    const banner = document.getElementById('update-banner');
    // only read the saved result here: a network check inside exec freezes the page until it ends
    const status = await readUpdateStatus();
    backgroundUpdateCheck(status);
    if (!status?.available) {
        banner.hidden = true;
        return;
    }
    document.getElementById('update-title').textContent = getString('update_available', status.version);
    const installed = (await fetchText('link/MODDIR/module.prop', `${moduleDirectory}/module.prop`)
        .catch(() => ''))
        .match(/^version=(.*)$/m)?.[1] ?? '';
    document.getElementById('update-sub').textContent = installed ? getString('update_installed_version', installed) : '';
    document.getElementById('update-notes').onclick = () =>
        linkRedirect(`https://github.com/kherio/HostSentinel/releases/tag/${status.version}`);
    banner.hidden = false;
}

/**
 * Developer option entrance, status box click event
 * Click 5 times in 2 seconds to enable developer option
 * @returns {void}
 */
function setupDevOtp() {
    const statusBox = document.getElementById("status-box");
    statusBox.onclick = async () => {
        clickCount++;
        clearTimeout(clickTimeout);
        clickTimeout = setTimeout(() => {
            clickCount = 0;
        }, 2000);
        if (clickCount === 5) {
            clickCount = 0;
            if (!developerOption) {
                setDeveloperOption(true);
                showPrompt(getString('global_dev_opt'));
            } else {
                showPrompt(getString('global_dev_opt_true'));
            }
        }
    };
}

/**
 * Check if developer option is enabled
 * Allow open mode menu if developer option is enabled
 * @returns {Promise<void>}
 */
async function checkDevOption() {
    if (developerOption) return;
    try {
        await fetchText('link/PERSISTENT_DIR/mode_override.sh', `${basePath}/mode_override.sh`);
        setDeveloperOption(true);
    } catch {
        setDeveloperOption(false);
    }
}

/**
 * Update radio button state based on current mode
 * @returns {Promise<void>}
 */
async function updateModeSelection() {
    let currentMode;
    const result = await exec(`cat ${basePath}/mode_override.sh`);
    if (result.errno === 0) {
        currentMode = result.stdout.trim().match(/mode=(\d+)/)?.[1] || null;
    } else {
        currentMode = null;
    }
    document.querySelectorAll("#mode-options md-radio").forEach((radio) => {
        radio.checked = radio.value === currentMode;
    });
}

/**
 * Save mode option
 * @param {string} mode - Mode to save
 * @returns {Promise<void>}
 */
async function saveModeSelection(mode) {
    let command;
    if (mode === "reset") {
        command = `rm -f ${basePath}/mode_override.sh`;
    } else {
        command = `echo "mode=${mode}" > ${basePath}/mode_override.sh`;
    }
    const result = await exec(command);
    if (result.errno === 0) {
        document.getElementById("mode-menu").close();
        showPrompt(getString('global_reboot_now'), true, 5000, getString('global_reboot'), reboot);
        await updateModeSelection();
    } else {
        console.error("Error saving mode selection:", result.stderr);
    }
}

// Open mode menu if developer option is enabled
function setupModeBtn() {
    const modeBtn = document.getElementById("mode-btn");
    const modeMenu = document.getElementById("mode-menu");
    const modeOptions = document.getElementById("mode-options");

    modes.forEach(mode => {
        const label = document.createElement('label');
        label.className = 'custom-radio';
        label.innerHTML = `
            <md-radio name="mode" value="${mode.value}"></md-radio>
            <div class="radio-label">
                <div class="radio-label-title">
                    <span>${getString("mode_button", mode.value)}</span>
                </div>
                <small>${mode.description}</small>
            </div>
        `;
        modeOptions.appendChild(label);
    });

    modeOptions.addEventListener('change', (event) => {
        saveModeSelection(event.target.value);
    });

    document.getElementById("reset-mode").onclick = () => saveModeSelection("reset");

    modeBtn.addEventListener('click', (e) => {
        if (!developerOption) return;
        e.stopImmediatePropagation();
        modeMenu.show();
        updateModeSelection();
    });
}

/**
 * Query box
 * Load hosts dynamically to avoid long loading time due to big hosts file
 * Load 30 each time, and load more when scroll to the bottom
 */
let currentQuery = '', shown = 0, exhausted = false, loadingMore = false, initialHeight = 0;
const batchSize = 30;
const HOST_LINE_RE = "^[^#[:space:]][^[:space:]]*[[:space:]]+[^[:space:]]";

/**
 * Read one page of the hosts file with the shell, nothing big ever reaches the page
 * @param {string} query - Case insensitive text to look for, empty for everything
 * @param {number} from - First line (1 based) of the filtered output
 * @param {number} count - How many lines
 * @returns {Promise<{lines: string[], failed: boolean}>}
 */
async function fetchHostLines(query, from, count) {
    const file = `${moduleDirectory}/system/etc/hosts`;
    const filter = query ? ` | grep -iF -e ${shQuote(query)}` : '';
    const to = from + count - 1;
    const r = await exec(`grep -E '${HOST_LINE_RE}' ${file}${filter} | sed -n '${from},${to}p;${to}q'`);
    const lines = r.stdout.split('\n').filter(Boolean);
    return { lines, failed: !lines.length && !!r.stderr && from === 1 };
}

/**
 * Get hosts and display the first rows in the UI
 * @returns {Promise<void>}
 */
async function getHosts() {
    const hostList = document.querySelector('.host-list-item');
    hostList.innerHTML = '';
    currentQuery = '';
    shown = 0;
    exhausted = false;
    // Scroll down to load more
    hostList.onscroll = () => {
        // Reset position
        document.querySelectorAll('.scrollable-list').forEach(el => {
            el.scrollTo({ left: 0, behavior: 'smooth' });
        });

        // Existing scroll to load more functionality
        const scrollTop = hostList.scrollTop;
        const hostListHeight = hostList.clientHeight;
        const scrollHeight = hostList.scrollHeight;

        if (scrollTop + hostListHeight >= scrollHeight - initialHeight) {
            loadMoreHosts();
        }
    };
    await loadMoreHosts(() => { initialHeight = hostList.offsetHeight; });
}

/**
 * Load more hosts on scroll to the bottom
 * @param {Function} [callback] - Optional callback function to execute after loading more hosts
 * @returns {void}
 */
async function loadMoreHosts(callback) {
    if (loadingMore || exhausted) return;
    loadingMore = true;
    const hostList = document.querySelector('.host-list-item');
    const query = currentQuery;
    const page = await fetchHostLines(query, shown + 1, batchSize);
    loadingMore = false;
    if (query !== currentQuery) return; // a new search replaced this page
    if (!shown && page.failed) {
        hostList.innerHTML = getString('global_unsupported');
        return;
    }
    shown += page.lines.length;
    if (page.lines.length < batchSize) exhausted = true;
    for (const line of page.lines) {
        const [hostIp, ...domains] = line.trim().split(/\s+/);
        const dataType = hostIp === "0.0.0.0" ? "block" : "custom";
        const hostItem = document.createElement('div');
        hostItem.className = 'scrollable-list';
        hostItem.setAttribute('data-type', dataType);

        // Add remove button if dataType is not 'custom'
        hostItem.innerHTML = `
            <div class="host-list-row">
                <div class="host-ip">${escapeHtml(hostIp)}</div>
                <div class="host-domain">${escapeHtml(domains.join(' '))}</div>
                ${dataType !== 'custom' ? `<button class="allow-chip" type="button">${escapeHtml(getString('action_allow'))}</button>` : ''}
            </div>
            ${dataType !== 'custom' ? `
            <md-filled-icon-button class="remove-btn">
                <md-icon><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960"><path d="M277.37-111.87q-37.78 0-64.39-26.61t-26.61-64.39v-514.5h-45.5v-91H354.5v-45.5h250.52v45.5h214.11v91h-45.5v514.5q0 37.78-26.61 64.39t-64.39 26.61H277.37Zm78.33-168.37h85.5v-360h-85.5v360Zm163.1 0h85.5v-360h-85.5v360Z"/></svg></md-icon>
            </md-filled-icon-button>
            ` : ''}
        `;

        // Add event listener to remove button if it exists
        if (dataType !== 'custom') {
            const removeBtn = hostItem.querySelector('.remove-btn');
            removeBtn.onclick = (e) => handleRemove(e, domains);
            const chip = hostItem.querySelector('.allow-chip');
            chip.onclick = (e) => {
                e.stopPropagation();
                openAllowMenu(chip, domains, (ok) => {
                    if (ok) {
                        hostItem.nextElementSibling?.remove();
                        hostItem.remove();
                        updateStatus();
                    }
                });
            };
        }
        hostItem.onclick = () => {
            const isRTL = document.documentElement.getAttribute('dir') === 'rtl';
            hostItem.scrollTo({
                left: isRTL ? -hostItem.scrollWidth : hostItem.scrollWidth,
                behavior: 'smooth'
            });
        };
        hostList.appendChild(hostItem);
        hostList.appendChild(document.createElement("md-divider"));
    }

    if (callback) requestAnimationFrame(callback);
}

/**
 * Handle remove host
 * @param {Event} event - Click event
 * @param {string[]} domains - Domains to remove
 * @returns {Promise<void>}
 */
async function handleRemove(event, domains) {
    const hostList = document.querySelector('.host-list-item');
    const result = await exec(`sh ${moduleDirectory}/HostSentinel.sh --whitelist ${domains.map(shQuote).join(' ')}`);
    if (result.errno === 0) {
        // Find and remove the element directly
        const hostItem = event.target.closest('.host-list-row');
        if (hostItem) {
            hostList.removeChild(hostItem);
        }
        showPrompt(getString('query_remove_prompt', domains.join(' ')));
    } else {
        console.error("Error removing host:", result.stderr);
        showPrompt(getString('query_remove_error', domains.join(' ')), false);
    }
}

/**
 * When a search finds nothing and looks like a domain, offer to block it
 * @param {string} query - Lowercased search text
 * @param {HTMLElement} hostList - List container
 * @returns {void}
 */
function offerBlock(query, hostList) {
    if (shown || !/^[a-z0-9._-]+\.[a-z0-9-]+$/.test(query)) return;
    const row = document.createElement('div');
    row.className = 'block-offer';
    row.innerHTML = `<span>${escapeHtml(getString('query_no_match'))}</span>`;
    const btn = document.createElement('md-filled-button');
    btn.textContent = getString('action_block', query);
    btn.onclick = async () => {
        const result = await exec(`sh ${moduleDirectory}/HostSentinel.sh --blacklist ${shQuote(query)}`);
        if (result.errno === 0) {
            showPrompt(getString('query_block_prompt', query));
            document.getElementById('query-input').value = '';
            document.querySelector('.clear-btn').style.display = 'none';
            getHosts();
            updateStatus();
        } else {
            showPrompt(getString('query_block_error', query), false);
        }
    };
    row.appendChild(btn);
    hostList.appendChild(row);
}

/**
 * Setup search functionality
 * @returns {void}
 */
function setupQueryInput() {
    // the long list can wait until the status card is on screen
    setTimeout(getHosts, 250);
    const hostList = document.querySelector('.host-list-item');
    const inputBox = document.getElementById('query-input');
    const searchBtn = document.querySelector('.search-btn');
    const clearBtn = document.querySelector('.clear-btn');

    // Search functionality
    searchBtn.onclick = () => {
        const query = inputBox.value.trim().toLowerCase();
        if (!query) { getHosts(); return; }
        hostList.scrollTo(0, 0);
        hostList.innerHTML = '';
        currentQuery = query;
        shown = 0;
        exhausted = false;
        loadMoreHosts().then(() => offerBlock(query, hostList));
    };

    // Search on enter
    inputBox.onkeypress = (event) => {
        if (event.key === 'Enter') searchBtn.click();
    };

    // Update clear button visibility on any input change
    inputBox.oninput = () => {
        clearBtn.style.display = inputBox.value.length > 0 ? 'flex' : 'none';
    };

    // Clear search functionality
    clearBtn.onclick = async () => {
        inputBox.value = '';
        clearBtn.style.display = 'none';
        await getHosts();
    };
}

// Lifecycle: Initial mount to DOM
export function mount() {
    renderCachedStatus();
    setupQuickActions();
    setupAutoUpdate();
    setupUpdateBanner();
    setupDevOtp();
    setupModeBtn();
    setupQueryInput();
    setupDocsMenu();
}

// Lifecycle: Each time page becomes visible
export function onShow() {
    updateUIVisibility();
    document.getElementById('mode-btn').classList.add('show');
    updateStatus();
    updateLastModified();
    refreshAutoUpdate();
    refreshUpdateBanner();
    refreshAlerts();
    checkDevOption();
}

// Lifecycle: Each time page is hidden
export function onHide() {
    document.getElementById('mode-btn').classList.remove('show');
    document.querySelectorAll('.fab-container').forEach(c => c.classList.remove('show', 'inTerminal'));
}
