## HostSentinel
Systemless hosts for APatch, KernelSU and Magisk

---

# Changelog
### 3.7.0 (HostSentinel)
- new "Pause by app" (More): blocking is off while one of the chosen apps is on screen and comes back a few seconds after leaving it (screen off included). The pause applies to the whole phone, as a hosts file cannot filter per app
- inspect apps: Google Play services is shown by name instead of its package list
### 3.6.2 (HostSentinel)
- inspect apps: "Inspect another app" is available while a capture is running. The capture already records every app, so choosing another one just opens it and shows its domains
### 3.6.1 (HostSentinel)
- updates: one clear message. The hot install now reports whether it applied everything; if so the updater says no reboot is needed (just reopen HostSentinel) and only asks for a reboot when it is really required (operating modes that cannot be hot installed)
### 3.6.0 (HostSentinel)
- inspect apps: the capture also reads the server name (SNI) of every https connection, so an app shows up with the domains it contacts even when its DNS queries are not visible (system cache, encrypted DNS, another process). Uses the first packets of each connection (iptables connbytes, u32 as a fallback); `--diagnose` reports which one worked. `hs-dnslog` prints `<uid> <name> SNI`
### 3.5.0 (HostSentinel)
- inspect apps: the system DNS cache is emptied when a capture starts (cached answers never reach the network, so their queries were missing)
- inspect apps: new "Direct connections (IPs)" list per app, read from /proc/net: shows what an app reaches without asking the resolver and warns when it uses encrypted DNS (DoH/DoT), which a hosts file cannot filter. `--diagnose` reports the cache flush
### 3.4.1 (HostSentinel)
- webui: the Inspect apps window is taller and wider, so the app list shows many more rows
### 3.4.0 (HostSentinel)
- inspect apps: "Something not working?" on an app lists its blocked domains most likely to be needed (same name as the app, functional names, tracker-looking ones last); allow them for 1 hour and the app opens to test
- inspect apps: "Compare with blocking" records the app again with the protection on and compares domains and queries with the capture without blocking, warning when activity drops a lot. `--inspect-app <secs> <uid|-> <dnsoff|-> [keep]`
### 3.3.0 (HostSentinel)
- inspect apps simplified: pick an app and it opens by itself while its DNS requests are recorded (5 min); come back to HostSentinel and its domains are shown right away. No duration or mode choices any more
### 3.2.1 (HostSentinel)
- inspect apps: coming back after using the inspected app now shows its domains right away (the app is remembered); the capture controls fold away behind "Capture again" while there is a result to read; a notification says when a capture is finished
### 3.2.0 (HostSentinel)
- timed pause: Pause on Home asks for 5 min, 15 min, 1 h or until you resume; the protection comes back by itself (also after a reboot) and Home shows when. `--pause [minutes]`
- inspect apps: if Private DNS is on (it hides the queries), it offers to turn it off during the capture and restores it afterwards; refuses to start while the protection is paused
- notifications (switch in More): 3 scheduled updates in a row with failed sources, an update discarded by the safety net, and other enabled modules that also replace the hosts file. `--check-conflicts`, diagnose lists them
### 3.1.3 (HostSentinel)
- inspect apps: fixed an empty result when none of the captured domains was in the blocklist; a capture that died halfway no longer leaves the button stuck on "capturing"; `--diagnose` reports the last capture
### 3.1.2 (HostSentinel)
- inspect apps: the one-app capture no longer filters by uid in iptables (it could miss queries that the all-apps capture saw); everything is captured and the chosen app is selected afterwards, with a back arrow to see the rest
### 3.1.1 (HostSentinel)
- webui: fixed the Close button of Inspect apps (and its Block-all confirmation) doing nothing
### 3.1.0 (HostSentinel)
- webui: Inspect apps can capture a single app. Pick a duration (30 s to 10 min), then "All apps" or "One app…" and choose it from your installed apps (with names and icons). The list updates live while capturing
- module: `--inspect-app <secs> [uid]` filters the capture by uid with an iptables owner match
### 3.0.0 (HostSentinel)
- module: safety net for updates. A new hosts file that lost more than half of its entries (same sources) or is empty is discarded and the working one is kept; after writing, the file is verified and the previous one is put back if it is incomplete. `--diagnose` shows the reason
- webui: Inspect apps shows app icons, has a search box (apps and domains), remembers and dates the last capture, can block all the allowed domains of an app at once (with confirmation) and opens straight from Home
- webui: More is reorganized: a new Tools section (Inspect apps, Diagnostics), and a shortcut to AdReaper for the ads a hosts file cannot block
### 2.9.0 (HostSentinel)
- docs: README with screenshots
- webui: in Inspect apps, tapping the Blocked / Allowed badge of a domain now toggles it (allow or block) in one tap; the row menu also offers "allow for 1 hour"
### 2.8.0 (HostSentinel)
- webui: new "Inspect apps" (More). Captures for 30-120 s the DNS queries of every app and shows, per app, which domains it asks for and whether each one is blocked or allowed, with Block / Allow actions. Blocking is paused during the capture and restored afterwards (also after a reboot). Needs arm64, iptables with NFLOG and Private DNS off
- native: `hs-dnslog` (source in `native/`), a tiny NFLOG reader that logs the uid and name of DNS queries
### 2.7.1 (HostSentinel)
- module: updates download only the lists that changed. Besides Last-Modified, the ETag of each list is sent back to the server (`If-None-Match`), so GitHub raw lists, which never send Last-Modified, now answer "not modified" instead of being downloaded again on every update
### 2.7.0 (HostSentinel)
- webui: visual refresh. System sans-serif font everywhere, a bigger status card on Home (state icon, large blocked counter, moving bar while updating), pure black theme for OLED screens (switch in More), light haptic feedback
- webui: clearer list names (Blocklists, Allowlists, Allowed, Blocked, Advanced rules) in English and Spanish
- webui: Hosts lists fold and unfold from their title with a counter, state is remembered; they open on their own while searching or filtering
- webui + module: every source shows a health dot (ok / empty / failed / disabled) and its download size
- webui: removing an entry shows an "Undo" button instead of being final
### 2.6.1 (HostSentinel)
- webui + module: new "Check links" button in the Sources box tests every source and marks the dead ones (404, 403...); one tap removes them (`--check-sources`, `--remove-dead-sources`). Nothing is removed when there is no connection
- module: sources can be plain domain lists (one hostname per line) and adblock lists (`||example.com^`); rules with options, paths or cosmetic filters are skipped
- webui: adding entries is simpler: every list (Sources, Whitelist Sources, Whitelist, Blacklist, Custom Rules) has its own + button and the dialog explains what that list is for; empty lists stay visible
- module: faster updates, each source is cleaned and sorted only when its download changed and the final list is merged from the sorted lists instead of sorting everything again; hostnames are lowercased so Ads.com and ads.com count once
- webui: Blacklist and Whitelist take effect right away when you add a domain, no update needed
- webui + module: Backup now also keeps the update schedule, the operating mode and imported custom rule files; restore only writes known files
- webui + module: More > Diagnostics shows a report (mode, root, mounts, hosts, failed sources, schedule, kernel log) with a copy button (`--diagnose`)
- catalog: Hagezi entries use its `wildcard/*-onlydomains.txt` lists, the old `hosts/` paths no longer exist
### 2.6.0 (HostSentinel)
- webui + module: "Where is it from?" in the Allow menu shows which source, blacklist entry or custom rule blocks a domain (`--why <domain>`)
- webui: Home warns when sources failed in the last update or when scheduled updates stopped working (hosts older than 3 days)
- webui: Hosts and More open with fewer shell calls (one batched call instead of several), no shell fallback for missing list files
- webui: fixed the Modes, Usage and FAQ pages failing to load (404), the docs are read from master
### 2.5.1 (HostSentinel)
- webui: selecting a filter in Hosts shows its full list instead of the collapsed preview
- webui: Home counters and last update show right after an install or update (cached values, direct hosts file stat, count fallback)
- webui: the Home host list is read in pages with the shell instead of loading the whole hosts file, so the module is usable right away
- webui + module: opening Home no longer runs a blocking network update check (it reads the saved result and checks in the background), fewer shell calls at start, counters restored at boot
### 2.5.0 (HostSentinel)
- webui: source catalog, add known blocklists with one tap from Hosts > Add
- webui + module: configurable update schedule (time and weekdays) and an option to update only on Wi-Fi (`--set-schedule`, `--cron-update`)
- webui + module: temporary allow, "Allow for 1 hour" on Home and in the network monitor; the domain is blocked again automatically, also after a reboot (`--allow-temp`, `--expire-temp`)
- webui + module: each source shows how many domains it contributes that no other source has
### 2.4.1 (HostSentinel)
- webui: Home counters appear faster (last status painted instantly, module files read in parallel, last update read with stat, long hosts list loaded afterwards)
### 2.4.0 (HostSentinel)
- module: renamed everything to HostSentinel (module id, data folder, scripts); installing over an older version migrates lists, settings, cache and schedule and retires the previous module
- module: removed the third party companion app installer and the translation bundle downloader
- webui: Allow button next to every domain in the network monitor
- webui: new Hosts tab with filter chips (All, Sources, Allowed, Blocked, Rules), counters and an empty state
### 2.3.1 (HostSentinel)
- release: the zip is now published as HostSentinel.zip (HostSentinel.zip is kept for older versions)
- scripts/update: more diagnostics while updating (download size, curl and installer exit codes)
- webui: hosts rows are cards with a menu (edit, enable/disable, copy, delete); Home status card is tinted by state
- docs: README lists the improvements over upstream
### 2.3.0 (HostSentinel)
- scripts/HostSentinel: sources are downloaded in parallel (up to 6 at once) and cleaned in their own job
- scripts/HostSentinel: conditional downloads (If-Modified-Since, gzip) with a local cache; a failed source falls back to its cached copy
- scripts/HostSentinel: skip the rebuild when no source or local list changed
- webui: hosts page search + single Add dialog, switches and per-source domain counts; Allow/Block from Home search; auto-update switch with next run
- scripts/HostSentinel: new --blacklist <domain>; per-source stats for the webui
- webui: hosts page no longer builds shell commands from raw input
### 2.2.0 (HostSentinel)
- scripts/update: new update detector and updater (--check-update, --update), sha256 verified, only from this repo's releases
- scripts/update: canary builds now come from the repo's `canary` pre-release instead of nightly.link
- scripts/HostSentinel: sanitize downloaded hosts (curl -f, only valid `ip host` lines kept)
- scripts/HostSentinel: write the hosts file in one go, clear stale temp files, no globbing on user lists
- scripts/HostSentinel: --force-update (and cron) no longer run next to another instance
- scripts/HostSentinel: exact matching for --whitelist and --query
- scripts/HostSentinel: fix tcpdump probe, restore hosts on ctrl+c
- scripts/post-fs-data: fix MODPATH, tolerate missing denylist_enforce
- scripts/service: unified crond start, no self-disable on a transient unwritable hosts, link guard on Magisk
- scripts/uninstall: define APP_PACKAGE, stop our crond
- scripts/app: verify the companion app's sha256, curl only
- webui: sanitize rendered docs, drop the third party mirror, harden link opening
- webui: new home with status, counters, quick actions and update banner

