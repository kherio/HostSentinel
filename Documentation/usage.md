# Usage

## Usage via Terminal

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/terminal_usage.png" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/terminal_usage.png';" 
width="100%" alt="Terminal Usage Screenshot">

You can access the various options as shown in the image for HostSentinel Magisk/KernelSU/APatch

- via Termux (or other various common terminal apps)
    ```shell
    > su
    > HostSentinel
    ```

- via SDK Platform Tools (root shell)
    ```shell
    > adb shell
    > su
    > HostSentinel
    ```

### Example

```
    HostSentinel --action          This will simulate HostSentinel action to grab ips or reset the hosts file, depending on which state HostSentinel is in
    HostSentinel --tcpdump         Will sniff current active ip addresses on your network mode (wifi or data, make sure no DNS services are being used like cloudflare, etc.)
    HostSentinel --query <URL>     Check hosts file for pattern
    HostSentinel --force-update    force an update
    HostSentinel --force-reset     Will force reset HostSentinel, which means resets the hosts file to zero ips
    HostSentinel --custom-cron     Defines time of day to run a cronjob for HostSentinel
    HostSentinel --enable-cron     Enables cronjob task for HostSentinel to update the ips of the lists you are currently using at 10am (default time)
    HostSentinel --disable-cron    Disables & deletes previously set cronjob task for HostSentinel
    HostSentinel --help            This will show everything as shown above in image and text
```

## Action

press action to toggle update and reset
 
<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_action.gif" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_action.gif';" 
width="100%" alt="Manager Action">

## WebUI

add your custom rules, sources, whitelist or blacklist
 
<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_webui.gif" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_webui.gif';" 
width="100%" alt="Manager WebUI">
