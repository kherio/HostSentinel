import { exec, spawn } from 'kernelsu-alt';
import { moduleDirectory, basePath, showPrompt, reboot } from './util.js';
import { getString } from './language.js';

const script = `${moduleDirectory}/HostSentinel.sh`;

/**
 * Read the result of the last update check (written by HostSentinel.sh --check-update)
 * @returns {Promise<{available: boolean, version: string, code: number, checked: number}|null>}
 */
export async function readUpdateStatus() {
    const result = await exec(`cat ${basePath}/update_status`);
    if (result.errno !== 0) return null;
    const get = (key) => result.stdout.match(new RegExp(`^${key}=(.*)$`, 'm'))?.[1]?.trim() ?? '';
    return {
        available: get('update_available') === '1',
        version: get('update_latest_version'),
        code: Number(get('update_latest_code')) || 0,
        checked: Number(get('update_checked')) || 0,
    };
}

/**
 * Check for a new module version. Without force the script skips the network
 * when it already checked in the last 6 hours.
 * @param {boolean} force - Ignore the 6 hour throttle
 * @returns {Promise<{ok: boolean, disabled: boolean, status: object|null}>}
 */
export async function checkForUpdate(force = false) {
    const result = await exec(`sh ${script} --check-update${force ? ' --force' : ''}`, { env: { WEBUI_QUIET: 'true' } });
    return {
        ok: result.errno === 0,
        disabled: result.stdout.includes('disabled'),
        status: await readUpdateStatus(),
    };
}

let running = false;

/**
 * Run HostSentinel.sh with arguments and stream the output into the run dialog
 * @param {string} title - Dialog title
 * @param {string[]} args - Arguments for HostSentinel.sh
 * @param {Object} [env] - Extra environment variables
 * @returns {Promise<{code: number, output: string}>}
 */
export function runInDialog(title, args, env = {}) {
    return new Promise((resolve) => {
        if (running) {
            resolve({ code: -1, output: '' });
            return;
        }
        running = true;
        const dialog = document.getElementById('run-dialog');
        const log = document.getElementById('run-log');
        const closeBtn = document.getElementById('run-close');
        const status = document.getElementById('run-status');
        document.getElementById('run-title').textContent = title;
        log.textContent = '';
        status.textContent = '';
        status.className = '';
        closeBtn.disabled = true;
        closeBtn.onclick = () => dialog.close();
        dialog.show();

        let output = '';
        const append = (chunk) => {
            const line = String(chunk).endsWith('\n') ? String(chunk) : `${chunk}\n`;
            output += line;
            log.textContent += line;
            log.scrollTop = log.scrollHeight;
        };
        const proc = spawn('sh', [script, ...args], { env: { WEBUI_QUIET: 'true', ...env } });
        proc.stdout.on('data', append);
        proc.stderr.on('data', append);
        proc.on('exit', (code) => {
            running = false;
            closeBtn.disabled = false;
            status.textContent = getString(code === 0 ? 'run_done' : 'run_failed');
            status.className = code === 0 ? 'ok' : 'err';
            resolve({ code, output });
        });
    });
}

/**
 * Download, verify and install the latest version, then offer a reboot
 * @returns {Promise<boolean>} - Whether a new version was installed
 */
export async function startUpdate() {
    const { code, output } = await runInDialog(getString('update_installing'), ['--update'], { KSU_WEBUI: 'true' });
    const installed = code === 0 && output.includes('update installed');
    if (installed) {
        if (output.includes('no reboot needed')) showPrompt(getString('update_done_hot'), true, 10000);
        else showPrompt(getString('update_done_reboot'), true, 10000, getString('global_reboot'), reboot);
    }
    return installed;
}