### 2.1.5
- webui: use codemirror editor
- scripts: support KSU late load
- scripts/post-fs-data: add nomount metamodule support

### 2.1.4
- scripts/service: fix module.prop edit
- scripts/HostSentinel: handle bad curl env
- webui: multiple host render on show (#206)
- scripts/HostSentinel: drop curl -Z usage
- webui/locales: updates

### 2.1.3
- scripts/post-fs-data: update ksu_susfs_open_redirect routine
- webui: add scroll into view on input focus
- scripts/service: rework module.prop description update
- scripts: actually use boot-completed.sh

### 2.1.2
- webui/locales: new translations
- webui: other small fixes
- scripts: hot install support
- webui: new list active styling, clean up close button
- webui/hosts: add rename dialog
- webui/hosts: support disable source
- webui: migrate to material web component
- webui: add formatting support to translation strings
- webui: refactor routing, file selector

### 2.1.1
- scripts/post-fs-data: reorder rules for ksun ksuv3 migration
- scripts/HostSentinel: ignore comments inline after entry
- scripts/post-fs-data: move metamodule-capable APatch to mode 2
- webui/home: setup link only when file not found
- scripts/service: pre-calc module.prop values
- webui/locales: updates

### 2.1.0
- module: remove skip_mount content
- webui/js: Use WebUI X API for Intent (#158)
- scripts/HostSentinel: force kill old HostSentinel instance
- webui: append mode options dynamically
- Documentation: update ZygiskNext information

### 2.0.9
- webui/js: fix mirror link not loading
- scripts/HostSentinel: update translation bundle when installing canary
- webui: rework prompt message
- webui/js: use crowdin branch for documentation
- webui/js: fix multiple event listener
- scripts: add mode 10 to support for KernelSU v2.1.2+

### 2.0.8
- scripts/post-fs-data: add ZN 1.3.0 mode 2 support
- webui: various changes for rtl languages
- webui: add kernelsu-alt to dependency
- scripts/post-fs-data: add NeoZygisk into denylist_handlers
- scripts/post-fs-data: add mode 10001
- webui: fix abnormal color and content height
- webui: fix restore json config

### 2.0.7
- webui: adapted WebUI-X back gesture interceptor
- webui: fix favicon not loading in WebUI-X
- webui: add support for right-to-left language
- webui: new color scheme, refactored ui
- webui: new button to update to latest canary version in 'more' page
- webui: better custom background support. custom.css will not be updated if you're upgrading from an older version, please extract from zip and replace manually if needed. [detail](https://github.com/kherio/HostSentinel/blob/master/Documentation/customize.md)
- scripts: custom.txt now support 'disable|' prefix to disable specific host. This feature is also available in webui.
- translation: use Crowdin for translation service. [detail](https://github.com/kherio/HostSentinel/blob/master/Documentation/localize.md)
- translation: new language: French, Portuguese (Brazilian). [contributor](https://github.com/kherio/HostSentinel/blob/master/webui/locales/CONTRIBUTOR.md)

### 2.0.6
- webui/js: remove unnecessary line when no custom hosts
- webui/css: update WebUI-X css import address
- webui/locales: add Polish translation
- webui: drop homescreen shortcut button
- scripts/post-fs-data: various mode probing hardening

### 2.0.5
- action: remove MMRL from action redirect WebUI
- webui: fix some false error log
- scripts: probe ReZygisk for mode 2
- scripts: properly detect susfs enabled_features

### 2.0.4
- scripts: pull shamiko out of mode 2

### 2.0.3
- webui: ksu.spawn on update
- webui: ksu.spawn on tcpdump
- webui: WebUI X support and fixes
- webui/locales: JP and CN
- scripts: --install-canary
- scripts: whitelist wildcarding support

### 2.0.2
- webui: Add support to create home screen shortcut in WebUI X
- webui: optimize animation
- webui: fix input box text not centered issue, better input box experience
- webui: drop support to old version of MMRL
- webui: add favicon to hosts link
- scripts: Fix webui crash when using AdAway
- webui: add Swedish translation (#103, @Sopor)

### 2.0.1
- webui: MMRL: monet color scheme support, fixed hosts query issue, better overall UI.
- webui: add mirror link to built-in docs.
- webui: refine tablet UI.
- webui: add HostSentinel config export/restore feature.
- webui: add custom.css and custom background support for webui customization, refer to [customization guide](https://github.com/kherio/HostSentinel/blob/master/Documentation/customize.md).
- webui: add force update hosts button.
- webui: more minor improvement.
- scripts: MKSU: notmpfs also implies nomount.
- documentation: Add Italian Translation (#96, @luigimak)
- webui: Update Greek Translation (#97, @VisionR1)
- documentation: update Turkish documentation (#100, @berkmirsatk)
- documentation: Update Rem01Gaming sources link (#101, @Rem01Gaming)

### 2.0.0
- webui: improve ui
- webui: add hosts query feature
- webui: add custom hosts import and edit feature
- webui: add language memory
- webui: add more integrated documentation
- webui: Easter egg for April Fools' Day
- scripts: Easter egg for April Fools' Day
- scripts: optimize remote whitelist routine
- documentation: Improve Turkish Translation (#91, @mikropsoft)

### 1.9.9
- webui: add whitelist sources
- scripts: add support for remote whitelist source
- scripts: download: test for curl parallel
- scripts: simplify rwdir lookup

### 1.9.8
- webui: optimize
- webui/css: better input box styling
- webui/js: su -> sh
- scripts/HostSentinel: use persistent dir for cron logs

### 1.9.7
- scripts: add /dev as tmpfs dir

### 1.9.6
- webui: permission request on MMRL
- webui/locales: Turkish translation
- webui/locales: Arabic translation
- webui/locales: Italian translation

### 1.9.5
- scripts: implement mode 9 - ksu_susfs_bind_kstat
- webui/html: add mode 9 as an option

### 1.9.4
- scripts/service: kstat spoofing on mode 1
- scripts/HostSentinel: prevent hosts file deadlock
- scripts/HostSentinel: opt prompt

### 1.9.3
- scripts: drop susfs_clone_perm
- scripts/HostSentinel: implement query
- scripts/HostSentinel: adblock: insert newline after every download

### 1.9.2
- webui: optimize ui
- scripts: proper hosts module disabler function
- scripts/HostSentinel: adblock: filter out "!"
- scripts/HostSentinel: revert parallel downloads due to race condition

### 1.9.1
- scripts/HostSentinel: quick reset/restore
- webui/html: optimize input experience
- webui/locales: greek translation

### 1.9.0
- webui: MMRL no-js-api warning
- webui: multi language documentation

### 1.8.9
- webui/locales: spanish translation
- scripts/HostSentinel: concurrent source downloads
- scripts/service: mode 1 fixups

### 1.8.8
- webui: QS-tile app install 
- scripts/customize: QS-tile app install
- webui/locales: russian + ukranian
- scripts/post-fs-data: AP-litemode/MKSU-nomount support

### 1.8.7
- webui/locales: Czech language
- webui/css: language menu auto sizing
- webui/css: fix word overflow in control panel
- webui/js: initialize dev option
- webui/locales: Add Indonesian translation
- webui/locales: update chinese translation

### 1.8.6
- scripts: restore mode 1 on legacy susfs
- webui: integrated documentation
- scripts: mode 6 support for KSU_NEXT
- webui: add german translation

### 1.8.5
- webui: add chinese translation
- webui: introduce multi-language support
- webui: various ui tweaks

### 1.8.4
- scripts: sync to recent susfs policies
- webui/css: center toggle vertically

### 1.8.3
- scripts/HostSentinel: custom-cron input validation
- scripts/action: fixups for recent mmrl
- scripts: lots of small optimizations

### 1.8.2
- scripts/HostSentinel: partial custom-cron validation
- scripts/HostSentinel: simple tcpdump wrapper
- webui: minor ui adjust
- scripts/HostSentinel: HostSentinel --action

### 1.8.1
- webui: add cron toggle
- module: add HostSentinel onto $PATH (Magisk)
- scripts/HostSentinel: proper cron support

### 1.8.0
- scripts/HostSentinel: add HostSentinel onto $PATH (APatch / KernelSU)
- scripts/action: add exec time stat
- scripts/HostSentinel: backend optimizations, lots of it
- webui: change toggle position
- webui: fix element overflow

### 1.7.9
- module: action webui redirect
- module: emoji updates
- scripts/action: wrapperrize
- scripts: toybox/busybox-related fixes
- scripts: lots and lots of small optimizations
- scripts: a few hardening changes
- scripts/customize: better conflict avoidance

### 1.7.8
- webui: add update toggle enable/disable
- scripts/post-fs-data: update apatch mode2 condition
- scripts/action: crc32 instead of md5sum
- scripts/action: single-instance lock
- scripts/service: restore mode1 kstat spoof
- documentation: current events, magic mount for apatch, ksu?
- webui/js: optimized grepping
- webui: enhance UI on MMRL
- relations: mmrl: upload screenshots for that metadata
- relations: mmrl metadata added
- documentation: magisk-nowebui-effff

### 1.7.7
- webui: MMRL support
- documentation/sources: add more lists
- documentation: APatch bind_mount + zygisk-assistant
- webui: enhance developer option behavior
- scripts/action: optimize hosts accounting
- webui: optimize prompt timing
- webui: prevent doubled up entries
- webui: fix tablet view

### 1.7.6
- fix empty whitelist bug

### 1.7.5
- documentation updates
- drop kstat spoofing on mode 1
- fixups for mode 2
- introduce mode 7 and 8 (generic overlay + ksu-assited overlay)

### 1.7.4
- Emergency release for APatch bind_mount_enable
- scripts/customize: drop old version migration
- scripts/action: add enable_cron functionality

### 1.7.3
- module: fixup module.prop
- module: optional cronjobs
- documentation: sources.md
- documentation: hiding.md
- webui: pressing reboot lets you reboot
- scripts/post-fs-data: re-enable mode2 conditionally
- scripts/service: fixup status printout condition
- tree: delete module.zip

### 1.7.2
- tree: introduce workflows 
- scripts/action: add dos2unix on parsing routine
- webui: display current mode
- webui: material floating button
- some documentation fixes

### 1.7.1
- developer mode implementation
- mode override on webui  
- mode5 fixup

### 1.7.0
- implement operating modes
- unify codebases (scriptbases? on such case)

### 1.6.3s / 1.6.3c
- small fixups 

### 1.6.0s / 1.6.0c
- WebUI on supported managers - c/o KOWX712

### 1.5.6s / 1.5.6c
- /data/adb/HostSentinel migration

### 1.5.5s / 1.5.5c
- hosuekeeping stuff / script optimizations / fixups

### 1.5.4s / 1.5.4c
- fixup rare update failures 

### 1.5.3s / 1.5.3c
- fixup! whitelist processing 

### 1.5.2s
- implement [hosts_file_redirect](https://github.com/AndroidPatch/kpm/tree/main/src/hosts_file_redirect) helper mode

### 1.5.0s / 1.5.0c
- misc cleanups, adjust rules a bit

### 1.4.9s
- implement [ZN-hostsredirect](https://github.com/aviraxp/ZN-hostsredirect) helper mode (requires zygisk next)

### 1.4.9c
- Adaway coexistence handling

### 1.4.8s / 1.4.8c
- account custom rules, misc housekeeping stuff

### 1.4.7s / 1.4.7c
- fixup! apatch's environment detection

### 1.4.6
- leverage skip_mount, migrate to compat, migrate to standalone
- codebase split here

### 1.4.5
- detect user changes / state management, fix localhost bug

### 1.4.4
- fully implemented standalone hosts-based-adblocking implementation

### 1.4.2 ~ 1.4.3
- extensive action.sh demo
- sources, blacklist and whitelist support
- optimize and check for other downloaders

### 1.4.1
- simple action.sh demo

### 1.4.0
- [susfs](https://gitlab.com/simonpunk/susfs4ksu) modernize susfs support (tested at 1.3.8)

### 1.3.9
- [susfs >= 1.1.0](https://gitlab.com/simonpunk/susfs4ksu) try_umount support added

### 1.3.8
- disable and copy old hosts file from other modules too

### 1.3.7
- restore old behavior, cancel 1.3.5 and 1.3.6 changes

### 1.3.6
- 644 -> 600 on hosts file permission (better hide)

### 1.3.5
- spoof last modified time

### 1.3.4
- hardcode moddir

### 1.3.3
- fix magisk support

### 1.2.5
- fix issue where hosts file doesnt exist on reboot after fresh install

### 1.2.1
- you dont even need to reboot now (customize.sh)
- copies old hosts file on update

### 1.2.0
- squash everything?
- initial
