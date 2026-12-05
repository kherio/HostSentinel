import { exec, spawn, toast } from 'kernelsu-alt';
import { showPrompt, basePath, moduleDirectory, filePaths, fetchText, updateUIVisibility, shQuote, escapeHtml } from '../../utils/util.js';
import { getString } from '../../utils/language.js';
import { Compartment, EditorState } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { EditorView, highlightActiveLineGutter, keymap, lineNumbers } from '@codemirror/view';
import { FileSelector } from '../../utils/file_selector.js';
import { setupDocsMenu } from '../../utils/docs.js';
import { openRowMenu } from '../../utils/menu.js';
import { CATALOG } from '../../utils/catalog.js';

/**
 * Read a file and display its content in the UI
 * Exclude # pattern
 * Create empty file if file not found
 * @param {string} fileType - Type of hosts file ('custom', 'sources', 'blacklist', etc.)
 * @returns {Promise<void>}
 */
async function loadFile(fileType) {
    const content = await fetchText('link/PERSISTENT_DIR/' + filePaths[fileType], `${basePath}/${filePaths[fileType]}`, false).catch(() => "");
    const lines = content
        .split("\n")
        .map(line => line)
        .filter(line => line && !line.startsWith("#"));
    displayHostsList(lines, fileType);
}

/**
 * Display hosts list in the UI
 * Create list item with remove button, edit button on custom file
 * @param {string[]} lines - Array of host entries to display
 * @param {string} fileType - Type of hosts file ('custom', 'sources', 'blacklist', etc.)
 * @throws {Error} When DOM elements are not found
 * @returns {void}
 */
let sourceStats = {};
// last link check: url -> HTTP code (404, 403...), only the ones that answered with an error
let deadSources = {};
// download size per source in bytes
let sourceSizes = {};
// lists bigger than this keep their "show more" button, rendering them all would freeze the page
const MAX_AUTO_EXPAND = 300;
let activeFilter = 'all', searchQuery = '';
const listCounts = {};
const GROUPS = {
    sources: ['sources'],
    allow: ['sources_whitelist', 'whitelist'],
    block: ['blacklist'],
    rules: ['custom', 'import_custom']
};

/**
 * Show only the sections matching the chip filter and the search text,
 * hide empty ones and keep the chip counters up to date
 */
// folded state per list, remembered between visits (sources start open, the rest folded)
let folds = {};
try { folds = JSON.parse(localStorage.getItem('hs_folds') || '{}'); } catch { folds = {}; }
if (folds.sources === undefined) folds.sources = false;

const CHEVRON = '<svg class="box-chevron" xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960"><path d="M480-345 240-585l56-56 184 184 184-184 56 56-240 240Z"/></svg>';

/** Make every list box collapsible from its title */
function setupFolding() {
    document.querySelectorAll('#page-hosts .box').forEach(box => {
        const list = box.querySelector('[id$="-list"]');
        const h2 = box.querySelector('.box-header h2');
        const type = list?.id.replace(/-list$/, '');
        if (!list || !h2 || type === 'import_custom') return;
        box.dataset.foldable = '1';
        // siblings of the title: data-i18n rewrites the h2 content and would wipe anything inside it
        h2.insertAdjacentHTML('beforebegin', CHEVRON);
        h2.insertAdjacentHTML('afterend', '<span class="box-count-wrap"><span class="box-count"></span></span>');
        const toggle = () => {
            if (searchQuery.trim() || activeFilter !== 'all') return;
            folds[type] = !(folds[type] !== false);
            try { localStorage.setItem('hs_folds', JSON.stringify(folds)); } catch { /* storage is optional */ }
            refreshVisibility();
        };
        h2.addEventListener('click', toggle);
        box.querySelector('.box-chevron').addEventListener('click', toggle);
    });
}

function refreshVisibility() {
    const q = searchQuery.trim().toLowerCase();
    let visibleBoxes = 0;
    document.querySelectorAll('#page-hosts .box').forEach(box => {
        const list = box.querySelector('[id$="-list"]');
        const type = list?.id.replace(/-list$/, '');
        const group = Object.keys(GROUPS).find(g => GROUPS[g].includes(type));
        const rows = box.querySelectorAll('.scrollable-list');
        let matches = 0;
        rows.forEach(row => {
            const match = !q || row.textContent.toLowerCase().includes(q);
            row.style.display = match ? '' : 'none';
            if (match) matches++;
        });
        box.querySelectorAll('md-divider, .show-more-item').forEach(d => { d.style.display = q ? 'none' : ''; });
        const inFilter = activeFilter === 'all' || activeFilter === group;
        // folded boxes open up while searching or filtering, so nothing hides a result
        if (box.dataset.foldable) {
            box.classList.toggle('folded', folds[type] !== false && !q && activeFilter === 'all');
            const c = box.querySelector('.box-count');
            if (c) c.textContent = listCounts[type] ? String(listCounts[type]) : '';
        }
        // a selected filter shows its whole list, not the collapsed preview
        if (inFilter && activeFilter !== 'all') {
            const more = box.querySelector('.show-more-item');
            if (more && Number(more.dataset.total) <= MAX_AUTO_EXPAND) more.click();
        }
        // the import box is an action, it stays visible under "rules"
        // without a search every list stays visible, even empty, because its + button lives in the header
        const hasContent = !q || matches > 0;
        const show = inFilter && hasContent;
        box.style.display = show ? '' : 'none';
        if (show) visibleBoxes++;
    });
    document.getElementById('hosts-empty').hidden = visibleBoxes > 0;
    document.querySelectorAll('#hosts-chips .chip').forEach(chip => {
        const f = chip.dataset.filter;
        const span = chip.querySelector('span');
        if (!span.dataset.base) span.dataset.base = span.textContent;
        const count = f === 'all' ? null : GROUPS[f].filter(t => t !== 'import_custom').reduce((n, t) => n + (listCounts[t] || 0), 0);
        span.textContent = count ? `${span.dataset.base} ${count}` : span.dataset.base;
        chip.classList.toggle('active', f === activeFilter);
    });
}

