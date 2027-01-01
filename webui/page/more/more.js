import { exec, spawn } from 'kernelsu-alt';
import { showPrompt, reboot, basePath, moduleDirectory, linkRedirect, filePaths, fetchText, updateUIVisibility, escapeHtml, shQuote } from '../../utils/util.js';
import { checkForUpdate, runInDialog, startUpdate } from '../../utils/updater.js';
import { getString } from '../../utils/language.js';
import { FileSelector } from '../../utils/file_selector.js';
import { addCopyToClipboardListeners, setupDocsMenu } from '../../utils/docs.js';
import { formatCapturedLogs, capturedLogs } from '../../utils/log_catcher.js';
import { openAllowMenu } from '../../utils/allow.js';
import { openInspect } from '../../utils/inspect.js';
import { openAutopause } from '../../utils/autopause.js';

let isDownloading = false;

/**
 * Check module update status
 * Event listener for module update toggle
 * @returns {void}
 */
function checkUpdateStatus() {
    const toggleVersion = document.getElementById('toggle-version');
    fetchText(`link/MODDIR/module.prop`, `${moduleDirectory}/module.prop`)
        .then(text => {
            const lines = text.split('\n');
            toggleVersion.selected = lines.some(line => line.trim().startsWith("updateJson="));
        })
        .catch(() => {
            toggleVersion.selected = true;
        });
}

/**
 * Switch module update status and refresh toggle
 * @returns {Promise<void>}
 * @see controlPanelEventlistener - Calling this function
 */
async function toggleModuleUpdate() {
    const result = await exec(`sh ${moduleDirectory}/HostSentinel.sh --toggle-updatejson`);
    if (result.errno === 0) {
        const lines = result.stdout.split("\n");
        lines.forEach(line => {
            if (line.includes("[+]")) {
                showPrompt(getString('control_panel_update_true'));
            } else if (line.includes("[x]")) {
                showPrompt(getString('control_panel_update_false'), false);
            }
        });
        checkUpdateStatus();
    } else {
        console.error("Failed to toggle update:", result.stderr);
    }
}

/**
 * Display action redirect switch when running in Magisk
 * Action redirect WebUI toggle
 * @returns {void}
 */
function checkMagisk(info) {
    if (info.magisk) {
        document.getElementById('action-redirect-container').style.display = "flex";
        checkRedirectStatus();
    }
}

/**
 * One shell call for what this page needs (every exec starts a root shell and blocks the page)
 * @returns {Promise<{magisk: boolean, cron: boolean, tcpdump: boolean}>}
 */
function loadMoreInfo() {
    return exec(`grep -q Magisk ${basePath}/root_manager.sh && echo MAGISK; grep -q HostSentinel.sh ${basePath}/crontabs/root && echo CRON; command -v tcpdump > /dev/null && echo TCPDUMP; true`)
        .then(r => ({ magisk: /MAGISK/.test(r.stdout), cron: /CRON/.test(r.stdout), tcpdump: /TCPDUMP/.test(r.stdout) }))
        .catch(() => ({ magisk: false, cron: false, tcpdump: true }));
}

/**
 * Toggle the action redirect WebUI setting
 * @returns {Promise<void>}
 * @see controlPanelEventlistener - Calling this function
 */
async function toggleActionRedirectWebui() {
    const actionRedirectStatus = document.getElementById('action-redirect');
    const result = await exec(`
        echo "magisk_webui_redirect=${actionRedirectStatus.selected ? 0 : 1}" > ${basePath}/webui_setting.sh
        chmod 755 ${basePath}/webui_setting.sh || true
    `);
    if (result.errno === 0) {
        if (actionRedirectStatus.selected) {
            showPrompt(getString('control_panel_action_prompt_false'), false);
        } else {
            showPrompt(getString('control_panel_action_prompt_true'));
        }
        checkRedirectStatus();
    } else {
        console.error("Failed to execute change status", result.stderr);
    }
}

/**
 * Check action redirect status
 * @returns {void}
 */
