# Использование

## Использование через терминал

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/terminal_usage.png" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/terminal_usage.png';" 
width="100%" alt="Terminal Usage Screenshot">

Вы можете использовать различные опции как показано на картинке для HostSentinel Magisk/KernelSU/APatch

- Через Termux (или другие стандартные приложения-терминалы)
    ```shell
    > su
    > HostSentinel
    ```

- Через SDK Platform Tools (root shell)
    ```shell
    > adb shell
    > su
    > HostSentinel
    ```

### Пример

```
    HostSentinel --action          Симулирует действие HostSentinel: подтянет IP адреса или сбросит hosts-файл (зависит от текущего состояния)
    HostSentinel --tcpdump         Прослушивает активные IP-адреса в текущей сети (Wi-Fi или мобильная сеть, убедитесь что не используются DNS сервисы по типу Cloudflare)
    HostSentinel --query <URL>     Проверить hosts файл на наличие указанного паттерна
    HostSentinel --force-update    Принудительно обновить списки
    HostSentinel --force-reset     Принудительно сбросит HostSentinel, hosts файл будет очищен
    HostSentinel --custom-cron     Задать своё время запуска cron-задания HostSentinel
    HostSentinel --enable-cron     Включить cron-задание: ежедневное обновление списков HostSentinel в 10:00 (по умолчанию)
    HostSentinel --disable-cron    Выключает и удаляет ранее созданное cron-задание HostSentinel
    HostSentinel --help            Покажет всё, как показано выше на картинке и в тексте
```

## Использование

Нажмите "Action" чтобы применить обновление и перезагрузить

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_action.gif" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_action.gif';" 
width="100%" alt="Manager Action">

## WebUI

Добавить свои правила, источники, черные или белые списки

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_webui.gif" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_webui.gif';" 
width="100%" alt="Manager WebUI">