/** Copy text to the clipboard */
function copyText(text) {
    const done = () => showPrompt(getString('hosts_copied'), true, 1500);
    if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done));
    } else {
        fallbackCopy(text, done);
    }
}
function fallbackCopy(text, done) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { if (document.execCommand('copy')) done(); } catch { /* nothing else to try */ }
    ta.remove();
}

/** Load per-source stats written by HostSentinel.sh: "<count> <unique> <url>" per line, -1 = failed/unknown */
/** One line under a source: colored dot (ok / empty or off / failed) + size + counts */
function sourceSubLine(url, isDisabled) {
    const dead = deadSources[url], st = sourceStats[url];
    let level = 'ok', text = '';
    if (isDisabled) { level = 'off'; text = getString('hosts_source_off'); }
    else if (dead) { level = 'bad'; text = getString('hosts_source_dead', dead); }
    else if (st) {
        if (st.count < 0) level = 'bad';
        else if (st.count === 0) level = 'warn';
        text = sourceStatText(st);
        if (st.count >= 0 && url in sourceSizes) text = `${formatSize(sourceSizes[url])} · ${text}`;
    } else return '';
    return `<div class="link-sub${level === 'bad' ? ' failed' : ''}"><span class="src-dot ${level}"></span>${escapeHtml(text)}</div>`;
}

function sourceStatText(st) {
    if (st.count < 0) return getString('hosts_source_failed');
    const base = getString('hosts_domains', st.count.toLocaleString());
    return st.unique < 0 ? base : `${base} · ${getString('hosts_unique', st.unique.toLocaleString())}`;
}