function checkRedirectStatus() {
    const actionRedirectStatus = document.getElementById('action-redirect');

    fetchText(`link/PERSISTENT_DIR/webui_setting.sh`, `${basePath}/webui_setting.sh`)
        .then(data => {
            const redirectStatus = data.match(/magisk_webui_redirect=(\d)/)[1];
            actionRedirectStatus.selected = redirectStatus === "1";
        })
        .catch(() => {
            actionRedirectStatus.selected = true;
        });
}

/**
 * Check cron status
 * Event listener for cron toggle
 * @returns {void}
 */
function checkCronStatus(info) {
    const cronToggle = document.getElementById('toggle-cron');

    // Hide cron toggle when using AdAway
    fetchText('link/MODDIR/module.prop', `${moduleDirectory}/module.prop`)
        .then(text => {
            if (text.includes('AdAway')) {
                document.getElementById('cron-toggle-container').style.display = 'none';
            } else {
                cronToggle.selected = info.cron;
            }
        })
        .catch(error => {
            console.error('Error checking cron status:', error);
        });
}

/**
 * Toggle cron job status
 * @returns {Promise<void>}
 * @see controlPanelEventlistener - Calling this function
 */
async function toggleCron() {
    const cronToggle = document.getElementById('toggle-cron');
    const result = await exec(`sh ${moduleDirectory}/HostSentinel.sh --${cronToggle.selected ? "disable" : "enable"}-cron`);
    if (result.errno === 0) {
        const lines = result.stdout.split("\n");
        lines.forEach(line => {
            if (line.includes("[+]")) {
                showPrompt(getString('control_panel_cron_true'));
            } else if (line.includes("[x]")) {
                showPrompt(getString('control_panel_cron_false'), false);
            }
        });
        loadMoreInfo().then(checkCronStatus);
    } else {
        console.error("Failed to toggle cron", result.stderr);
    }
}

/**
 * Update to latest canary version
 * @returns {void}
 * @see controlPanelEventlistener - Calling this function
 */
async function canaryUpdate() {
    if (isDownloading) return;
    isDownloading = true;
    const { code, output } = await runInDialog(getString('update_installing'), ['--install-canary'], { KSU_WEBUI: 'true' });
    isDownloading = false;
    if (code === 0 && output.includes('canary installed')) {
        if (output.includes('no reboot needed')) showPrompt(getString('update_done_hot'), true, 8000);
        else showPrompt(getString('more_support_update_success'), true, 8000, getString('global_reboot'), reboot);
    } else {
        showPrompt(getString('more_support_update_fail'), false);
    }
}

/**
 * Check for a new version now and offer to install it
 * @returns {Promise<void>}
 */
async function manualUpdateCheck() {
    showPrompt(getString('more_support_checking_update'), true, 10000);
    const { ok, disabled, status } = await checkForUpdate(true);
    if (disabled) {
        showPrompt(getString('update_check_disabled'), false, 4000);
    } else if (!ok || !status) {
        showPrompt(getString('update_check_failed'), false, 4000);
    } else if (status.available) {
        showPrompt(getString('update_available', status.version), true, 10000, getString('update_install'), startUpdate);
    } else {
        showPrompt(getString('update_up_to_date'));
    }
}


let languageMenuListener = false;
/**
 * Open language menu overlay
 * @returns {void}
 * @see controlPanelEventlistener - Calling this function
 */
function openLanguageMenu() {
    const languageOverlay = document.getElementById('language-overlay');

    // Open menu
    languageOverlay.show();

    if (!languageMenuListener) {
        languageMenuListener = true;
        const closeBtn = languageOverlay.querySelector('.close-btn');
        closeBtn.onclick = () => languageOverlay.close();
    }
}

/**
 * Check availability of tcpdump
 * @returns {void}
 */
function checkTcpdump(info) {
    if (import.meta.env.DEV) return; // vite debug
    if (!info.tcpdump) document.getElementById('tcpdump-container').style.display = 'none';
}

let setupTcpdumpTerminal = false, contentBox = false;

