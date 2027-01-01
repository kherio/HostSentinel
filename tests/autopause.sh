#!/bin/sh
# tests the decisions of the automatic pause (autopause_tick) with a fake phone
# usage: sh tests/autopause.sh
cd "$(dirname "$0")/.." || exit 1
eval "$(sed -n '/^autopause_tick() {/,/^}/p' module/HostSentinel.sh)"

PERSISTENT_DIR=$(mktemp -d); MODDIR=fake; AUTOPAUSE_EVERY=2; AUTOPAUSE_GRACE=8
trap 'rm -rf "$PERSISTENT_DIR"' EXIT
echo com.taxi.app > "$PERSISTENT_DIR/autopause_apps"
busybox() { return 1; }
screen_on() { [ "$SCREEN" = on ]; }
foreground_pkg() { echo "$APP"; }
sh() { # stands for HostSentinel.sh --autopause-on / --autopause-off
	case "$2" in
		--autopause-on) : > "$PERSISTENT_DIR/autopause_active"; : > "$PERSISTENT_DIR/HostSentinel_backup" ;;
		--autopause-off) rm -f "$PERSISTENT_DIR/autopause_active" "$PERSISTENT_DIR/HostSentinel_backup" ;;
	esac
}

fail=0
ticks() { i=0; while [ $i -lt "$1" ]; do autopause_tick; i=$((i + 1)); done; }
check() { # name, expected paused (yes/no)
	got=no; [ -f "$PERSISTENT_DIR/HostSentinel_backup" ] && got=yes
	if [ "$got" = "$2" ]; then echo "ok   $1"; else echo "FAIL $1"; fail=1; fi
}

_away=0; SCREEN=on
APP=other.app;    ticks 1; check "other app keeps blocking" no
APP=com.taxi.app; ticks 1; check "chosen app pauses" yes
APP=dialog.app;   ticks 3; check "short dialog keeps the pause" yes
APP=com.taxi.app; ticks 1; APP=other.app; ticks 4; check "leaving resumes after the grace time" no
APP=com.taxi.app; ticks 1; SCREEN=off; ticks 4; check "screen off resumes" no
SCREEN=on; : > "$PERSISTENT_DIR/HostSentinel_backup"; APP=other.app; ticks 6; check "a pause of the user is respected" yes
exit $fail
