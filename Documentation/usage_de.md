# Nutzung

## Nutzung über Terminal

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/terminal_usage.png" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/terminal_usage.png';" 
width="100%" alt="Terminal Usage Screenshot">

Sie können auf die verschiedenen Optionen zugreifen, wie in der Abbildung für HostSentinel Magisk/KernelSU/APatch gezeigt

- über Termux (oder andere gängige Terminal-Apps)
    ```shell
    > su
    > HostSentinel
    ```

- über SDK-Plattform-Tools (Root-Shell)
    ```shell
    > adb shell
    > su
    > HostSentinel
    ```

### Beispiele

```
    HostSentinel --action          Dies simuliert die Aktion von HostSentinel, IPs abzurufen oder die Hosts-Datei zurückzusetzen, je nachdem, in welchem Zustand sich HostSentinel befindet.
    HostSentinel --tcpdump         Spürt die aktuell aktiven IP-Adressen in Ihrem Netzwerkmodus auf (WLAN oder Daten, stellen Sie sicher, dass keine DNS-Dienste wie Cloudflare usw. verwendet werden).
    HostSentinel --query <URL>     Hosts-Datei auf Muster überprüfen
    HostSentinel --force-update    ein Update erzwingen
    HostSentinel --force-reset     Erzwingt einen Reset von HostSentinel, d. h. die Hosts-Datei wird auf null IPs zurückgesetzt.
    HostSentinel --custom-cron     Legt die Tageszeit fest, zu der ein Cronjob für HostSentinel ausgeführt werden soll.
    HostSentinel --enable-cron     Aktiviert die Cronjob-Aufgabe für HostSentinel, um die IP-Adressen der derzeit verwendeten Listen um 10 Uhr morgens (Standardzeit) zu aktualisieren.
    HostSentinel --disable-cron    Deaktiviert und löscht zuvor festgelegte Cronjob-Aufgaben für HostSentinel.
    HostSentinel --help            Dadurch wird alles wie oben in Bild und Text dargestellt angezeigt.
```

## Aktion

drücken Sie die Aktion zum Umschalten von Update und Zurücksetzen

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_action.gif" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_action.gif';" 
width="100%" alt="Manager Action">

## WebUI

füge benutzerdefinierte Regeln, Quellen, Whitelist oder Blacklist hinzu

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_webui.gif" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_webui.gif';" 
width="100%" alt="Manager WebUI">
