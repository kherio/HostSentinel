#!/bin/sh
PATH=/data/adb/ap/bin:/data/adb/ksu/bin:/data/adb/magisk:$PATH
# stop our crond, if we started one
for i in $(busybox pidof busybox 2>/dev/null); do
	grep -q "HostSentinel/crontabs" "/proc/$i/cmdline" > /dev/null 2>&1 && busybox kill "$i"
done
# delete settings
rm -rf /data/adb/HostSentinel
# delete symlink, ap/ksu
rm /data/adb/ap/bin/HostSentinel 
rm /data/adb/ksu/bin/HostSentinel
# cleanup for helper modes
# hfr
[ -f /data/adb/hosts ] && printf "127.0.0.1 localhost\n::1 localhost\n" > /data/adb/hosts
# znhr
[ -f /data/adb/hostsredirect/hosts ] && printf "127.0.0.1 localhost\n::1 localhost\n" > /data/adb/hostsredirect/hosts

# EOF
