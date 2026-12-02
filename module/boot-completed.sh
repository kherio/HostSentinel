#!/bin/sh
PATH=/data/adb/ap/bin:/data/adb/ksu/bin:/data/adb/magisk:$PATH
MODDIR="/data/adb/modules/HostSentinel"
PERSISTENT_DIR="/data/adb/HostSentinel"
. $MODDIR/utils.sh
. $MODDIR/mode.sh

# remove previous linked hosts file and link again
# hosts location might be different after reboot when user flash znhr/hfr
sh $MODDIR/HostSentinel.sh --setup-link

# EOF
