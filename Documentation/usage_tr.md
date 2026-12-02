# Kullanım Kılavuzu

## Terminal Üzerinden Kullanım

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/terminal_usage.png" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/terminal_usage.png';" 
width="100%" alt="Terminal Usage Screenshot">

Magisk/KernelSU/APatch için HostSentinel’un çeşitli seçeneklerine aşağıdaki yöntemlerle erişebilirsiniz:

- Termux (veya diğer yaygın terminal uygulamaları) üzerinden:
    ```shell
    > su
    > HostSentinel
    ```

- SDK Platform Tools (root shell) üzerinden:
    ```shell
    > adb shell
    > su
    > HostSentinel
    ```

### Örnek

```
    HostSentinel --action          Bu, HostSentinel’un durumuna bağlı olarak IP’leri alma veya hosts dosyasını sıfırlama işlemini simüle eder
    HostSentinel --tcpdump         Ağ modunuzdaki mevcut aktif IP adreslerini koklayacaktır (wifi veya veri, cloudflare vb. gibi hiçbir DNS hizmetinin kullanılmadığından emin olun)
    HostSentinel --query <URL>     Hosts dosyasında desen araması yapar
    HostSentinel --force-reset     HostSentinel’u zorla sıfırlar, yani hosts dosyasını sıfır IP’ye geri döndürür
    HostSentinel --force-update    Güncellemeye zorlar
    HostSentinel --custom-cron     HostSentinel için bir cronjob’un çalışacağı günün saatini tanımlar
    HostSentinel --enable-cron     HostSentinel için cronjob görevini etkinleştirir ve şu anda kullandığınız listelerin IP’lerini güncellemek için varsayılan olarak sabah 10’da çalışır
    HostSentinel --disable-cron    Daha önce ayarlanmış cronjob görevini devre dışı bırakır ve siler
    HostSentinel --help            Yukarıdaki resimde ve metinde gösterilen her şeyi görüntüler
```

## Eylem (Action)

Güncelleme ve sıfırlama arasında geçiş yapmak için eyleme (action) basın

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_action.gif" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_action.gif';" 
width="100%" alt="Manager Action">

## WebUI

Özel kurallarınızı, kaynaklarınızı, beyaz listenizi veya kara listenizi ekleyin

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_webui.gif" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_webui.gif';" 
width="100%" alt="Manager WebUI">
