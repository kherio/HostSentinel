[English](README.md) | [Deutsch](README_de.md) | [Español](README_es-ES.md) | [Français](README_fr.md) | [Bahasa Indonesia](README_id.md) | [Italiano](README_it.md) | [Русский](README_ru.md) | [Türkçe](README_tr.md) | [简体中文](README_zh-CN.md) 

# HostSentinel

Systemless hosts for APatch, KernelSU and Magisk

Fully standalone, self-updating. A hardened fork of [bindhosts](https://github.com/bindhosts/bindhosts) by xx and KOWX712.

<p align="center">
  <img src="Documentation/screenshots/webui_home.png" width="23%" alt="Home">
  <img src="Documentation/screenshots/webui_hosts.png" width="23%" alt="Hosts lists">
  <img src="Documentation/screenshots/webui_inspect_apps.png" width="23%" alt="Inspect apps">
  <img src="Documentation/screenshots/webui_inspect_domains.png" width="23%" alt="Domains requested by an app">
</p>

## What is different from upstream

Security and reliability
- Downloaded hosts lists are validated: HTTP errors and non-hosts content never reach the hosts file
- The hosts file is written in one go; `--force-update` and cron never overlap
- The WebUI no longer builds shell commands from raw input; names and docs are sanitized, no third party mirrors, checksum verified companion app

Updates
- Built-in update detector and updater (WebUI banner, `--check-update`, `--update`), sha256 verified, only from this repo's releases
- Canary builds from the repo's rolling `canary` pre-release
- Faster hosts updates: sources are downloaded in parallel, with conditional requests (If-Modified-Since, ETag, gzip) and a local cache; an unreachable source falls back to its cached copy and nothing is rebuilt when no list changed

WebUI
- Home: state-colored status card (pure black theme for OLED in More) with counters, last update, Update now / Pause / Resume, auto-update switch with the next scheduled run
- Home search: Allow a blocked domain with one tap, or Block a domain that is not in the list
- Inspect apps (More): records for 30-120 s the DNS queries of every app and shows, per app, which domains it asks for and whether each is blocked or allowed; tap the badge to flip it. Needs arm64, iptables with NFLOG and Private DNS off
- Hosts: search, per-list Add buttons (blocklists, allowlists, custom rules), link checker for dead sources, foldable lists, a switch per source and custom rule, domain count per source (failed sources are flagged) and a row menu (edit, enable/disable, copy, delete)

Command line
- Source catalog (Hosts > Add > Browse catalog), update schedule with weekdays and a Wi-Fi only option, temporary allow (1 hour, re-blocked automatically) and unique domains per source
- "Where is it from?" for blocked domains and alerts for failed sources or stalled scheduled updates
- `--blacklist <domain>` blocks a domain right away, `--pause` / `--resume` toggle protection

Installing over a previous version migrates your lists and settings automatically.

> **Some ads may still get through.** A hosts file can only block domains, so ads served from the same domain as the content (or inside the app itself) are out of its reach. For those, pair HostSentinel with [AdReaper](https://github.com/kherio/AdReaper), an Xposed module that blocks ads inside the apps.

## Features

- WebUI and action button control
- Adaway coexistence 
- Systemless hosts via manager mount, bind mount, and OverlayFS
- Redirect methods: ZN-hostsredirect, hosts_file_redirect, open_redirect

## Supported Root Managers

- [APatch](https://github.com/bmax121/APatch)
- [KernelSU](https://github.com/tiann/KernelSU)
- [Magisk](https://github.com/topjohnwu/Magisk)  <sup>([no WebUI](https://github.com/topjohnwu/Magisk/issues/8609#event-15568590949)👀)</sup>

### Also Supported on

- [KsuWebUI](https://github.com/5ec1cff/KsuWebUIStandalone)   <sup>🌐</sup>
- [WebUI-X](https://github.com/MMRLApp/WebUI-X-Portable)   <sup>🌐</sup>
- [MMRL](https://github.com/MMRLApp/MMRL)

## Resources

- [FAQ](Documentation/faq.md)
- [Usage](Documentation/usage.md)
- [Hiding](Documentation/hiding.md)
- [Operating Modes](Documentation/modes.md)

## Links

- Download [here](https://github.com/kherio/HostSentinel/releases) (`HostSentinel.zip`)
- Looking for more sources? [here](Documentation/sources.md)
- Localization [guide](Documentation/localize.md)

## Help and Support

Report [here](https://github.com/kherio/HostSentinel/issues) if you encounter any issues.

[Pull requests](https://github.com/kherio/HostSentinel/pulls) are always welcome.
