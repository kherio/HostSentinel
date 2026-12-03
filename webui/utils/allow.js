// Allow a blocked domain for good or for a while (shared by Home and the network monitor)
import { exec } from 'kernelsu-alt';
import { moduleDirectory, shQuote, showPrompt } from './util.js';
import { getString } from './language.js';
import { openRowMenu } from './menu.js';

export const TEMP_ALLOW_MINUTES = 60;

/**
 * Allow domains. minutes = 0 whitelists them, otherwise they are re-blocked after that time
 * @param {string[]} domains
 * @param {number} minutes
 * @returns {Promise<boolean>} true when it worked
 */
export async function allowDomains(domains, minutes = 0) {
    const sh = `sh ${moduleDirectory}/HostSentinel.sh`;
    let ok = true;
    if (minutes > 0) {
        for (const d of domains) {
            const r = await exec(`${sh} --allow-temp ${shQuote(d)} ${minutes}`);
            if (r.errno !== 0) ok = false;
        }
    } else {
        ok = (await exec(`${sh} --whitelist ${domains.map(shQuote).join(' ')}`)).errno === 0;
    }
    const name = domains.join(' ');
    if (ok) {
        showPrompt(minutes > 0 ? getString('allow_temp_prompt', name) : getString('query_remove_prompt', name));
    } else {
        showPrompt(getString('query_remove_error', name), false);
    }
    return ok;
}

/**
 * Tell where a blocked domain comes from (sources, blacklist, custom rules)
 * @param {string} domain
 * @returns {Promise<void>}
 */
export async function showWhyBlocked(domain) {
    const r = await exec(`sh ${moduleDirectory}/HostSentinel.sh --why ${shQuote(domain)}`, { env: { WEBUI_QUIET: 'true' } });
    const names = r.stdout.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
        const [kind, ...rest] = l.split(' ');
        const arg = rest.join(' ');
        if (kind === 'source') { try { return new URL(arg).hostname; } catch { return arg; } }
        if (kind === 'blacklist') return getString('why_blacklist');
        if (kind === 'custom') return arg;
        return null;
    }).filter(Boolean);
    showPrompt(names.length ? getString('why_result', domain, [...new Set(names)].join(', ')) : getString('why_unknown', domain));
}

/**
 * Menu with "allow always" / "allow 1 hour" next to a button
 * @param {HTMLElement} anchor
 * @param {string[]} domains
 * @param {(ok: boolean, minutes: number) => void} done
 */
export function openAllowMenu(anchor, domains, done) {
    openRowMenu(anchor, [
        { icon: 'check', label: getString('allow_always'), run: async () => done(await allowDomains(domains, 0), 0) },
        { icon: 'timer', label: getString('allow_one_hour'), run: async () => done(await allowDomains(domains, TEMP_ALLOW_MINUTES), TEMP_ALLOW_MINUTES) },
        { icon: 'info', label: getString('why_item'), run: () => showWhyBlocked(domains[0]) }
    ]);
}