/**
 * Open tcpdump terminal
 * @returns {void}
 * @see controlPanelEventlistener - Calling this function
 */
function openTcpdumpTerminal() {
    const terminal = document.getElementById('tcpdump-terminal');
    const terminalContent = document.getElementById('tcpdump-terminal-content');
    const backButton = document.querySelector('.back-button');
    const stopBtn = document.getElementById('stop-tcpdump');
    const scrollTopBtn = document.getElementById('scroll-top');

    terminalContent.innerHTML = `
        <div class="tcpdump-header" id="tcpdump-header"></div>
        <div class="box tcpdump-search translucent" id="tcpdump-search">
            <h2>${ getString('query_search') }</h2>
            <input class="query-input translucent" type="text" id="tcpdump-search-input" placeholder="${ getString('query_search') }" autocapitalize="off">
        </div>
    `;

    if (!setupTcpdumpTerminal) {
        stopBtn.addEventListener('click', () => stopTcpdump());
        backButton.addEventListener('click', () => closeTcpdumpTerminal());
        const searchInput = document.getElementById('tcpdump-search-input');
        searchInput.addEventListener('input', () => {
            const searchTerm = searchInput.value.toLowerCase();
            const tcpdumpLines = document.querySelectorAll('.tcpdump-line');
            tcpdumpLines.forEach(line => {
                const domain = line.querySelector('.tcpdump-result');
                if (!domain) return;
                line.style.display = domain.textContent.toLowerCase().includes(searchTerm) ? 'flex': 'none';
            });
        });
        scrollTopBtn.addEventListener('click', () => {
            terminal.scrollTo({ top: 0, behavior: 'smooth' });
        });
        setupTcpdumpTerminal = true;
    }

    const tcpdumpHeader = document.getElementById('tcpdump-header');
    const output = spawn("sh", [`${moduleDirectory}/HostSentinel.sh`, '--tcpdump'], { env: { WEBUI_QUIET: "true" }});
    output.stdout.on('data', (data) => {
        if (data.includes('Out IP') || data.includes('In IP')) {
            if (!contentBox) appendContentBox();
            const match = data.match(/(\bA+|HTTPS)\?\s+([^\s.]+(?:\.[^\s.]+)+)\./i);
            if (match) {
                const type = match[1].toUpperCase();
                const domain = match[2];
                const div = document.createElement('div');
                div.className = 'tcpdump-line';
                div.innerHTML = `
                    <div class="tcpdump-type">${type}</div>
                    <div class="tcpdump-domain tcpdump-result copy-link">
                        ${escapeHtml(domain)}
                        <md-ripple></md-ripple>
                    </div>
                    ${/^[A-Za-z0-9._-]+$/.test(domain) ? `<button class="tcpdump-allow" type="button">${escapeHtml(getString('action_allow'))}</button>` : ''}
                `;
                const allowBtn = div.querySelector('.tcpdump-allow');
                if (allowBtn) {
                    allowBtn.onclick = () => {
                        openAllowMenu(allowBtn, [domain], (ok) => {
                            if (!ok) return;
                            allowBtn.disabled = true;
                            allowBtn.textContent = getString('tcpdump_allowed');
                            allowBtn.classList.add('done');
                        });
                    };
                }
                document.querySelector('.tcpdump-content').appendChild(div);
                terminal.scrollTop = terminal.scrollHeight;
                addCopyToClipboardListeners();
            }
        } else {
            appendVerbose(data);
        }
    });
    output.stderr.on('data', (data) => appendVerbose(data));

    // Append content box before append content
    const appendContentBox = () => {
        const div = document.createElement('div');
        div.className = 'tcpdump-content';
        div.classList.add('translucent');
        div.innerHTML = `
            <div class="tcpdump-line tcpdump-line-header">
                <div class="tcpdump-type">${getString('query_host_type')}</div>
                <div class="tcpdump-domain">${getString('query_host_domain')}</div>
            <div>
        `;
        terminalContent.appendChild(div);
        contentBox = true;
    };

    // Append verbose log to header part
    const appendVerbose = (data) => {
        const p = document.createElement('p');
        p.className = 'tcpdump-header-content';
        p.textContent = data;
        tcpdumpHeader.appendChild(p);
    };

    // Terminate tcpdump
    const stopTcpdump = () => {
        const output = spawn("sh", [`${moduleDirectory}/HostSentinel.sh`, '--stop-tcpdump']);
        output.on('exit', () => contentBox = false);
        if (contentBox) {
            document.getElementById('tcpdump-search').style.display = 'block';
        }
        stopBtn.classList.remove('show');
        if (terminal.scrollHeight > 1.5 * terminal.clientHeight) {
            scrollTopBtn.classList.add('show');
        }
    };

    const closeTcpdumpTerminal = () => {
        stopTcpdump();
        terminal.close();
    }

    // Open output terminal
    setTimeout(() => {
        terminal.open();
        setTimeout(() => stopTcpdump(), 60000);
    }, 50);
}

