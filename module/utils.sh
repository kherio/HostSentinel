#!/bin/sh
# since we only need it for hosts
hosts_set_perm() {
	if [ -z "$1" ]; then
		return
	fi
	busybox chmod "644" "$1"
	busybox chown "root:root" "$1"
	busybox chcon --reference="/system" "$1"
}

disable_hosts_modules() {
	for module in /data/adb/modules/*; do
	id=$(basename "$module")
		if [ "$id" != "HostSentinel" ] && [ -f "$module/system/etc/hosts" ] && [ ! -f "$module/disable" ]; then
			# verbose on stdout
			[ "$disable_hosts_modules_verbose" = 1 ]  && { 
				echo "[!] Conflicting module found!"
				echo "[-] Disabling $id"
			}
			# verbose on dmesg
			[ "$disable_hosts_modules_verbose" = 2 ]  && { 
				echo "HostSentinel/utils: disable_hosts_modules: conflicting module named $id found! disabling." >> /dev/kmsg
			}
			touch "$module/disable"
		fi
	done
}

# start our crond unless it is already running
# needs PERSISTENT_DIR
ensure_crond() {
	[ -d "$PERSISTENT_DIR/crontabs" ] || mkdir -p "$PERSISTENT_DIR/crontabs"
	for i in $(busybox pidof busybox); do
		grep -q "HostSentinel/crontabs" "/proc/$i/cmdline" > /dev/null 2>&1 && return 0
	done
	busybox crond -bc "$PERSISTENT_DIR/crontabs" -L /dev/null
}

# EOF
