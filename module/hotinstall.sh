#!/bin/sh
PATH=/data/adb/ap/bin:/data/adb/ksu/bin:/data/adb/magisk:$PATH
MODDIR="/data/adb/modules/HostSentinel"
PERSISTENT_DIR="/data/adb/HostSentinel"
. $MODDIR/utils.sh

sh "$MODDIR/post-fs-data.sh" > /dev/null 2>&1

if [ -f "$MODDIR/mode.sh" ]; then
	. "$MODDIR/mode.sh"
fi

# we cannot support these modes on hot install: they need a reboot
need=ok
case $operating_mode in
	0) echo "operating_mode=2" > "$MODDIR/mode.sh"; need=reboot ;;
	7) echo "operating_mode=2" > "$MODDIR/mode.sh"; need=reboot ;;
	8) echo "operating_mode=2" > "$MODDIR/mode.sh"; need=reboot ;;
esac

sh "$MODDIR/service.sh" > /dev/null 2>&1

# tells the updater whether a reboot is really needed
echo "$need" > "$PERSISTENT_DIR/hot_install"
echo "HostSentinel: hot-install.sh done" >> /dev/kmsg

# EOF
