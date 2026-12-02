#!/bin/sh
PATH=/data/adb/ap/bin:/data/adb/ksu/bin:/data/adb/magisk:$PATH
MODDIR="/data/adb/modules/HostSentinel"
PERSISTENT_DIR="/data/adb/HostSentinel"
. $MODDIR/utils.sh

sh "$MODDIR/post-fs-data.sh" > /dev/null 2>&1

echo "HostSentinel: late-load.sh done" >> /dev/kmsg

# EOF
