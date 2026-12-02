[English](README.md) | [Deutsch](README_de.md) | [Español](README_es-ES.md) | [Français](README_fr.md) | [Bahasa Indonesia](README_id.md) | [Italiano](README_it.md) | [Русский](README_ru.md) | [Türkçe](README_tr.md) | [简体中文](README_zh-CN.md) 

# HostSentinel

Systemless hosts for APatch, KernelSU and Magisk

Fully standalone, self-updating. A hardened fork of [bindhosts](https://github.com/bindhosts/bindhosts) by xx and KOWX712.

## What is different from upstream

- Built-in update detector and updater (WebUI banner, `bindhosts --check-update`, `bindhosts --update`), sha256 verified
- Downloaded hosts lists are validated, HTTP errors are never written to the hosts file
- The hosts file is written in one go, `--force-update`/cron never overlap
- Sanitized WebUI docs, no third party mirrors, checksum verified companion app
- Redesigned home screen with status, counters and quick actions

The module id stays `bindhosts`, so it installs over the original and keeps your lists.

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

- Download [here](https://github.com/bindhosts/bindhosts/releases)
- Looking for more sources? [here](Documentation/sources.md)
- Localization [guide](Documentation/localize.md)

## Help and Support

Report [here](https://github.com/bindhosts/bindhosts/issues) if you encounter any issues.

[Pull requests](https://github.com/bindhosts/bindhosts/pulls) are always welcome.
