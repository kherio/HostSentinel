# 使用手册

## 通过终端使用

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/terminal_usage.png" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/terminal_usage.png';" 
width="100%" alt="Terminal Usage Screenshot">

为了在使用 Magisk/KernelSU/APatch 时均能访问如图所示的多个选项，您可以

- 通过 Termux (或者其他类似的终端 app)
    ```shell
    > su
    > HostSentinel
    ```

- 通过 SDK Platform Tools (root shell)
    ```shell
    > adb shell
    > su
    > HostSentinel
    ```

### 例如

```
    HostSentinel --action          模拟 HostSentinel 的 action 操作应用规则或重置 hosts 文件，这取决于 HostSentinel 当前正处于何种运行模式
    HostSentinel --tcpdump         通过您当前的网络模式 (WiFi 或数据，确保没有使用像 CloudFlare 之类的 DNS 服务) 嗅探当前活动的IP地址
    HostSentinel --query <URL>     从 hosts 文件查询网址
    HostSentinel --force-update    强制更新 hosts
    HostSentinel --force-reset     强制重置 HostSentinel，这意味着重置 hosts 文件为初始状态
    HostSentinel --custom-cron     为 HostSentinel 设定一天中运行定时任务的时刻
    HostSentinel --enable-cron     为 HostSentinel 启用定时任务以更新您当前使用的列表中的 (默认情况下是早上十点)
    HostSentinel --disable-cron    为 HostSentinel 禁用和删除之前设置的定时任务
    HostSentinel --help            显示帮助信息 (上述图像和文本展示的内容)
```

## Action

点击 action 以在更新和重置的状态间切换

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_action.gif" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_action.gif';" 
width="100%" alt="Manager Action">

## WebUI

添加您的自定义规则、规则（源）、白名单或黑名单。

<img src="https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_webui.gif" 
onerror="this.onerror=null;this.src='https://gh.sevencdn.com/https://raw.githubusercontent.com/kherio/HostSentinel/master/Documentation/screenshots/manager_webui.gif';" 
width="100%" alt="Manager WebUI">