/**
 * Backup HostSentinel config to /storage/emulated/0/Download/HostSentinel_config_<date>.json
 * v2 also keeps the update schedule, the operating mode and the extra custom rule files
 * @returns {Promise<void>}
 * @see controlPanelEventlistener - Calling this function
 */
async function exportConfig() {
    const config = {
        metadata: {
            version: "v2",
            description: "HostSentinel config backup"
        }
    };

    // Fetch and process each file
    for (const [fileType, filePath] of Object.entries(filePaths)) {
        const text = await fetchText(`link/PERSISTENT_DIR/${filePath}`, `${basePath}/${filePath}`).catch(() => "");
        config[fileType] = {
            path: filePath,
            content: text.trim()
        };
    }

    // schedule, mode override and imported custom rule files, one call
    const extra = await exec(`
grep HostSentinel.sh ${basePath}/crontabs/root 2>/dev/null | head -n 1
echo "@@"
test -f ${basePath}/wifi_only && echo WIFI
echo "@@"
cat ${basePath}/mode_override.sh 2>/dev/null
echo "@@"
cd ${basePath} && for f in custom_*.txt; do [ -f "$f" ] && { echo "##FILE $f"; cat "$f"; echo; }; done
true`).then(r => r.stdout).catch(() => "");
    const [cronPart = "", wifiPart = "", modePart = "", filesPart = ""] = extra.split("@@\n");
    const cron = cronPart.match(/^(\d+) (\d+) \* \* (\S+) sh /);
    if (cron) config.schedule = { minute: cron[1], hour: cron[2], days: cron[3], wifi: /WIFI/.test(wifiPart) };
    const mode = modePart.match(/mode=(\d+)/);
    if (mode) config.mode = mode[1];
    const files = {};
    filesPart.split(/^##FILE /m).slice(1).forEach(chunk => {
        const nl = chunk.indexOf("\n");
        const name = chunk.slice(0, nl).trim();
        if (/^custom_[A-Za-z0-9_.-]+\.txt$/.test(name)) files[name] = chunk.slice(nl + 1).trim();
    });
    config.custom_files = files;

    // Output in json format
    const result = await exec(`
FILENAME="/storage/emulated/0/Download/HostSentinel_config_$(date +%Y%m%d_%H%M%S).json"
printf '%s\\n' ${shQuote(JSON.stringify(config))} > "$FILENAME"
echo "$FILENAME"
        `);
    if (result.errno === 0) {
        showPrompt(getString('backup_restore_exported', result.stdout.trim()));
    } else {
        console.error("Backup failed:", result.stderr);
        showPrompt(getString('backup_restore_export_fail'), false);
    }
}

/**
 * Restore config
 * Open file selector and restore config from selected file
 * Only known file names are written, whatever paths the backup file claims
 * @return {Promise<void>}
 * @see controlPanelEventlistener - Calling this function
 */