function formatSize(bytes) {
    if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

async function loadSourceStats() {
    sourceStats = {};
    sourceSizes = {};
    fetchText('link/PERSISTENT_DIR/source_sizes', `${basePath}/source_sizes`, false).catch(() => "").then(t => {
        t.split('\n').forEach(l => {
            const m = l.match(/^(\d+) (\S+)$/);
            if (m) sourceSizes[m[2]] = parseInt(m[1], 10);
        });
    });
    const text = await fetchText('link/PERSISTENT_DIR/source_stats', `${basePath}/source_stats`).catch(() => "");
    text.split('\n').forEach(l => {
        const m = l.match(/^(-?\d+) (?:(-?\d+) )?(\S+)$/);
        if (m) sourceStats[m[3]] = { count: parseInt(m[1], 10), unique: m[2] === undefined ? -1 : parseInt(m[2], 10) };
    });
}

async function loadSourceCheck() {
    deadSources = {};
    const text = await fetchText('link/PERSISTENT_DIR/source_check', `${basePath}/source_check`, false).catch(() => "");
    text.split('\n').forEach(l => {
        const m = l.match(/^([45]\d\d) (\S+)$/);
        if (m) deadSources[m[2]] = m[1];
    });
}

/** Test every source link, offer to remove the ones that answer with an error */
function checkSources() {
    const btn = document.getElementById('check-sources');
    if (btn.disabled) return;
    btn.disabled = true;
    toast(getString('check_running'));
    let out = '';
    const proc = spawn('sh', [`${moduleDirectory}/HostSentinel.sh`, '--check-sources']);
    proc.stdout.on('data', d => { out += d; });
    proc.on('exit', async () => {
        btn.disabled = false;
        if (out.includes('offline')) { toast(getString('check_offline')); return; }
        await loadSourceCheck();
        loadFile('sources');
        const dead = Object.entries(deadSources);
        if (!dead.length) { toast(getString('check_all_ok')); return; }
        const dialog = document.getElementById('dead-dialog');
        document.getElementById('dead-msg').textContent = getString('check_dead_msg', String(dead.length));
        const list = document.getElementById('dead-list');
        list.replaceChildren(...dead.map(([url, code]) => {
            const row = document.createElement('div');
            row.textContent = `${code} · ${url}`;
            return row;
        }));
        dialog.show();
    });
}

/** Replace one exact line in a file without interpreting it in the shell */
function replaceLine(file, oldLine, newLine) {
    return exec(`OLD=${shQuote(oldLine)} NEW=${shQuote(newLine)} awk 'BEGIN{o=ENVIRON["OLD"];n=ENVIRON["NEW"]} $0==o{print n;next}{print}' ${file} > ${file}.tmp && cat ${file}.tmp > ${file}; rm -f ${file}.tmp`);
}

function displayHostsList(lines, fileType) {
    const listElement = document.getElementById(`${fileType}-list`);
    listElement.innerHTML = "";
    
    // "show more" option
    const showInitialLimit = 4;
    const minItemsForShowMore = 6; // Only show "Show More" when there are at least 6 items
    // under a selected filter its list is always shown in full
    const filterOpen = activeFilter !== 'all' && GROUPS[activeFilter]?.includes(fileType);
    const hasMoreItems = !(filterOpen && lines.length <= MAX_AUTO_EXPAND) && lines.length >= minItemsForShowMore;
    const initialLines = hasMoreItems ? lines.slice(0, showInitialLimit) : lines;
    
    // Function to create list items
    const createListItem = (line) => {
        // Free favicon provided by GitHub@twentyhq/favicon
        const item = line.split('#');
        const isDisabled = line.startsWith('disabled|');
        const url = item[0].trim().replace(/^disabled\|/, '');
        const name = item[1]?.trim() || '';

        let domain = url.split(/\s+/).pop();
        try {
            if (!domain.startsWith("http")) domain = "http://" + domain;
            domain = new URL(domain).hostname;
        } catch {
            domain = domain.split(/[/:?#]/)[0];
        }
        const faviconUrl = `https://twenty-icons.com/${domain}`;

        const listItem = document.createElement("div");
        listItem.className = 'scrollable-list';
        listItem.innerHTML = `
            <!-- Favicon and link text -->
            <div class="link-box">
                ${fileType !== "import_custom" ? `<div class="favicon-wrapper">
                    <div class="favicon-loader"></div>
                    <img class="favicon-img favicon" src="${escapeHtml(faviconUrl)}" />
                </div>` : ""}
                <div class="link-text-wrap">
                    <div class="link-text">${escapeHtml(name || url)}</div>
                    ${fileType === "sources" ? sourceSubLine(url, isDisabled) : ''}
                </div>

                <!-- Domain count (sources) and switch (custom hosts and sources) -->
                ${fileType === "custom" || fileType === "sources" ? `<md-switch></md-switch>` : ''}
            </div>

            <!-- Edit and delete buttons -->
            <div class="link-button">
                ${fileType === "import_custom" ? `<md-filled-icon-button class="edit-btn">
                    <md-icon><svg xmlns="http://www.w3.org/2000/svg" height="22px" viewBox="0 -960 960 960" width="22px" fill="#ffffff"><path d="M200-200h57l391-391-57-57-391 391v57Zm-80 80v-170l528-527q12-11 26.5-17t30.5-6q16 0 31 6t26 18l55 56q12 11 17.5 26t5.5 30q0 16-5.5 30.5T817-647L290-120H120Zm640-584-56-56 56 56Zm-141 85-28-29 57 57-29-28Z"/></svg></md-icon>
                </md-filled-icon-button>` : ""}
                ${fileType !== "import_custom" ? "" : `<md-filled-icon-button class="delete-btn" id="file-delete">
                    <md-icon><svg xmlns="http://www.w3.org/2000/svg" height="22px" viewBox="0 -960 960 960" width="22px" fill="#ffffff"><path d="M277.37-111.87q-37.78 0-64.39-26.61t-26.61-64.39v-514.5h-45.5v-91H354.5v-45.5h250.52v45.5h214.11v91h-45.5v514.5q0 37.78-26.61 64.39t-64.39 26.61H277.37Zm78.33-168.37h85.5v-360h-85.5v360Zm163.1 0h85.5v-360h-85.5v360Z"/></svg></md-icon>
                </md-filled-icon-button>`}
            </div>
            ${fileType !== "import_custom" ? `<button class="more-btn" type="button" aria-label="${escapeHtml(getString('hosts_menu'))}"><svg xmlns="http://www.w3.org/2000/svg" height="22px" viewBox="0 -960 960 960" width="22px" fill="currentColor"><path d="M480-160q-33 0-56.5-23.5T400-240q0-33 23.5-56.5T480-320q33 0 56.5 23.5T560-240q0 33-23.5 56.5T480-160Zm0-240q-33 0-56.5-23.5T400-480q0-33 23.5-56.5T480-560q33 0 56.5 23.5T560-480q0 33-23.5 56.5T480-400Zm0-240q-33 0-56.5-23.5T400-720q0-33 23.5-56.5T480-800q33 0 56.5 23.5T560-720q0 33-23.5 56.5T480-640Z"/></svg></button>` : ""}
        `;
        // Click to show remove button
        listElement.appendChild(listItem);
        listItem.addEventListener('click', (e) => {
            if (e.target.tagName === 'MD-SWITCH' || fileType !== 'import_custom') return;
            const isRTL = document.documentElement.getAttribute('dir') === 'rtl';
            listItem.scrollTo({ 
                left: isRTL ? -listItem.scrollWidth : listItem.scrollWidth,
                behavior: 'smooth'
            });
        });

        const openEdit = () => {
            document.getElementById('edit-hosts-link').value = url;
            document.getElementById('edit-hosts-name').value = name;
            const dialog = document.getElementById('edit-hosts-dialog');
            dialog.dataset.currentLine = line;
            dialog.dataset.fileType = fileType;
            dialog.dataset.isDisabled = isDisabled ? "true" : "false";
            dialog.show();
        };
        const toggleLine = () => {
            const newLine = isDisabled ? line.replace(/^disabled\|/, '') : `disabled|${line}`;
            return replaceLine(`${basePath}/${filePaths[fileType]}`, line, newLine).then(() => loadFile(fileType));
        };
        const deleteLine = async () => {
            const f = `${basePath}/${filePaths[fileType]}`;
            await exec(`grep -vxF -e ${shQuote(line)} ${f} > ${f}.tmp; cat ${f}.tmp > ${f}; rm -f ${f}.tmp`);
            removeEntry();
            listCounts[fileType] = Math.max(0, (listCounts[fileType] || 1) - 1);
            refreshVisibility();
            showPrompt(getString('undo_removed', name || url), true, 6000, getString('undo'), async () => {
                await exec(`printf '%s\\n' ${shQuote(line)} >> ${f}`);
                loadFile(fileType);
            });
        };
        const moreBtn = listItem.querySelector('.more-btn');
        if (moreBtn) {
            moreBtn.onclick = (e) => {
                e.stopPropagation();
                const items = [{ icon: 'edit', label: getString('hosts_menu_edit'), run: openEdit }];
                if (fileType === 'sources' || fileType === 'custom') {
                    items.push({ icon: isDisabled ? 'play' : 'pause', label: getString(isDisabled ? 'hosts_menu_enable' : 'hosts_menu_disable'), run: toggleLine });
                }
                items.push({ icon: 'copy', label: getString('hosts_menu_copy'), run: () => copyText(url) });
                items.push({ icon: 'delete', label: getString('hosts_menu_delete'), danger: true, run: deleteLine });
                openRowMenu(moreBtn, items);
            };
        }
        const deleteFile = listItem.querySelector("#file-delete");
        const editFile = listItem.querySelector(".edit-btn");
        const img = listItem.querySelector(".favicon-img");
        // Wait for favicon to load
        if (img) {
            const loader = listItem.querySelector(".favicon-loader");
            img.onload = () => {
                loader.style.display = "none";
                img.style.display = "block";
            };
            img.onerror = () => {
                loader.style.display = "none";
                listItem.querySelector(".favicon-wrapper").innerHTML = `<svg class="favicon" xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960"><path d="M80-120v-720h400v160h400v560H80Zm80-80h80v-80h-80v80Zm0-160h80v-80h-80v80Zm0-160h80v-80h-80v80Zm0-160h80v-80h-80v80Zm160 480h80v-80h-80v80Zm0-160h80v-80h-80v80Zm0-160h80v-80h-80v80Zm0-160h80v-80h-80v80Zm160 480h320v-400H480v80h80v80h-80v80h80v80h-80v80Zm160-240v-80h80v80h-80Zm0 160v-80h80v80h-80Z"/></svg>`;
            };
        }
        // Checkbox functionality for custom hosts
        const toggle = listItem.querySelector("md-switch");
        if (toggle) {
            toggle.selected = !isDisabled;
            toggle.addEventListener('change', toggleLine);
        }
        const removeEntry = () => {
            const next = listItem.nextElementSibling;
            if (next && next.tagName === 'MD-DIVIDER') {
                next.remove();
            } else {
                const prev = listItem.previousElementSibling;
                if (prev && prev.tagName === 'MD-DIVIDER') {
                    prev.remove();
                }
            }
            listItem.remove();
        };

        // Remove file
        if (deleteFile) {
            deleteFile.onclick = async () => {
                const fileName = listItem.querySelector(".link-text").textContent;
                const remove = await removeCustomHostsFile(fileName);
                if (remove) {
                    await exec(`rm -f "${basePath}/${fileName}"`);
                    removeEntry();
                }
            };
        }
        // Edit file
        if (editFile) {
            editFile.onclick = () => {
                const line = listItem.querySelector(".link-text").textContent;
                fileNameEditor(line);
            };
        }
        return listItem;
    };

    // Display initial items
    initialLines.forEach((line, index) => {
        createListItem(line);
        if (index < initialLines.length - 1) {
            listElement.appendChild(document.createElement("md-divider"));
        }
    });

    // Add "Show More" button
    if (hasMoreItems) {
        listElement.appendChild(document.createElement("md-divider"));
        const showMoreItem = document.createElement("div");
        showMoreItem.className = "show-more-item";
        showMoreItem.dataset.total = lines.length;
        // Special styling to make it visually distinct
        showMoreItem.innerHTML = getString('global_show_all', lines.length - showInitialLimit);
        listElement.appendChild(showMoreItem);
        // Remove the "Show More" button and show remaining items
        showMoreItem.onclick = () => {
            listElement.removeChild(showMoreItem);
            const remainingLines = lines.slice(showInitialLimit);
            remainingLines.forEach((line, index) => {
                createListItem(line);
                if (index < remainingLines.length - 1) {
                    listElement.appendChild(document.createElement("md-divider"));
                }
            });
            refreshVisibility();
        };
    }

    listCounts[fileType] = lines.filter(l => l.trim()).length;
    refreshVisibility();
}

/**
 * Handle adding input to the file
 * @param {string} fileType - Type of hosts file ('custom', 'sources', 'blacklist', etc.)
 * @param {string} prompt - Prompt message to display
 * @returns {Promise<void>}
 */
async function handleAdd(fileType, prompt, inputValue) {
    inputValue = inputValue.trim();
    if (inputValue === "") return false;
    const inputLines = inputValue.split('\n').map(line => line.trim()).filter(line => line !== "");
    try {
        const fileContent = await fetchText('link/PERSISTENT_DIR/' + filePaths[fileType], `${basePath}/${filePaths[fileType]}`).catch(() => "");
        const existingLines = fileContent.split('\n').map(line => line.trim()).filter(line => line !== "");

        for (const line of inputLines) {
            if (existingLines.includes(line)) {
                showPrompt(getString(prompt, line), false, 2000);
                continue;
            }
            if ((fileType === 'blacklist' || fileType === 'whitelist') && /^[A-Za-z0-9._-]+$/.test(line)) {
                // plain domains take effect right away, no update needed
                await exec(`sh ${moduleDirectory}/HostSentinel.sh --${fileType} ${shQuote(line.toLowerCase())}`);
            } else {
                await exec(`printf '%s\\n' ${shQuote(line)} >> ${basePath}/${filePaths[fileType]}`);
            }
        }
        loadFile(fileType);
        return true;
    } catch(error) {
        console.error(`Failed to process input for ${fileType}: ${error}`);
        return false;
    }
}

/**
 * Remove custom hosts file with confirmation
 * @param {string} fileName - Name of the file to remove
 * @returns {Promise<boolean>}
 */
function removeCustomHostsFile(fileName) {
    const dialog = document.getElementById("confirmation-dialog");
    const cancelButton = document.getElementById("dialog-cancel-btn");
    const removeButton = document.getElementById("dialog-remove-btn");

    document.getElementById("confirmation-file-name").textContent = fileName;

    // Show dialog
    dialog.show();

    return new Promise((resolve) => {
        dialog.onclose = () => {
            resolve(dialog.returnValue === 'remove');
            dialog.onclose = null;
        };

        cancelButton.onclick = () => {
            dialog.returnValue = 'cancel';
            dialog.close();
        };
        removeButton.onclick = () => {
            dialog.returnValue = 'remove';
            dialog.close();
        }
    });
}

// Help event listener
export let activeOverlay = null;
/**
 * Setup help menu event listeners to open and close help overlays
 * @returns {void}
 */
function setupHelpMenu() {
    const helpButtons = document.querySelectorAll(".help-btn");
    const overlays = document.querySelectorAll(".overlay");
    helpButtons.forEach(button => {
        button.onclick = () => {
            const type = button.dataset.type;
            const overlay = document.getElementById(`${type}-help`);
            if (overlay) {
                if (overlay.tagName === 'MD-DIALOG') {
                    overlay.show();
                    // Setup close button inside dialog
                    const closeBtn = overlay.querySelector('.close-btn');
                    if (closeBtn) closeBtn.onclick = () => overlay.close();
                } else {
                    openOverlay(overlay);
                }
            }
        };
    });
    overlays.forEach(overlay => {
        const closeButton = overlay.querySelector(".close-btn");
        
        if (closeButton) {
            closeButton.onclick = () => closeOverlay(overlay);
        }
        overlay.onclick = (e) => {
            if (e.target === overlay) closeOverlay(overlay);
        };
    });
    function openOverlay(overlay) {
        if (activeOverlay) closeOverlay(activeOverlay);
        activeOverlay = overlay;
        overlay.style.display = "flex";
        document.body.style.overflow = "hidden";
        setTimeout(() => overlay.style.opacity = "1", 10);
    }
    function closeOverlay(overlay) {
        document.body.style.overflow = "";
        overlay.style.opacity = "0";
        setTimeout(() => {
            overlay.style.display = "none";
            activeOverlay = null;
        }, 200);
    }
}

const ADD_TYPES = {
    sources: { title: "source_title", fail: "source_prompt_fail", placeholder: "https://adaway.org/hosts.txt" },
    sources_whitelist: { title: "sources_whitelist_title", fail: "sources_whitelist_prompt_fail", placeholder: "https://example.com/whitelist_txt" },
    whitelist: { title: "whitelist_title", fail: "whitelist_prompt_fail", placeholder: "s.youtube.com" },
    blacklist: { title: "blacklist_title", fail: "blacklist_prompt_fail", placeholder: "online-casino.com" },
    custom: { title: "custom_title", fail: "custom_prompt_fail", placeholder: "93.184.215.14 example.com" }
};

/**
 * Catalog of known sources: one tap adds them to sources.txt
 * @returns {Promise<void>}
 */
async function openCatalog() {
    const dialog = document.getElementById('catalog-dialog');
    const list = document.getElementById('catalog-list');
    const current = await fetchText('link/PERSISTENT_DIR/' + filePaths.sources, `${basePath}/${filePaths.sources}`).catch(() => "");
    const have = new Set(current.split('\n').map(l => l.replace(/^disabled\|/, '').replace(/#.*/, '').trim()).filter(Boolean));
    list.replaceChildren();
    CATALOG.forEach(({ name, url, note }) => {
        const row = document.createElement('div');
        row.className = 'catalog-row';
        const text = document.createElement('div');
        text.className = 'catalog-text';
        const title = document.createElement('span');
        title.className = 'catalog-name';
        title.textContent = name;
        const sub = document.createElement('span');
        sub.className = 'catalog-sub';
        sub.textContent = note ? `${new URL(url).hostname} · ${getString(note)}` : new URL(url).hostname;
        text.append(title, sub);
        const btn = document.createElement('md-text-button');
        const mark = () => { btn.textContent = getString('catalog_added'); btn.disabled = true; };
        btn.textContent = getString('hosts_add');
        if (have.has(url)) mark();
        btn.onclick = async () => {
            if (await handleAdd('sources', 'source_prompt_fail', url)) mark();
        };
        row.append(text, btn);
        list.appendChild(row);
    });
    dialog.show();
}

/**
 * Single "Add" entry point: dialog with type selector, plus search over all lists
 * @returns {void}
 */
function setupToolbar() {
    const dialog = document.getElementById('add-hosts-dialog');
    const input = document.getElementById('add-hosts-input');
    const catalogBtn = document.getElementById('catalog-open');
    let currentType = 'sources';

    // every box has its own + button, the dialog explains what that list is for
    document.querySelectorAll('.box-add').forEach(btn => {
        btn.title = getString('hosts_add');
        btn.setAttribute('aria-label', getString('hosts_add'));
        btn.addEventListener('click', () => {
            currentType = btn.dataset.add;
            document.getElementById('add-hosts-title').textContent = getString(ADD_TYPES[currentType].title);
            document.getElementById('add-hosts-desc').textContent = getString(`add_desc_${currentType}`);
            input.label = ADD_TYPES[currentType].placeholder;
            input.value = "";
            catalogBtn.style.display = currentType === 'sources' ? '' : 'none';
            dialog.show();
        });
    });
    catalogBtn.addEventListener('click', () => { dialog.close(); openCatalog(); });
    document.getElementById('add-hosts-confirm').addEventListener('click', async () => {
        if (await handleAdd(currentType, ADD_TYPES[currentType].fail, input.value)) dialog.close();
    });

    // Search and chip filters
    const search = document.getElementById('hosts-search');
    search.placeholder = getString('hosts_search');
    search.addEventListener('input', () => { searchQuery = search.value; refreshVisibility(); });
    document.querySelectorAll('#hosts-chips .chip').forEach(chip => {
        chip.onclick = () => {
            activeFilter = chip.dataset.filter;
            refreshVisibility();
            window.scrollTo?.(0, 0);
        };
    });
}

let actionRunning = false, isTerminalOpen = false;

/**
 * Run HostSentinel.sh with and display output in fake terminal
 * @param {String} args - argument for HostSentinel.sh
 * @returns {Promise<void>}
 */
function runHostSentinel(args) {
    const terminal = document.getElementById('action-terminal');
    const terminalContent = document.getElementById('action-terminal-content');
    const backButton = document.querySelector('.back-button');
    const FabContainer = document.querySelector('.action-container');
    const closeBtn = document.getElementById('close-terminal');

    closeBtn.onclick = () => closeTerminal();
    backButton.onclick = () => closeTerminal();

    if (!actionRunning) {
        actionRunning = true;
        terminalContent.innerHTML = '';
        const output = spawn("sh", [`${moduleDirectory}/HostSentinel.sh`, `${args}`]);
        output.stdout.on('data', (data) => appendOutput(data));
        output.stderr.on('data', (data) => appendOutput(data));
        output.on('exit', () => {
            if (isTerminalOpen) {
                closeBtn.classList.add('show');
                FabContainer.classList.add('show');
            }
            actionRunning = false;
        });
    }

    // Append output to terminal
    const appendOutput = (output) => {
        const p = document.createElement('p');
        p.className = 'action-terminal-output';
        p.textContent = output;
        terminalContent.appendChild(p);
        terminal.scrollTo({ top: terminal.scrollHeight, behavior: 'smooth' });
    };

    const closeTerminal = () => {
        if (!isTerminalOpen) return;
        terminal.close();
        setTimeout(() => {
            isTerminalOpen = false;
        }, 100);
    }

    // Open output terminal
    setTimeout(() => {
        isTerminalOpen = true;
        terminal.open();
        closeBtn.classList.remove('show');
        backButton.onclick = () => closeTerminal();
    }, 50);
}

/**
 * Find out custom hosts list and display it
 * @returns {void}
 */
function getCustomHostsList() {
    exec(`ls ${basePath} | grep "^custom.*\\.txt$" | grep -vx "custom.txt"`)
        .then(({ stdout, errno }) => {
            if (errno !== 0) return;
            const lines = stdout.split("\n");
            displayHostsList(lines, "import_custom");
        });
}

/**
 * Import custom hosts with file selector
 * @returns {void}
 */
async function importCustomHost() {
    const filePath = await FileSelector.getFilePath("txt");
    if (filePath) {
        const fileName = filePath.split('/').pop().replace(/ /g, '_');
        const destPath = `${basePath}/custom_${fileName}`;
        const result = await exec(`
            cp -f "${filePath}" "${destPath}"
            chmod 644 "${destPath}"
        `);
        if (result.errno === 0) {
            showPrompt(getString('global_saved', destPath));
            await new Promise(resolve => setTimeout(resolve, 100));
            getCustomHostsList();
        } else {
            showPrompt(getString('global_save_fail'), false);
            console.error('Error copying file:', result.stderr);
        }
    }
}

/**
 * Setup dev editor for system files
 * @returns {void}
 */
function setupDevEditor() {
    const header = document.querySelector('.box-header.import');
    const helpBtn = header.querySelector('.help-btn');
    if (!helpBtn) return;

    const editBtn = document.createElement('md-outlined-icon-button');
    editBtn.className = 'dev-edit-btn';
    editBtn.innerHTML = `
        <md-icon><svg xmlns="http://www.w3.org/2000/svg" height="22px" viewBox="0 -960 960 960" width="22px"><path d="M200-200h57l391-391-57-57-391 391v57Zm-80 80v-170l528-527q12-11 26.5-17t30.5-6q16 0 31 6t26 18l55 56q12 11 17.5 26t5.5 30q0 16-5.5 30.5T817-647L290-120H120Zm640-584-56-56 56 56Zm-141 85-28-29 57 57-29-28Z"/></svg></md-icon>
    `;
    editBtn.onclick = async () => {
        const fileName = "_demo";
        const content = `::1 localhost ip6-localhost ip6-loopback\n0.0.0.0 test.com\n`;
        const fileNameInput = document.getElementById('file-name-input');
        setEditorValue(content);
        fileNameInput.value = fileName;
        openFileEditor(fileName);
    };
    header.insertBefore(editBtn, helpBtn);
}

/**
 * Open file name editor
 * @param {string} fileName - Current file name
 * @returns {Promise<void>}
 */
async function fileNameEditor(fileName) {
    const fileNameInput = document.getElementById('file-name-input');
    const rawFileName = fileName.replace("custom", "").replace(".txt", "");
    fileNameInput.value = rawFileName;
    // Editor support for file smaller than 128KB
    const result = await exec(`[ $(wc -c < ${basePath}/${fileName}) -lt 131072 ] || exit 1`);
    if (result.errno === 0) {
        const content = await fetchText(`link/PERSISTENT_DIR/${fileName}`, `${basePath}/${fileName}`).catch(() => "");
        setEditorValue(content);
        openFileEditor(fileName);
    } else {
        // Only rename is supported for large files
        openFileEditor(fileName, false);
        showPrompt(getString('global_file_too_large'));
    }
}

let setupEditor = false;
let codeEditor;
let lineWrappingEnabled = false;
const lineWrapping = new Compartment();

const editorTheme = EditorView.theme({
    '&': {
        height: '100%',
        width: '100%',
        boxSizing: 'border-box',
        direction: 'ltr',
        color: 'var(--md-sys-color-on-surface)',
        backgroundColor: 'var(--md-sys-color-surface-container-high)',
    },
    '.cm-gutters': {
        color: 'var(--md-sys-color-outline)',
        backgroundColor: 'var(--md-sys-color-surface-container-low)',
        borderRight: '1px solid var(--md-sys-color-outline-variant)',
    },
    '.cm-activeLineGutter': {
        color: 'var(--md-sys-color-on-surface)',
        backgroundColor: 'var(--md-sys-color-surface-container)',
    },
    '.cm-scroller': {
        width: '100%',
        minWidth: '0',
    },
    '.cm-content': {
        flex: '1 1 auto',
        minWidth: '0',
        caretColor: 'var(--md-sys-color-primary)',
    },
    '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: 'var(--md-sys-color-primary)',
    },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
        backgroundColor: 'var(--md-sys-color-secondary-container) !important',
    },
});

/**
 * Set the editor content before or after CodeMirror has been initialized.
 * @param {string} content - File content to display
 * @returns {void}
 */
function setEditorValue(content) {
    if (codeEditor) {
        codeEditor.dispatch({
            changes: { from: 0, to: codeEditor.state.doc.length, insert: content },
        });
        return;
    }
    document.getElementById('edit-input').textContent = content;
}

/**
 * Enable or disable CodeMirror's visual line wrapping.
 * @param {boolean} enabled - Whether lines should wrap to the editor width
 * @returns {void}
 */
function setLineWrapping(enabled) {
    lineWrappingEnabled = enabled;
    codeEditor.dispatch({
        effects: lineWrapping.reconfigure(enabled ? EditorView.lineWrapping : []),
    });

    const lineWrapButton = document.getElementById('line-wrap-btn');
    lineWrapButton.selected = enabled;
    codeEditor.requestMeasure();
}
/**
 * Open file editor
 * @param {string} lastFileName - Name of the last file edited
 * @param {boolean} openEditor - Whether to open the file editor, false goes to file name editor only
 * @returns {void}
 */
function openFileEditor(lastFileName, openEditor = true) {
    const backButton = document.querySelector('.back-button');
    const saveButton = document.getElementById('save-btn');
    const lineWrapButton = document.getElementById('line-wrap-btn');
    const editor = document.getElementById('edit-content');
    const bodyContent = document.getElementById('page-hosts');
    const editorInput = document.getElementById("edit-input");
    const fileNameInput = document.getElementById('file-name-input');

    if (!setupEditor) {
        setupEditor = true;
        fileNameInput.addEventListener('input', adjustFileNameWidth);
        saveButton.onclick = saveFile;
        lineWrapButton.onclick = () => setLineWrapping(!lineWrappingEnabled);
        const initialContent = editorInput.textContent;
        editorInput.replaceChildren();
        codeEditor = new EditorView({
            state: EditorState.create({
                doc: initialContent,
                extensions: [
                    lineNumbers(),
                    highlightActiveLineGutter(),
                    history(),
                    keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
                    lineWrapping.of([]),
                    editorTheme,
                ],
            }),
            parent: editorInput,
        });
    }

    // Adjust width of fileName dynamically
    function adjustFileNameWidth() {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        ctx.font = window.getComputedStyle(fileNameInput).font;
        const textWidth = ctx.measureText(fileNameInput.value).width;
        const maxWidth = window.innerWidth * 0.8 - 150;
        fileNameInput.style.width = `${Math.min(Math.ceil(textWidth) + 2, maxWidth)}px`;
    }
    adjustFileNameWidth();

    // Show editor
    document.body.classList.add('editor-active');
    bodyContent.style.overflowY = 'hidden';

    // Open file editor
    if (openEditor) {
        editor.open();
        requestAnimationFrame(() => codeEditor.requestMeasure());
        backButton.onclick = () => closeEditor();

        // Handle system file editor UI
        const isSystemFile = Object.values(filePaths).includes(lastFileName);
        const fileNameEditor = document.querySelector('.file-name-editor');
        const spans = fileNameEditor.querySelectorAll('span');
        if (isSystemFile) {
            spans.forEach(span => span.style.display = 'none');
            fileNameInput.readOnly = true;
            fileNameInput.style.width = 'auto';
        } else {
            spans.forEach(span => span.style.display = 'inline');
            fileNameInput.readOnly = false;
            adjustFileNameWidth();
        }
    } else {
        setTimeout(() => fileNameInput.focus(), 1000);
    }

    // Alternative way to close about docs with back button
    const closeEditor = () => {
        // Check if editor is actually active
        if (!editor.classList.contains('open') && !document.body.classList.contains('editor-active')) return;
        
        editor.close();
        document.body.classList.remove('editor-active');
        bodyContent.style.overflowY = 'auto';
        document.querySelectorAll('.box li').forEach(li => {
            li.scrollTo({ left: 0, behavior: 'smooth' });
        });
        codeEditor.scrollTo(0, 0);
    }

    // Save file
    async function saveFile() {
        const newFileName = fileNameInput.value;
        const content = codeEditor.state.doc.toString().trim();
        if (newFileName === "") {
            showPrompt(getString('global_file_name_empty'), false);
            return;
        }
        let command;
        const isSystemFile = Object.values(filePaths).includes(lastFileName);
        if (isSystemFile) {
            // Save system file directly
            command = `
                cat << 'HostEditorEOF' > ${basePath}/${lastFileName}
${content}
HostEditorEOF
                chmod 644 ${basePath}/${lastFileName}`;
        } else if (openEditor) {
            // Save custom file
            command = `
                [ ! -f ${basePath}/${lastFileName} ] || rm -f ${basePath}/${lastFileName}
                cat << 'HostEditorEOF' > ${basePath}/custom${newFileName}.txt
${content}
HostEditorEOF
                chmod 644 ${basePath}/custom${newFileName}.txt`;
        } else {
            // Rename file
            command = `mv -f ${basePath}/${lastFileName} ${basePath}/custom${newFileName}.txt`;
        }
        const result = await exec(command);
        if (result.errno === 0) {
            showPrompt(getString('global_saved', `${basePath}/custom${newFileName}.txt`));
        } else {
            showPrompt(getString('global_save_fail'), false);
            console.error("Failed to save file:", result.stderr);
        }
        getCustomHostsList();
        closeEditor();
    }
}

/**
 * Setup rename dialog
 */
function setupRenameDialog() {
    const regex = /[$<>[\]{}`]/;
    const renameDialog = document.getElementById('edit-hosts-dialog');
    renameDialog.querySelectorAll('md-outlined-text-field').forEach(el => {
        el.oninput = () => {
            const value = el.value;
            el.value = value.replace(regex, '');
        }
    });
    renameDialog.querySelector('.close-btn').onclick = () => renameDialog.close();
    document.getElementById('edit-hosts-confirm').onclick = () => {
        const currentLine = renameDialog.dataset.currentLine;
        const fileType = renameDialog.dataset.fileType;
        const isDisabled = renameDialog.dataset.isDisabled === "true";

        const newLink = renameDialog.querySelector('#edit-hosts-link').value;
        const newName = renameDialog.querySelector('#edit-hosts-name').value;
        let newLine = `${isDisabled ? 'disabled|' : ''}${newLink}`;
        if (newName) newLine += ` # ${newName}`;

        replaceLine(`${basePath}/${filePaths[fileType]}`, currentLine, newLine).then(() => {
            loadFile(fileType);
        });
        renameDialog.close();
    };
}


// Lifecycle: Initial mount to DOM
export function mount() {
    setupToolbar();
    setupFolding();
    setupHelpMenu();
    setupDocsMenu();
    setupRenameDialog();
    if (import.meta.env.DEV) setupDevEditor();

    // Event listeners for action buttons
    const actionBtn = document.getElementById("action-btn");
    const forceUpdateButton = document.getElementById('force-update-btn');
    const importBtn = document.getElementById("import-custom-button");

    actionBtn.onclick = () => runHostSentinel("--action");
    forceUpdateButton.onclick = () => runHostSentinel("--force-update");
    importBtn.onclick = () => importCustomHost();
    const checkBtn = document.getElementById('check-sources');
    checkBtn.title = getString('check_sources');
    checkBtn.setAttribute('aria-label', getString('check_sources'));
    checkBtn.onclick = checkSources;
    document.getElementById('dead-remove').onclick = async () => {
        document.getElementById('dead-dialog').close();
        const n = (await exec(`sh ${moduleDirectory}/HostSentinel.sh --remove-dead-sources`)).stdout.trim();
        deadSources = {};
        loadFile('sources');
        toast(getString('check_removed', n || '0'));
    };
}

// Lifecycle: Each time page becomes visible
export function onShow() {
    updateUIVisibility();
    Promise.all([loadSourceStats(), loadSourceCheck()]).finally(() => ["custom", "sources", "blacklist", "whitelist", "sources_whitelist"].forEach(loadFile));
    getCustomHostsList();
}

// Lifecycle: Each time page is hidden
export function onHide() {
    document.querySelectorAll('.fab-container').forEach(c => c.classList.remove('show', 'inTerminal'));
    document.getElementById('save-btn')?.classList.remove('show');
    document.getElementById('line-wrap-btn')?.classList.remove('show');
}
