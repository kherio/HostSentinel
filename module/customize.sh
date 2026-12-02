#!/bin/sh
PATH=/data/adb/ap/bin:/data/adb/ksu/bin:/data/adb/magisk:$PATH
SUSFS_BIN=/data/adb/ksu/bin/ksu_susfs
. $MODPATH/utils.sh
PERSISTENT_DIR=/data/adb/HostSentinel

export MODULE_HOT_INSTALL_REQUEST="true"
export MODULE_HOT_RUN_SCRIPT="hotinstall.sh"

# grab own info (version)
versionCode=$(grep versionCode "$MODPATH/module.prop" | sed 's/versionCode=//g' )

echo "[+] HostSentinel v$versionCode "
echo "[%] customize.sh "

# persistence
[ ! -d $PERSISTENT_DIR ] && mkdir -p $PERSISTENT_DIR
# make our hosts file dir
mkdir -p "$MODPATH/system/etc"

# set permissions to HostSentinel.sh
busybox chmod +x "$MODPATH/HostSentinel.sh"
# symlink HostSentinel to manager path
# for ez termux usage
manager_paths="/data/adb/ap/bin /data/adb/ksu/bin"
for i in $manager_paths; do
	if [ -d "$i" ]; then
		echo "[+] creating symlink in $i"
		ln -sf /data/adb/modules/kherio/HostSentinel.sh "$i/HostSentinel"
	fi
done

# check for other systemless hosts modules and disable them
disable_hosts_modules_verbose=1
disable_hosts_modules

# warn about highly breaking modules
# just warn and tell user to uninstall it
# we would still proceed to install
# lets make the user wait for say 5 seconds
bad_module="HideMyRoot"
for i in $bad_module; do
	if [ -d "/data/adb/modules/$i" ] ; then
		echo "[!] 🚨 possible confliciting module found!"
		echo "[!] ⚠️ $i "
		echo "[!] 📢 uninstall for a flawless operation"
		echo "[!] ‼️ you have been warned"
		sleep 5
	fi
done

# migrate from the previous module id (settings, lists, cache, schedule)
OLD_MOD="/data/adb/modules/bindhosts"
OLD_DIR="/data/adb/bindhosts"
if [ -d "$OLD_DIR" ] && [ ! -f "$PERSISTENT_DIR/.migrated" ]; then
	echo "[+] migrating your lists and settings"
	cp -a "$OLD_DIR/." "$PERSISTENT_DIR/" 2>/dev/null
	rm -f "$PERSISTENT_DIR"/bindhosts_*
	# the schedule must call the new script
	[ -f "$PERSISTENT_DIR/crontabs/root" ] && sed -i 's#/data/adb/modules/bindhosts/bindhosts.sh#/data/adb/modules/HostSentinel/HostSentinel.sh#g' "$PERSISTENT_DIR/crontabs/root"
	touch "$PERSISTENT_DIR/.migrated"
fi
# keep the current hosts file and retire the previous module
if [ -d "$OLD_MOD" ]; then
	if [ -f "$OLD_MOD/system/etc/hosts" ]; then
		echo "[+] migrating hosts file "
		cat "$OLD_MOD/system/etc/hosts" > "$MODPATH/system/etc/hosts"
	fi
	touch "$OLD_MOD/disable" "$OLD_MOD/remove"
fi

# normal flow for persistence
# move over our files, remove after
files="blacklist.txt custom.txt sources.txt whitelist.txt sources_whitelist.txt"
for i in $files ; do
	if [ ! -f "/data/adb/HostSentinel/$i" ] ; then
		cat "$MODPATH/$i" > "$PERSISTENT_DIR/$i"
	fi
	rm "$MODPATH/$i"
done

# webui custom css config
if [ ! -d "$PERSISTENT_DIR/.webui_config" ] || [ ! -f "$PERSISTENT_DIR/.webui_config/custom.css" ]; then
	mkdir -p "$PERSISTENT_DIR/.webui_config"
	mv "$MODPATH/custom.css" "$PERSISTENT_DIR/.webui_config/custom.css"
else
	rm "$MODPATH/custom.css"
fi

# if hosts file empty or just comments
# just copy real hosts file over
grep -qv "#" "$MODPATH/system/etc/hosts" > /dev/null 2>&1 || {
	echo "[+] creating hosts file"
	cat /system/etc/hosts > "$MODPATH/system/etc/hosts"
	printf "127.0.0.1 localhost\n::1 localhost\n" >> "$MODPATH/system/etc/hosts"
}

# set permissions always
hosts_set_perm "$MODPATH/system/etc/hosts"

# EOF