async function restoreConfig() {
    const fileContent = await FileSelector.getFileContent("json");
    if (!fileContent) return;

    let config;
    try { config = JSON.parse(fileContent); } catch { config = null; }

    // Validate using metadata
    const isValid = config?.metadata?.description === "HostSentinel config backup";
    if (!isValid) {
        showPrompt(getString('backup_restore_invalid_config'), false);
        return;
    }

    const writes = [];
    const put = (name, content) => writes.push(`printf '%s\\n' ${shQuote(content)} > ${basePath}/${name} && chmod 644 ${basePath}/${name}`);
    for (const [fileType, path] of Object.entries(filePaths)) {
        const data = config[fileType];
        if (data && typeof data.content === "string" && data.content) put(path, data.content);
    }
    if (config.metadata.version === "v2") {
        for (const [name, content] of Object.entries(config.custom_files || {})) {
            if (/^custom_[A-Za-z0-9_.-]+\.txt$/.test(name) && typeof content === "string") put(name, content);
        }
        if (/^\d+$/.test(String(config.mode ?? ""))) writes.push(`echo "mode=${config.mode}" > ${basePath}/mode_override.sh`);
        const sc = config.schedule;
        if (sc && /^\d+$/.test(String(sc.hour)) && /^\d+$/.test(String(sc.minute)) && /^(\*|[0-6](,[0-6])*)$/.test(String(sc.days))) {
            writes.push(`sh ${moduleDirectory}/HostSentinel.sh --set-schedule ${sc.hour} ${sc.minute} ${shQuote(sc.days)} ${sc.wifi ? 1 : 0}`);
        }
    }
    const result = await exec(writes.join("\n") + "\ntrue");
    if (result.errno === 0) {
        showPrompt(getString('backup_restore_restored'));
    } else {
        console.error("Restore failed:", result.stderr);
        showPrompt(getString('backup_restore_restore_fail'), false);
    }
}

/**
 * Run HostSentinel.sh --diagnose and show the report in a dialog with a copy button
 * @returns {void}
 */
function openDiagnostics() {
    const dialog = document.getElementById('diagnose-dialog');
    const pre = document.getElementById('diagnose-text');
    pre.textContent = getString('diag_running');
    dialog.show();
    let out = '';
    const proc = spawn('sh', [`${moduleDirectory}/HostSentinel.sh`, '--diagnose'], { env: { WEBUI_QUIET: "true" } });
    proc.stdout.on('data', d => { out += d; });
    proc.on('exit', () => { pre.textContent = out.trim() || getString('diag_running'); });
    document.getElementById('diagnose-copy').onclick = () => {
        const text = pre.textContent;
        const done = () => showPrompt(getString('hosts_copied'), true, 1500);
        const fallback = () => {
            const ta = document.createElement('textarea');
            ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
            document.body.appendChild(ta); ta.select();
            try { if (document.execCommand('copy')) done(); } catch { /* nothing else to try */ }
            ta.remove();
        };
        if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    };
}

/** Pure black theme switch, remembered in localStorage and applied at startup by index.js */
async function setupNotify() {
    const toggle = document.getElementById('notify-toggle');
    const row = document.getElementById('notify-container');
    if (!toggle || !row) return;
    const flag = `${basePath}/notify_off`;
    try { toggle.selected = (await exec(`[ -f ${flag} ] && echo off || echo on`)).stdout.trim() === 'on'; } catch { toggle.selected = true; }
    const apply = () => exec(toggle.selected ? `rm -f ${flag}` : `touch ${flag}`);
    toggle.addEventListener('change', apply);
    row.addEventListener('click', e => { if (e.target !== toggle && !toggle.contains(e.target)) { toggle.selected = !toggle.selected; apply(); } });
}

function setupAmoled() {
    const toggle = document.getElementById('amoled-toggle');
    const row = document.getElementById('amoled-container');
    if (!toggle || !row) return;
    toggle.selected = document.documentElement.classList.contains('amoled');
    const apply = () => {
        document.documentElement.classList.toggle('amoled', toggle.selected);
        try { localStorage.setItem('hs_amoled', toggle.selected ? '1' : '0'); } catch { /* storage is optional */ }
    };
    toggle.addEventListener('change', apply);
    row.addEventListener('click', e => { if (e.target !== toggle && !toggle.contains(e.target)) { toggle.selected = !toggle.selected; apply(); } });
}

