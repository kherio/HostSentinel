# Utilizzo

## Utilizzo tramite Terminale

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/terminal_usage.png" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/terminal_usage.png';" 
width="100%" alt="Terminal Usage Screenshot">

È possibile accedere alle varie opzioni come mostrato nell'immagine per HostSentinel Magisk/KernelSU/APatch

- tramite Termux (o altre varie app terminali comuni)
    ```shell
    > su
    > HostSentinel
    ```

- tramite SDK Platform Tools (shell root)
    ```shell
    > adb shell
    > su
    > HostSentinel
    ```

### Esempio

```
    HostSentinel --action          Questo simulerà l'azione di HostSentinel per catturare gli IP o reimpostare il file host, a seconda dello stato in cui si trova HostSentinel
    HostSentinel --tcpdump         Analizzerà gli indirizzi IP attivi correnti sulla tua modalità di rete (Wi-Fi o dati, assicurati che non siano in uso servizi DNS come Cloudflare, ecc.)
    HostSentinel --query <URL>     Controllare il file host per il pattern
    HostSentinel --force-update    forzare un aggiornamento
    HostSentinel --force-reset     Forzerà il ripristino di HostSentinel, il che significa che reimposta il file hosts su zero ip
    HostSentinel --custom-cron     Definisce l'ora del giorno per eseguire un cronjob per i HostSentinel
    HostSentinel --enable-cron     Abilita l'attività cronjob per HostSentinel per aggiornare gli IP degli elenchi attualmente in uso alle 10:00 (ora predefinita)
    HostSentinel --disable-cron    Disabilita ed elimina l'attività cronjob impostata in precedenza per HostSentinel
    HostSentinel --help            Questo mostrerà tutto come mostrato sopra nell'immagine e nel testo
```

## Azione

premere azione per attivare/disattivare l'aggiornamento e il ripristino

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_action.gif" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_action.gif';" 
width="100%" alt="Manager Action">

## WebUI

aggiungi le tue regole, fonti, whitelist o blacklist personalizzate

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_webui.gif" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_webui.gif';" 
width="100%" alt="Manager WebUI">
