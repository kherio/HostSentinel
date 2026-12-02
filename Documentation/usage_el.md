# Χρήση

## Χρήση μέσω Τερματικού

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/terminal_usage.png" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/terminal_usage.png';" 
width="100%" alt="Terminal Usage Screenshot">

Μπορείτε να αποκτήσετε πρόσβαση στις διάφορες επιλογές όπως φαίνεται στην εικόνα για το HostSentinel Magisk/KernelSU/APatch

- μέσω Termux (ή άλλων διαφόρων κοινών εφαρμογών τερματικού)
    ```shell
    > su
    > HostSentinel
    ```

- μέσω SDK Platform Tools (κέλυφος root)
    ```shell
    > adb shell
    > su
    > HostSentinel
    ```

### Παράδειγμα

```
    HostSentinel --action          Αυτό θα προσομοιώσει την ενέργεια του HostSentinel για να πάρει τα ips ή να επαναφέρει το αρχείο hosts, ανάλογα με την κατάσταση στην οποία βρίσκεται το HostSentinel
    HostSentinel --tcpdump         Θα ανιχνεύσει τις τρέχουσες ενεργές διευθύνσεις IP στη λειτουργία δικτύου σας (wifi ή δεδομένα, βεβαιωθείτε ότι δεν χρησιμοποιούνται υπηρεσίες DNS όπως cloudflare, κ.λπ.)
    HostSentinel --query <URL>     Ελέγχος αρχείου hosts για μοτίβο
    HostSentinel --force-update    επιβολή ενημέρωσης
    HostSentinel --force-reset     Θα επιβάλει επαναφορά του HostSentinel, που σημαίνει ότι επαναφέρει το αρχείο hosts σε μηδενικές ips
    HostSentinel --custom-cron     Ορίζει την ώρα της ημέρας για την εκτέλεση ενός cronjob για το HostSentinel
    HostSentinel --enable-cron     Ενεργοποιεί την εργασία cronjob για το HostSentinel για να ενημερώσει τις διευθύνσεις ips των λιστών που χρησιμοποιείτε αυτήν τη στιγμή στις 10 π.μ. (προεπιλεγμένη ώρα)
    HostSentinel --disable-cron    Απενεργοποιεί & διαγράφει την προηγούμενη ορισμένη εργασία cronjob για το HostSentinel
    HostSentinel --help            Αυτό θα εμφανίσει όλα όσα φαίνονται παραπάνω στην εικόνα και το κείμενο
```

## Ενέργεια

πατήστε ενέργεια για εναλλαγή ενημέρωσης και επαναφοράς

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_action.gif" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_action.gif';" 
width="100%" alt="Manager Action">

## WebUI

προσθέστε τους προσαρμοσμένους κανόνες, τις πηγές, τη λίστα επιτρεπόμενων ή τη λίστα αποκλεισμένων

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_webui.gif" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_webui.gif';" 
width="100%" alt="Manager WebUI">
