# Użytkowanie

## Użytkowanie przez terminal

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/terminal_usage.png" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/terminal_usage.png';" 
width="100%" alt="Zrzut ekranu przedstawiający użycie terminala">

Dostęp do różnych opcji HostSentinel dla Magisk/KernelSU/APatch można uzyskać w sposób pokazany na ilustracji

- przez Termux (lub inną popularną aplikację terminalową)
    ```shell
    > su
    > HostSentinel
    ```

- przez SDK Platform Tools (powłoka roota)
    ```shell
    > adb shell
    > su
    > HostSentinel
    ```

### Przykład

```
    HostSentinel --action          Symuluje użycie akcji HostSentinel w celu pobrania adresów IP lub wyzerowania pliku hosts, zależnie od bieżącego stanu HostSentinel
    HostSentinel --tcpdump         Przechwytuje aktualnie aktywne adresy IP w używanym trybie sieciowym (Wi-Fi lub transmisja danych; upewnij się, że nie są używane usługi DNS, takie jak Cloudflare itp.)
    HostSentinel --query <URL>     Sprawdza plik hosts pod kątem wzorca
    HostSentinel --force-update    Wymusza aktualizację
    HostSentinel --force-reset     Wymusza zresetowanie HostSentinel, czyli zastąpienie adresów IP w pliku hosts adresami zerowymi
    HostSentinel --custom-cron     Określa porę uruchamiania zadania cron dla HostSentinel
    HostSentinel --enable-cron     Włącza zadanie cron aktualizujące adresy IP z obecnie używanych list o godz. 10:00 (domyślna pora)
    HostSentinel --disable-cron    Wyłącza i usuwa wcześniej skonfigurowane zadanie cron dla HostSentinel
    HostSentinel --help            Wyświetla wszystkie informacje pokazane powyżej na ilustracji i w tekście
```

## Akcja

naciśnij przycisk akcji, aby przełączać między aktualizacją a resetowaniem

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_action.gif" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_action.gif';" 
width="100%" alt="Akcja w menedżerze">

## WebUI

dodaj własne reguły, źródła, białą lub czarną listę

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_webui.gif" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_webui.gif';" 
width="100%" alt="WebUI menedżera">