/**
 * Open the log viewer terminal.
 * @returns {void}
 */
function openLogViewer() {
    const terminal = document.getElementById('logs-terminal');
    const backButton = document.querySelector('.back-button');
    const saveButton = document.getElementById('save-btn');

    refreshLogTerminal();

    terminal.open();
    saveButton.onclick = () => saveLogsToFile();

    const closeLogViewer = () => {
        terminal.close();
    };

    backButton.onclick = closeLogViewer;
}

/**
 * Save captured logs to Download folder.
 * @returns {Promise<void>}
 */
async function saveLogsToFile() {
    const logs = formatCapturedLogs();
    const fileName = `/storage/emulated/0/Download/HostSentinel_logs_${new Date().toISOString().replace(/[:.]/g, '-')}.txt`;
    const result = await exec(`
cat << 'LOG_EOF' > "${fileName}"
${logs}
LOG_EOF
`);

    if (result.errno === 0) {
        showPrompt(getString('global_saved', fileName));
    } else {
        showPrompt(getString('global_save_fail'), false);
        console.error("Failed to save logs:", result.stderr);
    }
}

/**
 * Refresh the log terminal UI.
 * @returns {void}
 */
function refreshLogTerminal() {
    const terminalContent = document.getElementById('logs-terminal-content');
    if (!terminalContent) return;

    terminalContent.innerHTML = '';
    capturedLogs.forEach(entry => {
        const time = new Date(entry.timestamp).toLocaleTimeString();
        const p = document.createElement('p');
        p.className = 'action-terminal-output';
        p.innerHTML = `<span class="log-time">[${time}]</span> <span class="log-level level-${entry.level.toLowerCase()}">[${entry.level}]</span> <span class="log-message">${entry.message}</span>${entry.detail ? ' <span class="log-detail">| ' + entry.detail + '</span>' : ''}`;
        terminalContent.appendChild(p);
    });

    const terminal = document.getElementById('logs-terminal');
    if (terminal) {
        terminal.scrollTo({ top: terminal.scrollHeight, behavior: 'smooth' });
    }
}

/**
 * Attach event listeners to control panel items
 * @returns {void}
 */
function controlPanelEventlistener(event) {
    const controlPanel = {
        "language-container": openLanguageMenu,
        "tcpdump-container": openTcpdumpTerminal,
        "update-toggle-container": toggleModuleUpdate,
        "action-redirect-container": toggleActionRedirectWebui,
        "cron-toggle-container": toggleCron,
        "adreaper-link": () => linkRedirect('https://github.com/kherio/AdReaper'),
        "github-issues": () => linkRedirect('https://github.com/kherio/HostSentinel/issues/new'),
        "check-update": manualUpdateCheck,
        "canary-update": canaryUpdate,
        "export": exportConfig,
        "restore": restoreConfig,
        "view-webui-log": openLogViewer,
        "diagnose": openDiagnostics,
        "inspect-apps": openInspect,
        "autopause": openAutopause
    };

    Object.entries(controlPanel).forEach(([element, functionName]) => {
        const el = document.getElementById(element);
        if (el) {
            el.onclick = () => functionName(event);
        }
    });
}

// Lifecycle: Initial mount to DOM
export function mount() {
    setupAmoled();
    setupNotify();
    controlPanelEventlistener();
    setupDocsMenu();
}

// Lifecycle: Each time page becomes visible
export function onShow() {
    updateUIVisibility();
    checkUpdateStatus();
    loadMoreInfo().then(info => {
        checkMagisk(info);
        checkCronStatus(info);
        checkTcpdump(info);
    });
}

// Lifecycle: Each time page is hidden
export function onHide() {
    document.querySelectorAll('.fab-container').forEach(c => c.classList.remove('show', 'inTerminal'));
    document.getElementById('save-btn')?.classList.remove('show');
}
