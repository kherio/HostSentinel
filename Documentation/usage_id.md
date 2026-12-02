# Penggunaan

## Penggunaan melalui Terminal

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/terminal_usage.png" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/terminal_usage.png';" 
width="100%" alt="Terminal Usage Screenshot">

Anda dapat mengakses berbagai opsi seperti yang ditunjukkan pada gambar untuk HostSentinel Magisk/KernelSU/APatch

- melalui Termux (atau berbagai aplikasi terminal umum lainnya)
    ```shell
    > su
    > HostSentinel
    ```

- melalui SDK Platform Tools (root shell)
    ```shell
    > adb shell
    > su
    > HostSentinel
    ```

### Contoh

```
    HostSentinel --action          Ini akan mensimulasikan aksi HostSentinel untuk mengambil ip atau mengatur ulang berkas hosts, tergantung pada status HostSentinel saat ini
    HostSentinel --tcpdump         Akan melacak alamat ip aktif saat ini pada mode jaringan Anda (wifi atau data, memastikan tidak ada layanan DNS yang digunakan seperti cloudflare, dll.)
    HostSentinel --query <URL>     Periksa berkas hosts untuk pola tertentu
    HostSentinel --force-update    Memaksa pembaruan
    HostSentinel --force-reset     Akan memaksa atur ulang HostSentinel, yang berarti mengatur ulang berkas hosts tanpa ip sama sekali
    HostSentinel --custom-cron     Menentukan waktu tertentu dalam sehari untuk menjalankan tugas cronjob HostSentinel
    HostSentinel --enable-cron     Mengaktifkan tugas cronjob HostSentinel untuk memperbarui ip dari daftar yang sedang Anda gunakan pada pukul 10 pagi (waktu default)
    HostSentinel --disable-cron    Menonaktifkan & menghapus tugas cronjob yang ditetapkan sebelumnya untuk HostSentinel
    HostSentinel --help            Ini akan menampilkan semua informasi seperti yang ditunjukkan di atas dalam gambar dan teks
```

## Aksi

ketuk aksi untuk mengaktifkan pembaruan dan mengatur ulang

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_action.gif" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_action.gif';" 
width="100%" alt="Manager Action">

## WebUI

tambahkan aturan khusus, sumber, daftar putih, atau daftar hitam Anda

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_webui.gif" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_webui.gif';" 
width="100%" alt="Manager WebUI">
