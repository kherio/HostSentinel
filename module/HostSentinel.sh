#!/bin/sh
PATH=/data/adb/ap/bin:/data/adb/ksu/bin:/data/adb/magisk:/data/data/com.termux/files/usr/bin:$PATH
MODDIR="/data/adb/modules/HostSentinel"
PERSISTENT_DIR="/data/adb/HostSentinel"
. $MODDIR/utils.sh
. $MODDIR/mode.sh

# HostSentinel.sh
# HostSentinel' processing backend

# grab own info (version)
versionCode=$(grep versionCode $MODDIR/module.prop | sed 's/versionCode=//g' )

# look for writable dir
rwdir=$MODDIR
[ -w /dev ] && rwdir=/dev

if [ -z "$WEBUI_QUIET" ]; then
	echo "[+] HostSentinel v$versionCode"
	echo "[%] HostSentinel.sh"
	echo "[%] standalone hosts-based-adblocking implementation"
	echo "[%] mode: $operating_mode | rwdir: $rwdir "
fi

[ -f $MODDIR/disable ] && {
	echo "[*] not running since module has been disabled"
	string="description=status: disabled ❌ | $(date)"
        sed -i "s/^description=.*/$string/g" $MODDIR/module.prop
	return
}

# just in case user deletes them
# persistence
[ ! -d /data/adb/HostSentinel ] && mkdir -p $PERSISTENT_DIR
files="custom.txt blacklist.txt sources.txt whitelist.txt"
for i in $files ; do
	# if file doesnt exist, write dummy
	[ ! -f "$PERSISTENT_DIR/$i" ] && echo "#" > "$PERSISTENT_DIR/$i"
done

adaway_warn() {
	pm path org.adaway > /dev/null 2>&1 && echo "[-] 🚨 Current operation mode may not work with AdAway 📛"
}

# impl def for changing variables
target_hostsfile="$MODDIR/system/etc/hosts"
helper_mode=""

# we can just remove the other unmodified modes
# and have them fall to * but im gonna leave it 
# here for clarity
case $operating_mode in
	0) if [ -f /data/adb/ksu/modules.img ] || [ -f /data/adb/ap/modules.img ]; then adaway_warn ; fi ;;
	1) true ;;
	2) true ;;
	3) target_hostsfile="/data/adb/hosts" ; helper_mode="| hosts_file_redirect 💉" ; adaway_warn ;;
	4) target_hostsfile="/data/adb/hostsredirect/hosts" ; helper_mode="| ZN-hostsredirect 💉" ; adaway_warn ;;
	5) true ;;
	6) true ;;
	7) target_hostsfile="/system/etc/hosts" ;;
	8) target_hostsfile="/system/etc/hosts" ;;
	9) true ;;
	*) true ;; # catch invalid modes
esac

# check hosts file if writable, if not, warn and exit
if [ ! -w $target_hostsfile ] ; then
	# no fucking way
	echo "[x] unwritable hosts file 😭 needs correction 💢"
	string="description=status: unwritable hosts file 😭 needs correction 💢"
        sed -i "s/^description=.*/$string/g" $MODDIR/module.prop
	return
fi

##### functions
illusion () {
	x=$(($$%4 + 4)); while [ $x -gt 1 ] ; do echo '[.]' ; sleep 0.1 ; x=$((x-1)) ; done &
}

run_crond() {
	ensure_crond && echo "[+] crond running"
}

_month_txt2dec() {
	txt2dec_month="$1"
	case "$( echo "$txt2dec_month" | tr "[:lower:]" "[:upper:]" )" in
		JAN) echo 1 ;;
		FEB) echo 2 ;;
		MAR) echo 3 ;;
		APR) echo 4 ;;
		MAY) echo 5 ;;
		JUN) echo 6 ;;
		JUL) echo 7 ;;
		AUG) echo 8 ;;
		SEP) echo 9 ;;
		OCT) echo 10 ;;
		NOV) echo 11 ;;
		DEC) echo 12 ;;
		*) echo "$txt2dec_month" ;; # Return unconverted if parameter is not JAN-DEC
	esac
}

_day_txt2dec() {
	txt2dec_day="$1"
	case "$( echo "$txt2dec_day" | tr "[:lower:]" "[:upper:]" )" in
		SUN) echo 0 ;;
		MON) echo 1 ;;
		TUE) echo 2 ;;
		WED) echo 3 ;;
		THU) echo 4 ;;
		FRI) echo 5 ;;
		SAT) echo 6 ;;
		*) echo "$txt2dec_day" ;; # Return unconverted if parameter is not SUN-SAT
	esac
}

_is_valid_cron_arg() { # return value: 0 = true, 1 = false
(
	x="$1"
	valid_cron_arg="$2"
	len=${#valid_cron_arg}
	complex_check=false
	[ "$len" -lt 1 ] && return 1 # End check if arg is empty
	if [ "$len" -eq 1 ]; then
		# End check if 1-char arg is not * or digit
		[ "$(echo "$valid_cron_arg" | tr -d "\*[:digit:]" | wc -w)" -gt 0 ] && return 1
		# Additional check if arg is a number
		if (echo "$valid_cron_arg" | grep -q "[[:digit:]]"); then
			case "$x" in
				3) [ "$valid_cron_arg" -lt 1 ] && return 1 ;;
				4) [ "$valid_cron_arg" -lt 1 ] && return 1 ;;
				5) [ "$valid_cron_arg" -lt 0 ] || [ "$valid_cron_arg" -gt 7 ] && return 1 ;;
			esac
		fi
	elif [ "$len" -eq 2 ]; then
		# End check if 2-char arg is not a number
		[ "$(echo "$valid_cron_arg" | tr -d "[:digit:]" | wc -w)" -gt 0 ] && return 1
		case "$x" in
			1) [ "$valid_cron_arg" -lt 0 ] || [ "$valid_cron_arg" -gt 59 ] && return 1 ;;
			2) [ "$valid_cron_arg" -lt 0 ] || [ "$valid_cron_arg" -gt 23 ] && return 1 ;;
			3) [ "$valid_cron_arg" -lt 1 ] || [ "$valid_cron_arg" -gt 31 ] && return 1 ;;
			4) [ "$valid_cron_arg" -lt 1 ] || [ "$valid_cron_arg" -gt 12 ] && return 1 ;;
			*) return 1 ;;
		esac
	elif [ "$len" -gt 2 ]; then
		# Because the arg might be "1-6", "0,15,25" or even "1-7,7-21/3"
		# We'll need extra check for these long arg (>= 3 char) if the arg is:
		# - of the MONTH field but is not in JAN-DEC list
		# - of the DAY_OF_WEEK field but is not in SUN-SAT list
		# - of the MIN, HOUR or DAY_OF_MONTH fields
		case "$x" in
			4) (! echo "$valid_cron_arg" | grep -Eiqw "^(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)$") && complex_check=true ;;
			5) (! echo "$valid_cron_arg" | grep -Eiqw "^(SUN|MON|TUE|WED|THU|FRI|SAT)$") && complex_check=true ;;
			*) complex_check=true ;;
		esac
	fi

	if [ "$complex_check" = true ]; then
		# End check if long arg (>= 3 char) is a number
		[ "$(echo "$valid_cron_arg" | tr -d "[:digit:]" | wc -w)" -eq 0 ] && return 1

		delimiter=""
		# To split complex arg in the order from , > / > -
		if (echo "$valid_cron_arg" | grep -q "\," > /dev/null 2>&1 ); then
			delimiter=","
		elif (echo "$valid_cron_arg" | grep -q "\/" > /dev/null 2>&1 ); then
			delimiter="/"
		elif (echo "$valid_cron_arg" | grep -q "\-" > /dev/null 2>&1 ); then
			delimiter="-"
		else
			# End check if arg does not contain , / or -
			return 1
		fi

		substring=""
		prev_substring=0
		while [ "$valid_cron_arg" != "$substring" ] ;do
			# Extract the substring from start of arg up to delimiter
			# Example: substring="JAN" from "JAN,MAR,JUN,SEP,DEC"
			substring=${valid_cron_arg%%"$delimiter"*}
			# Delete this first "substring" AND its delimiter, from arg
			# Example: arg="MAR,JUN,SEP,DEC" from "JAN,MAR,JUN,SEP,DEC"
			valid_cron_arg="${valid_cron_arg#"$substring""$delimiter"}"

			is_arg_valid=false
			# Diving in from full arg (e.g. "0-59/5") into
			# individual value (e.g. "0", "59" "/2") for validation
			_is_valid_cron_arg "$x" "$substring" && is_arg_valid=true

			if [ "$delimiter" = "/" ] || [ "$delimiter" = "-" ]; then
				[ "${#valid_cron_arg}" -lt 1 ] && return 1 # End check if no arg is behind / or -

				# Test if arg behind / or - is JAN-DEC / SUN-SAT
				# arg will be converted to its respective number
				converted_arg="$valid_cron_arg"
				[ "$x" -eq 4 ] && converted_arg=$(_month_txt2dec "$valid_cron_arg")
				[ "$x" -eq 5 ] && converted_arg=$(_day_txt2dec "$valid_cron_arg")
				# End check if the arg behind / or - is not a number or not in the JAN-DEC, SUN-SAT lists
				[ "$(echo "$converted_arg" | tr -d "[:digit:]" | wc -w)" -gt 0 ] && return 1

				if [ "$delimiter" = "/" ]; then
					# Arg behind / must be a number larger than 0 or
					# if arg is of the MONTH or DAY_OF_WEEK fields, must be in JAN-DEC, SUN-SAT lists
					is_arg_valid=true
					# End check if arg behind / is less than 1
					[ "$converted_arg" -lt 1 ] && return 1
				elif [ "$delimiter" = "-" ]; then
					converted_substring="$substring"
					[ "$x" -eq 4 ] && converted_substring=$(_month_txt2dec "$substring")
					[ "$x" -eq 5 ] && converted_substring=$(_day_txt2dec "$substring")
					# End check if arg in front of - is greater than the arg behind -
					[ "$prev_substring" -gt "$converted_substring" ] && return 1
					prev_substring="$converted_substring"
				fi
			fi

			if [ "$is_arg_valid" = true ]; then
				echo "[>] field #$x value [ $substring ] passed"
			else
				echo "[!] field #$x value [ $substring ] failed"
				return 1
			fi
		done
	fi
	return 0
)
}

custom_cron() {
	shift
	echo "[+] validating custom cron expression"
	custom_cron_error=false
	# Has only 1 arg and it starts with @
	if [ "$(echo "$1" | wc -w)" -eq 1 ] && (echo "$1" | grep -q "^@"); then
		# End check if arg is not these accepted @strings (case-sensitive)
		(! echo "$1" | grep -Eqw "^(@reboot|@hourly|@midnight|@daily|@weekly|@monthly|@annually|@yearly)$") && custom_cron_error=true
	# Has 5 args
	elif [ "$(echo "$1" | wc -w)" -eq 5 ]; then
		x=1
		while [ $x -lt 6 ] ; do
			custom_cron_arg=$(echo "$1" | cut -d ' ' -f "$x")
			echo "[>] checking field #$x: [ $custom_cron_arg ]"
			is_arg_valid=false
			_is_valid_cron_arg "$x" "$custom_cron_arg" && is_arg_valid=true
			if [ "$is_arg_valid" = true ]; then
				echo "[+] field #$x passed"
			else
				echo "[!] field #$x failed"
				break
			fi
			x=$((x+1))
		done
		[ "$x" -lt 6 ] && custom_cron_error=true
	else
		custom_cron_error=true
	fi
	# this atleast will catch globbed
	if [ -z "$1" ] || [ ! -z "$2" ] || [ "$custom_cron_error" = true ]; then
		# shoutout to native test and holmes
		echo "[!] futile cronjob" 
		echo "[!] syntax: --custom-cron \"0 2 * * *\" " 
		echo "[!] syntax: --custom-cron \"@hourly\" " 
		exit 1
	fi
	# run crond
	run_crond
	# add entry
	echo "$1 sh $MODDIR/HostSentinel.sh --force-update > $PERSISTENT_DIR/HostSentinel_cron.log 2>&1 &" | busybox crontab -c $PERSISTENT_DIR/crontabs -
	echo "[>] $(head -n1 $PERSISTENT_DIR/crontabs/root) " 
	echo "[!] make sure entry is correct!"
	echo "[+] crontab entry added!"
}

enable_cron() {
	# run crond
	run_crond
	# add entry
	echo "0 10 * * * sh $MODDIR/HostSentinel.sh --force-update > $PERSISTENT_DIR/HostSentinel_cron.log 2>&1 &" | busybox crontab -c $PERSISTENT_DIR/crontabs -
	echo "[>] $(head -n1 $PERSISTENT_DIR/crontabs/root) " 
	echo "[+] crontab entry added!"
}

# true when the default route goes through wifi (also true when it cannot be told)
on_wifi() {
	_route=$(ip route get 1.1.1.1 2>/dev/null | head -n 1)
	[ -z "$_route" ] && return 0
	echo "$_route" | grep -q 'dev wlan'
}

# entry point of scheduled updates, honors the wifi only setting
# --- notifications (best effort, off with the notify_off flag) ---
notify() {
	[ -f "$PERSISTENT_DIR/notify_off" ] && return 0
	cmd notification post -t "HostSentinel" "$1" "$2" > /dev/null 2>&1
}

# other enabled modules that ship their own hosts file fight with ours
other_hosts_modules() {
	for _f in /data/adb/modules/*/system/etc/hosts; do
		[ -e "$_f" ] || continue
		_d=${_f%/system/etc/hosts}
		[ "$_d" = "$MODDIR" ] && continue
		[ -e "$_d/disable" ] || [ -e "$_d/remove" ] && continue
		echo "${_d##*/}"
	done
}

check_conflicts() {
	_list=$(other_hosts_modules | tr '\n' ' ')
	[ -z "$_list" ] && { rm -f "$PERSISTENT_DIR/.conflict_notified"; return 0; }
	[ "$(cat "$PERSISTENT_DIR/.conflict_notified" 2> /dev/null)" = "$_list" ] && return 0
	echo "$_list" > "$PERSISTENT_DIR/.conflict_notified"
	notify hs_conflict "Another module also replaces the hosts file: $_list. They can override each other."
}

# after a scheduled update: warn about repeated failures and about a discarded result
notify_update_result() {
	_fails=$(grep -c '^-1 -1' "$PERSISTENT_DIR/source_stats" 2> /dev/null)
	if [ "${_fails:-0}" -gt 0 ]; then
		_n=$(( $(cat "$PERSISTENT_DIR/fail_streak" 2> /dev/null || echo 0) + 1 ))
		echo "$_n" > "$PERSISTENT_DIR/fail_streak"
		[ "$_n" -eq 3 ] && notify hs_fail "$_fails source(s) failed in 3 scheduled updates in a row. Open HostSentinel > Hosts > check links."
	else
		rm -f "$PERSISTENT_DIR/fail_streak"
	fi
	if [ -s "$PERSISTENT_DIR/last_guard" ]; then
		_g=$(cksum < "$PERSISTENT_DIR/last_guard")
		if [ "$_g" != "$(cat "$PERSISTENT_DIR/.guard_notified" 2> /dev/null)" ]; then
			echo "$_g" > "$PERSISTENT_DIR/.guard_notified"
			notify hs_guard "The last update looked wrong and was discarded; your previous hosts file is still active."
		fi
	fi
}

cron_update() {
	if [ -f "$PERSISTENT_DIR/wifi_only" ] && ! on_wifi; then
		echo "[!] not on wifi, skipping scheduled update"
		return 0
	fi
	locked_exec run
	_rc=$?
	notify_update_result
	return $_rc
}

# --set-schedule <HH> <MM> <days> <wifi 0|1>
# days is * or a list of weekdays 0-6 (0 = sunday), e.g. 1,3,5
set_schedule() {
	shift
	hh="$1"; mm="$2"; days="$3"; wifi="$4"
	if ! echo "$hh" | grep -qE '^([01]?[0-9]|2[0-3])$' || ! echo "$mm" | grep -qE '^[0-5]?[0-9]$' 		|| ! echo "$days" | grep -qE '^(\*|[0-6](,[0-6])*)$' || ! echo "$wifi" | grep -qE '^[01]$'; then
		echo "[x] syntax: --set-schedule <HH> <MM> <days * or 0-6,...> <wifi 0|1>"
		return 1
	fi
	run_crond
	mm=$(echo "$mm" | sed 's/^0*\([0-9]\)/\1/'); hh=$(echo "$hh" | sed 's/^0*\([0-9]\)/\1/')
	echo "$mm $hh * * $days sh $MODDIR/HostSentinel.sh --cron-update > $PERSISTENT_DIR/HostSentinel_cron.log 2>&1 &" | busybox crontab -c $PERSISTENT_DIR/crontabs -
	if [ "$wifi" = 1 ]; then touch "$PERSISTENT_DIR/wifi_only"; else rm -f "$PERSISTENT_DIR/wifi_only"; fi
	echo "[>] $(head -n1 $PERSISTENT_DIR/crontabs/root)"
	echo "[+] schedule saved!"
}

disable_cron() {
	# kill busybox crond that we enabled
	for i in $(busybox pidof busybox); do 
		# super leet gamma knife
		grep -q "HostSentinel" "/proc/$i/cmdline" > /dev/null 2>&1 && {
		echo "[x] killing pid $i"
		busybox kill -9 "$i"
		}
	done
	# clean entry
	if grep -q "HostSentinel.sh" $PERSISTENT_DIR/crontabs/root > /dev/null 2>&1; then
		rm -rf $PERSISTENT_DIR/crontabs
		echo "[x] crontab entry removed!"
	else
		echo "[x] no crontab entry found!"
	fi
}

toggle_updatejson() {
	if grep -q "^updateJson" $MODDIR/module.prop ; then
		sed -i 's/updateJson/xpdateJson/g' $MODDIR/module.prop 
		echo "[x] module updates disabled!" 
	else
		sed -i 's/xpdateJson/updateJson/g' $MODDIR/module.prop 
		echo "[+] module updates enabled!" 
	fi
}

# probe for downloaders
# wget = low pref, no ssl.
# curl, has ssl on android, we use it if found
# here we chant the https meme.
# https doesn't hide the fact that i'm using https so that's why i don't use encryption 
# because everyone is trying to crack encryption so i just don't use encryption because 
# no one is looking at unencrypted data because everyone wants encrypted data to crack
if curl --version > /dev/null 2>&1; then
	# -f: HTTP errors (404, 500...) must fail instead of writing the error page to stdout
	download() { curl --connect-timeout 10 --max-time 30 -fLs "$1"; }
else
	download() { busybox wget -T 10 --no-check-certificate -qO - "$1"; }
fi

# fetch_cached <url> <cachefile>
# conditional download (If-Modified-Since from the cached copy, gzip allowed)
# 0 = cache is fresh (updated or unchanged), 2 = download failed but an old copy exists, 1 = failed
fetch_cached() {
	_url="$1"; _cache="$2"
	if curl --version > /dev/null 2>&1; then
		# conditional request: Last-Modified (-z) and, where curl can, the ETag too.
		# raw.githubusercontent.com has no Last-Modified, only an ETag, so without it every run downloaded everything
		_cond=""
		if [ -s "$_cache" ]; then
			_cond="-z $_cache"
			[ "$HAS_ETAG" = 1 ] && [ -s "$_cache.etag" ] && _cond="$_cond --etag-compare $_cache.etag"
		fi
		_save=""
		[ "$HAS_ETAG" = 1 ] && _save="--etag-save $_cache.etag.new"
		# shellcheck disable=SC2086
		_code=$(curl --compressed -R -fLs --retry 2 --retry-delay 1 --connect-timeout 10 --max-time 30 $_cond $_save -o "$_cache.new" -w '%{http_code}' "$_url")
		_rc=$?
		if [ "$_rc" -eq 0 ] && [ "$_code" = "304" ]; then
			rm -f "$_cache.new" "$_cache.etag.new"
			return 0
		fi
	else
		busybox wget -T 10 --no-check-certificate -qO "$_cache.new" "$_url"
		_rc=$?
	fi
	if [ "$_rc" -eq 0 ] && [ -s "$_cache.new" ]; then
		mv -f "$_cache.new" "$_cache"
		if [ -s "$_cache.etag.new" ]; then mv -f "$_cache.etag.new" "$_cache.etag"; else rm -f "$_cache.etag" "$_cache.etag.new"; fi
		return 0
	fi
	rm -f "$_cache.new" "$_cache.etag.new"
	[ -s "$_cache" ] && return 2
	return 1
}

# cache file for an url
cache_file() { echo "$CACHE_DIR/$(printf %s "$1" | cksum | cut -d' ' -f1)"; }

# hosts-format sanitizer, stdin -> stdout
# strips comments, CRLF, tabs and extra spaces, converts 127.0.0.1 to 0.0.0.0
# turns adblock "||domain^" rules and plain domain lists into hosts lines
# and drops everything that is not "<ip> <hostname> [hostname...]"
# (html error pages, garbage, etc). custom rulesets with other IPs are kept
clean_hosts() {
	# cosmetic filters (##, #@#, #?#...) are not hostnames, drop them before comments are stripped
	sed -E 's/\r$//; /[^ \t#]#[@?$%]?#/d' |
	# adblock syntax: ||example.com^ becomes a plain hostname, rules with options or paths are left out
	sed -E 's/^\|\|([A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)+)\^$/\1/' |
	sed 's/#.*//; s/\r$//; s/[[:space:]][[:space:]]*/ /g; s/^ //; s/ $//; s/^127\.0\.0\.1 /0.0.0.0 /' |
	# plain domain lists (one hostname per line) get 0.0.0.0 in front
	sed -E '/^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)+$/{/^[0-9.]+$/!s/^/0.0.0.0 /}' |
	# hostnames are case insensitive, lowercase them so Ads.Com and ads.com count once
	tr 'A-Z' 'a-z' |
	grep -E '^([0-9]{1,3}(\.[0-9]{1,3}){3}|[0-9A-Fa-f]*:[0-9A-Fa-f:.]*)( [A-Za-z0-9._-]+)+$'
}

CACHE_DIR="$PERSISTENT_DIR/cache"
MAX_PARALLEL=6
# curl 7.68+ can compare and save ETags
if curl --help all 2>/dev/null | grep -q -- '--etag-compare'; then HAS_ETAG=1; else HAS_ETAG=0; fi

# merge sorted inputs instead of sorting everything again, when this sort supports it
if printf 'b\na\n' | LC_ALL=C sort -m -u > /dev/null 2>&1; then SORT_MERGE="-m"; else SORT_MERGE=""; fi

# cleaned + sorted copy of a cached list, kept next to it and rebuilt only when the download changed
# "<checksum> <module version>" of the raw file decides, so unchanged lists cost nothing
clean_cached() {
	_cf="$1"
	# checksum, not mtime: raw.githubusercontent.com sends no Last-Modified so every download looks new
	_sig="$(cksum < "$_cf" 2>/dev/null | tr ' ' '-') v$versionCode"
	if [ -s "$_cf.clean" ] && [ "$(cat "$_cf.sig" 2>/dev/null)" = "$_sig" ]; then
		return 0
	fi
	rm -f "$_cf.sig"
	clean_hosts < "$_cf" | LC_ALL=C sort -u > "$_cf.clean.new" || { rm -f "$_cf.clean.new"; return 1; }
	mv -f "$_cf.clean.new" "$_cf.clean"
	echo "$_sig" > "$_cf.sig"
	return 0
}

# unique domains each source adds versus all the others (needs the src.N.clean files)
compute_unique_stats() {
	ok=$(grep -c ' @@' "$rwdir/source_stats")
	if [ "$ok" -gt 1 ]; then
		# every src.N.clean is already sorted
		LC_ALL=C sort $SORT_MERGE "$rwdir"/src.*.clean | uniq -u > "$rwdir/only_once"
	else
		: > "$rwdir/only_once"
	fi
	while read -r cnt idx url; do
		case "$idx" in
			@@*)
				n=${idx#@@}
				if [ "$ok" -gt 1 ]; then u=$(LC_ALL=C comm -12 "$rwdir/src.$n.clean" "$rwdir/only_once" | wc -l | tr -d ' '); else u=-1; fi
				echo "$cnt $u $url" ;;
			*) echo "$cnt $idx $url" ;;
		esac
	done < "$rwdir/source_stats" > "$rwdir/source_stats.new"
	cp "$rwdir/source_stats.new" "$PERSISTENT_DIR/source_stats" 2>/dev/null
	rm -f "$rwdir"/src.* "$rwdir/only_once" "$rwdir/source_stats.new"
}

# --- inspect apps: which domains do apps ask for, and would they be blocked ---
# Blocked names never leave the phone (the resolver answers them from the hosts file), so the capture
# pauses blocking for a short while, logs the DNS queries with the uid that sent them (iptables NFLOG +
# bin/hs-dnslog) and puts everything back. Needs plain DNS: private DNS hides the names.
INSPECT_GROUP=91
INSPECT_OWNER=""
inspect_rules() {
	for _t in iptables ip6tables; do
		command -v $_t > /dev/null 2>&1 || continue
		$_t "$1" OUTPUT -p udp --dport 53 $INSPECT_OWNER -j NFLOG --nflog-group $INSPECT_GROUP 2> /dev/null
		$_t "$1" OUTPUT -p tcp --dport 53 $INSPECT_OWNER -j NFLOG --nflog-group $INSPECT_GROUP 2> /dev/null
		# TLS server names: the first packets of every https connection, whatever way the DNS took
		if [ "$1" = "-I" ]; then
			if $_t -I OUTPUT -p tcp --dport 443 -m connbytes --connbytes 1:10 --connbytes-mode packets --connbytes-dir original -j NFLOG --nflog-group $INSPECT_GROUP 2> /dev/null; then
				echo "$_t connbytes" >> "$rwdir/inspect.sni"
			elif [ "$_t" = "iptables" ] && $_t -I OUTPUT -p tcp --dport 443 -m u32 --u32 "0>>22&0x3C@12>>26&0x3C@0>>16=0x1603" -j NFLOG --nflog-group $INSPECT_GROUP 2> /dev/null; then
				echo "$_t u32" >> "$rwdir/inspect.sni"
			else
				echo "$_t none" >> "$rwdir/inspect.sni"
			fi
		else
			$_t -D OUTPUT -p tcp --dport 443 -m connbytes --connbytes 1:10 --connbytes-mode packets --connbytes-dir original -j NFLOG --nflog-group $INSPECT_GROUP 2> /dev/null
			$_t -D OUTPUT -p tcp --dport 443 -m u32 --u32 "0>>22&0x3C@12>>26&0x3C@0>>16=0x1603" -j NFLOG --nflog-group $INSPECT_GROUP 2> /dev/null
		fi
	done
}

# raw "<uid> <name> <qtype>" -> "<uid> <count> <B|A> <name>", B = the name is in the blocklist
inspect_summary() {
	_raw="$rwdir/inspect.raw"; _out="${INSPECT_OUT:-$PERSISTENT_DIR/inspect_result}"
	[ -s "$_raw" ] || { : > "$_out"; return 0; }
	awk '{print "0.0.0.0 " $2}' "$_raw" | sort -u > "$rwdir/inspect.pat"
	if [ -f "$PERSISTENT_DIR/HostSentinel_backup" ]; then
		grep -Fxf "$rwdir/inspect.pat" "$PERSISTENT_DIR/HostSentinel_backup" | cut -d' ' -f2 > "$rwdir/inspect.blocked"
	else
		: > "$rwdir/inspect.blocked"
	fi
	awk 'FILENAME == ARGV[1] { b[$1]=1; next }
		{ c[$1 " " $2]++ }
		END { for (k in c) { split(k, a, " "); print a[1], c[k], ((a[2] in b) ? "B" : "A"), a[2] } }' \
		"$rwdir/inspect.blocked" "$_raw" | sort -k1,1n -k2,2nr > "$_out.tmp" && mv -f "$_out.tmp" "$_out"
	rm -f "$rwdir/inspect.pat" "$rwdir/inspect.blocked"
}

# connections of every app (uid, remote ip and port) read from /proc/net: shows what an app reaches without
# asking the system resolver (direct IPs, encrypted DNS, QUIC). "<uid> <proto> <ip> <port>" per second
inspect_conn_poll() {
	for _f in tcp tcp6 udp udp6; do
		[ -r "/proc/net/$_f" ] || continue
		awk -v p="${_f%6}" '
			function hx(s,  i,v) { v = 0; for (i = 1; i <= length(s); i++) v = v * 16 + index("0123456789ABCDEF", toupper(substr(s, i, 1))) - 1; return v }
			function ip4(w) { return hx(substr(w, 7, 2)) "." hx(substr(w, 5, 2)) "." hx(substr(w, 3, 2)) "." hx(substr(w, 1, 2)) }
			function g(w) { return tolower(substr(w, 7, 2) substr(w, 5, 2)) ":" tolower(substr(w, 3, 2) substr(w, 1, 2)) }
			NR > 1 {
				split($3, a, ":"); r = a[1]; port = hx(a[2])
				if (port == 0 || r ~ /^0+$/) next
				if (p == "tcp" && $4 != "01" && $4 != "02") next
				if (length(r) == 8) ip = ip4(r)
				else if (substr(r, 1, 24) == "0000000000000000FFFF0000") ip = ip4(substr(r, 25, 8))
				else if (r == "00000000000000000000000001000000") next
				else ip = g(substr(r, 1, 8)) ":" g(substr(r, 9, 8)) ":" g(substr(r, 17, 8)) ":" g(substr(r, 25, 8))
				if (ip ~ /^127\./) next
				print $8, p, ip, port
			}' "/proc/net/$_f" >> "$rwdir/inspect.conn" 2> /dev/null
	done
}

# "<uid> <seconds seen> <proto> <port> <ip>"
inspect_conn_sum() {
	[ -s "$rwdir/inspect.conn" ] || return 0
	_o="${INSPECT_OUT:-$PERSISTENT_DIR/inspect_result}_conn"
	awk '{ c[$1 " " $2 " " $4 " " $3]++ } END { for (k in c) { split(k, a, " "); print a[1], c[k], a[2], a[3], a[4] } }' "$rwdir/inspect.conn" \
		| sort -k1,1n -k2,2nr > "$_o.tmp" && mv -f "$_o.tmp" "$_o"
}

inspect_dns_restore() {
	[ -f "$PERSISTENT_DIR/inspect_dns" ] || return 0
	_cur=$(cat "$PERSISTENT_DIR/inspect_dns")
	case "$_cur" in
		off|opportunistic|hostname) settings put global private_dns_mode "$_cur" 2> /dev/null ;;
		*) settings delete global private_dns_mode 2> /dev/null ;;
	esac
	rm -f "$PERSISTENT_DIR/inspect_dns"
}

inspect_finish() {
	trap - INT TERM
	inspect_dns_restore
	[ -n "$_live" ] && kill $_live 2> /dev/null
	inspect_rules -D
	for _i in $(busybox pidof hs-dnslog 2> /dev/null); do kill "$_i" 2> /dev/null; done
	[ -n "$_connp" ] && kill $_connp 2> /dev/null
	inspect_conn_poll
	inspect_conn_sum
	rm -f "$rwdir/inspect.conn"
	inspect_summary
	cp "$rwdir/inspect.raw" "$PERSISTENT_DIR/inspect_raw${_keep:+_on}" 2> /dev/null
	rm -f "$rwdir/inspect.raw"
	_u=$(cut -d' ' -f3 "$PERSISTENT_DIR/inspect_state" 2> /dev/null)
	echo "done 0 $_u${_keep:+ keep}" > "$PERSISTENT_DIR/inspect_state"
	notify hs_inspect "Capture finished: $(wc -l < "${INSPECT_OUT:-$PERSISTENT_DIR/inspect_result}" 2> /dev/null) domains recorded. Open HostSentinel > Inspect apps to review them."
	# restore last: it may end the script (a capture with blocking on never paused it)
	[ -z "$_keep" ] && [ -f "$PERSISTENT_DIR/HostSentinel_backup" ] && quick_reset_restore
	exit 0
}

# --inspect-app <seconds>: start the capture in the background and return at once, state in inspect_state
inspect_app() {
	_secs="${1:-45}"
	case "$_secs" in ''|*[!0-9]*) _secs=45 ;; esac
	[ "$_secs" -gt 600 ] && _secs=600
	_uid="$2"; _dns="$3"; _keep="$4"
	[ "$_uid" = "-" ] && _uid=""
	case "$_uid" in *[!0-9]*) echo "invalid"; return 1 ;; esac
	# an automatic pause ends here, the capture pauses blocking by itself
	[ -f "$PERSISTENT_DIR/autopause_active" ] && sh "$MODDIR/HostSentinel.sh" --autopause-off > /dev/null 2>&1
	# the protection is paused by the user: a capture would resume it when it ends
	if [ -f "$PERSISTENT_DIR/HostSentinel_backup" ] && [ "$(cut -d' ' -f1 "$PERSISTENT_DIR/inspect_state" 2> /dev/null)" != "running" ]; then echo "paused"; return 1; fi
	_bin="$MODDIR/bin/hs-dnslog"
	if [ "$(uname -m)" != "aarch64" ] || [ ! -f "$_bin" ]; then echo "unsupported"; return 1; fi
	if ! command -v iptables > /dev/null 2>&1; then echo "noiptables"; return 1; fi
	if [ "$(cut -d' ' -f1 "$PERSISTENT_DIR/inspect_state" 2> /dev/null)" = "running" ]; then
		# a worker that died leaves "running" behind: only a recent one counts
		if [ "$(date +%s)" -lt $(( $(cut -d' ' -f2 "$PERSISTENT_DIR/inspect_state") + 10 )) ]; then echo "busy"; return 1; fi
		inspect_recover
	fi
	chmod 755 "$_bin"
	echo "running $(( $(date +%s) + _secs )) $_uid${_keep:+ keep}" > "$PERSISTENT_DIR/inspect_state"
	# detached, so closing the webui does not leave the hosts file paused
	if command -v setsid > /dev/null 2>&1; then
		setsid sh "$MODDIR/HostSentinel.sh" --inspect-worker "$_secs" "${_uid:--}" "${_dns:--}" "$_keep" > /dev/null 2>&1 &
	else
		nohup sh "$MODDIR/HostSentinel.sh" --inspect-worker "$_secs" "${_uid:--}" "${_dns:--}" "$_keep" > /dev/null 2>&1 &
	fi
	echo "started"
}

inspect_worker() {
	_secs="$1"
	# "keep": capture with the blocking active, to compare with the capture without it
	_keep=""
	if [ "$4" = "keep" ]; then _keep=1; INSPECT_OUT="$PERSISTENT_DIR/inspect_result_on"; fi
	: > "$rwdir/inspect.raw"
	# private DNS hides the names: switch it off for the capture and put it back afterwards
	if [ "$3" = "dnsoff" ]; then
		_cur=$(settings get global private_dns_mode 2> /dev/null)
		echo "$_cur" > "$PERSISTENT_DIR/inspect_dns"
		settings put global private_dns_mode off 2> /dev/null
	fi
	# pause blocking so the blocked names go out on the network too
	if [ -z "$_keep" ]; then [ ! -f "$PERSISTENT_DIR/HostSentinel_backup" ] && quick_reset_restore || reset; fi
	# answers cached by the system would hide the queries: empty the resolver cache first
	{ ndc resolver flushdefaultif; ndc resolver flushnet 100; } > "$PERSISTENT_DIR/inspect_flush" 2>&1
	: > "$rwdir/inspect.sni"
	inspect_rules -I
	cp "$rwdir/inspect.sni" "$PERSISTENT_DIR/inspect_sni" 2> /dev/null
	trap inspect_finish INT TERM
	# the list is refreshed while the capture runs, the webui shows it live
	( while sleep 2; do inspect_summary; inspect_conn_sum; done ) &
	_live=$!
	: > "$rwdir/inspect.conn"
	( while sleep 1; do inspect_conn_poll; done ) &
	_connp=$!
	"$MODDIR/bin/hs-dnslog" $INSPECT_GROUP "$_secs" > "$rwdir/inspect.raw" 2> /dev/null
	kill $_live $_connp 2> /dev/null
	inspect_finish
}

inspect_stop() {
	for _i in $(busybox pidof hs-dnslog 2> /dev/null); do kill "$_i" 2> /dev/null; done
}

# after a reboot or crash in the middle of a capture: put the hosts file back
inspect_recover() {
	inspect_dns_restore
	[ "$(cut -d' ' -f1 "$PERSISTENT_DIR/inspect_state" 2> /dev/null)" = "running" ] || return 0
	inspect_rules -D
	echo "done" > "$PERSISTENT_DIR/inspect_state"
	[ -f "$PERSISTENT_DIR/HostSentinel_backup" ] && quick_reset_restore
}

# --- auto pause: blocking is off while one of the chosen apps is on screen ---
# a hosts file is global, so there is no real per app whitelist: this pauses it for the whole system
AUTOPAUSE_EVERY=2
AUTOPAUSE_GRACE=8

foreground_pkg() {
	dumpsys activity activities 2> /dev/null | grep -m 1 -E 'topResumedActivity|mResumedActivity' \
		| sed -n 's/.* u[0-9]* \([A-Za-z0-9._]*\)\/.*/\1/p'
}

screen_on() { dumpsys power 2> /dev/null | grep -q 'mWakefulness=Awake'; }

# one check. _away counts the seconds since the chosen app left the screen, the grace time keeps
# permission or location dialogs from switching blocking back on in the middle of an action
autopause_tick() {
	# a capture or the network monitor drive the hosts file themselves
	[ "$(cut -d' ' -f1 "$PERSISTENT_DIR/inspect_state" 2> /dev/null)" = "running" ] && return 0
	busybox pidof tcpdump > /dev/null 2>&1 && return 0
	_fg=""
	screen_on && _fg=$(foreground_pkg)
	if [ -n "$_fg" ] && grep -qxF -e "$_fg" "$PERSISTENT_DIR/autopause_apps"; then
		_away=0
		[ -f "$PERSISTENT_DIR/HostSentinel_backup" ] || sh "$MODDIR/HostSentinel.sh" --autopause-on > /dev/null 2>&1
	elif [ -f "$PERSISTENT_DIR/autopause_active" ]; then
		_away=$(( _away + AUTOPAUSE_EVERY ))
		[ "$_away" -ge "$AUTOPAUSE_GRACE" ] && sh "$MODDIR/HostSentinel.sh" --autopause-off > /dev/null 2>&1
	fi
	return 0
}

autopause_on() {
	# already paused: by the user, leave it alone
	[ -f "$PERSISTENT_DIR/HostSentinel_backup" ] && return 0
	: > "$PERSISTENT_DIR/autopause_active"
	quick_reset_restore
	{ ndc resolver flushdefaultif; ndc resolver flushnet 100; } > /dev/null 2>&1
}

autopause_off() {
	[ -f "$PERSISTENT_DIR/autopause_active" ] || return 0
	rm -f "$PERSISTENT_DIR/autopause_active"
	# a timed pause asked by the user meanwhile ends by itself
	[ -f "$PERSISTENT_DIR/pause_until" ] && return 0
	[ -f "$PERSISTENT_DIR/HostSentinel_backup" ] && quick_reset_restore
	return 0
}

autopause_worker() {
	echo $$ > "$PERSISTENT_DIR/autopause.pid"
	_away=0
	while [ -s "$PERSISTENT_DIR/autopause_apps" ] && [ ! -f "$MODDIR/disable" ] && [ ! -f "$MODDIR/remove" ]; do
		autopause_tick
		sleep $AUTOPAUSE_EVERY
	done
	sh "$MODDIR/HostSentinel.sh" --autopause-off > /dev/null 2>&1
}

# (re)start the watcher, only when some app is chosen
autopause_start() {
	_pid=$(cat "$PERSISTENT_DIR/autopause.pid" 2> /dev/null)
	[ -n "$_pid" ] && grep -q "autopause-worker" "/proc/$_pid/cmdline" 2> /dev/null && kill "$_pid" 2> /dev/null
	rm -f "$PERSISTENT_DIR/autopause.pid"
	sh "$MODDIR/HostSentinel.sh" --autopause-off > /dev/null 2>&1
	[ -s "$PERSISTENT_DIR/autopause_apps" ] || return 0
	if command -v setsid > /dev/null 2>&1; then
		setsid sh "$MODDIR/HostSentinel.sh" --autopause-worker > /dev/null 2>&1 &
	else
		nohup sh "$MODDIR/HostSentinel.sh" --autopause-worker > /dev/null 2>&1 &
	fi
}

# --autopause-apps [package...]: replace the list, no packages switches the feature off
autopause_apps() {
	for _p in "$@"; do
		case "$_p" in ''|*[!A-Za-z0-9._]*) echo "[x] invalid package: $_p"; return 1 ;; esac
	done
	: > "$PERSISTENT_DIR/autopause_apps"
	for _p in "$@"; do echo "$_p" >> "$PERSISTENT_DIR/autopause_apps"; done
	autopause_start
}

# --diagnose: everything useful to report a problem, as plain text
diagnose() {
	_mod=$(grep '^version=' "$MODDIR/module.prop" | cut -d= -f2)
	echo "HostSentinel $_mod ($versionCode)"
	echo "device: $(getprop ro.product.model 2>/dev/null) | android $(getprop ro.build.version.release 2>/dev/null) | kernel $(uname -r)"
	echo "root: $(head -n 1 "$PERSISTENT_DIR/root_manager.sh" 2>/dev/null | sed 's/^[a-z_]*=//') | ksud: $(ksud --version 2>/dev/null | head -n 1)"
	if command -v ksud > /dev/null 2>&1 && ksud kernel 2>&1 | grep -q umount; then echo "ksud kernel umount: yes"; else echo "ksud kernel umount: no"; fi
	[ -f "$PERSISTENT_DIR/mode_override.sh" ] && echo "mode override: $(cat "$PERSISTENT_DIR/mode_override.sh" | tr '\n' ' ')"
	echo "mode: $operating_mode $helper_mode"
	echo "target: $target_hostsfile"
	if grep -q " /system/etc/hosts " /proc/mounts 2>/dev/null; then echo "mounted: /system/etc/hosts is a mount"; else echo "mounted: /system/etc/hosts is not a separate mount"; fi
	if [ -f "$target_hostsfile" ]; then
		echo "hosts: $(grep -c '^0\.0\.0\.0 ' "$target_hostsfile") blocked | $(wc -c < "$target_hostsfile" | tr -d ' ') bytes | $(date -r "$target_hostsfile" '+%Y-%m-%d %H:%M')"
		[ "$(tail -n 1 "$target_hostsfile")" = "# HostSentinel v$versionCode" ] && echo "marker: ok" || echo "marker: missing or from another version"
	[ -s "$PERSISTENT_DIR/last_guard" ] && echo "guard: $(cat "$PERSISTENT_DIR/last_guard")"
	[ -n "$(other_hosts_modules)" ] && echo "other modules with a hosts file: $(other_hosts_modules | tr '\n' ' ')"
	[ -f "$PERSISTENT_DIR/pause_until" ] && echo "paused until: $(cat "$PERSISTENT_DIR/pause_until")"
	echo "auto pause: $(tr '\n' ' ' 2> /dev/null < "$PERSISTENT_DIR/autopause_apps")| active: $([ -f "$PERSISTENT_DIR/autopause_active" ] && echo yes || echo no)"
	echo "inspect flush: $(tr '\n' ' ' < "$PERSISTENT_DIR/inspect_flush" 2> /dev/null)"
	echo "inspect sni rules: $(tr '\n' ',' < "$PERSISTENT_DIR/inspect_sni" 2> /dev/null)"
	echo "inspect conn: $(wc -l < "$PERSISTENT_DIR/inspect_result_conn" 2> /dev/null) lines"
	echo "inspect: state=$(cat "$PERSISTENT_DIR/inspect_state" 2> /dev/null) raw=$(wc -l < "$PERSISTENT_DIR/inspect_raw" 2> /dev/null) result=$(wc -l < "$PERSISTENT_DIR/inspect_result" 2> /dev/null) nflog_rules=$(iptables -S OUTPUT 2> /dev/null | grep -c NFLOG)"
	else
		echo "hosts: target file missing"
	fi
	_src=$(sed 's/#.*//; /^disabled|/d' "$PERSISTENT_DIR/sources.txt" 2>/dev/null | grep -c http)
	_off=$(grep -c '^disabled|' "$PERSISTENT_DIR/sources.txt" 2>/dev/null)
	_bad=$(grep -c '^-1 ' "$PERSISTENT_DIR/source_stats" 2>/dev/null)
	echo "sources: $_src on | ${_off:-0} off | ${_bad:-0} failed last update"
	grep '^-1 ' "$PERSISTENT_DIR/source_stats" 2>/dev/null | cut -d' ' -f3 | sed 's/^/  failed: /'
	echo "schedule: $(grep HostSentinel.sh "$PERSISTENT_DIR/crontabs/root" 2>/dev/null | cut -d' ' -f1-5 | head -n 1)$([ -f "$PERSISTENT_DIR/wifi_only" ] && echo ' (wifi only)')"
	[ -s "$PERSISTENT_DIR/HostSentinel_cron.log" ] && { echo "last scheduled run:"; tail -n 4 "$PERSISTENT_DIR/HostSentinel_cron.log" | sed 's/^/  /'; }
	echo "lists: blacklist $(grep -c . "$PERSISTENT_DIR/blacklist.txt" 2>/dev/null) | whitelist $(grep -c . "$PERSISTENT_DIR/whitelist.txt" 2>/dev/null) | cache $(du -sk "$CACHE_DIR" 2>/dev/null | cut -f1) KB"
	echo "curl: $(curl --version 2>/dev/null | head -n 1 | cut -d' ' -f1-2)"
	_k=$(dmesg 2>/dev/null | grep -i hostsentinel | tail -n 5)
	[ -n "$_k" ] && { echo "kernel log:"; echo "$_k" | sed 's/^/  /'; }
	return 0
}

# --check-sources: probe every url in sources.txt (also disabled ones), result in $PERSISTENT_DIR/source_check
# one "<http code> <url>" per line, code 000 = no answer. prints "offline" when nothing answered at all
check_sources() {
	curl --version > /dev/null 2>&1 || { echo "[x] curl is needed"; return 1; }
	out="$PERSISTENT_DIR/source_check"
	tmp="$rwdir/check.$$"
	mkdir -p "$tmp"
	urls=$(sed 's/#.*//; s/^disabled|//' "$PERSISTENT_DIR/sources.txt" | grep http)
	set -f
	i=0; running=0
	for url in $urls; do
		i=$((i + 1))
		(
			code=$(curl -fLs -r 0-1023 --connect-timeout 10 --max-time 20 -o /dev/null -w '%{http_code}' "$url" 2>/dev/null)
			# -f makes curl print the code and fail on >= 400, an empty answer means no connection at all
			echo "${code:-000} $url" > "$tmp/$i"
		) &
		running=$((running + 1))
		[ "$running" -ge "$MAX_PARALLEL" ] && { wait; running=0; }
	done
	wait
	set +f
	cat "$tmp"/* > "$out" 2>/dev/null || : > "$out"
	rm -rf "$tmp"
	if [ -s "$out" ] && [ "$(grep -vc '^000 ' "$out")" = 0 ]; then
		echo offline
	else
		echo "done"
	fi
}

# --remove-dead-sources: delete from sources.txt every url that answered with an error in the last check
# (codes 000 are kept, they only mean there was no connection)
remove_dead_sources() {
	[ -s "$PERSISTENT_DIR/source_check" ] || { echo 0; return; }
	awk '
		NR==FNR { if ($1 ~ /^[45][0-9][0-9]$/) dead[$2]=1; next }
		{
			line=$0; sub(/#.*/, "", line); sub(/^disabled\|/, "", line); gsub(/^[ \t]+|[ \t]+$/, "", line)
			if (line in dead) { n++; next }
			print
		}
		END { print n+0 > "/dev/stderr" }
	' "$PERSISTENT_DIR/source_check" "$PERSISTENT_DIR/sources.txt" > "$PERSISTENT_DIR/sources.txt.new" 2> "$PERSISTENT_DIR/.removed"
	cat "$PERSISTENT_DIR/sources.txt.new" > "$PERSISTENT_DIR/sources.txt"
	rm -f "$PERSISTENT_DIR/sources.txt.new"
	cat "$PERSISTENT_DIR/.removed"; rm -f "$PERSISTENT_DIR/.removed"
}

adblock() {
	illusion
	# leftovers from an interrupted run would be appended to
	rm -f "$rwdir/temphosts" "$rwdir/temphosts.clean" "$rwdir/tempwhitelist" "$rwdir/remote_whitelist" "$rwdir/newhosts" "$rwdir"/src.* "$rwdir"/wl.* "$rwdir/used_cache" "$rwdir/merge_list" "$rwdir/temp.sorted"
	# source processing start!
	echo "[+] processing sources"
	sources=$(sed 's/#.*//' $PERSISTENT_DIR/sources.txt | grep -v "^disabled" | grep http)
	if [ -z "$sources" ]; then
		echo "[x] no sources found 😭"
		echo "[x] sources.txt needs correction 💢"
		return
	fi

	# download routine start! all sources in parallel, each one cleaned in its own job
	mkdir -p "$CACHE_DIR"
	: > "$rwdir/used_cache"
	total_downloads=0
	fresh_ok=0
	# per source stats for the webui: "<valid entries> <unique entries> <url>", -1 if it failed
	: > "$rwdir/source_stats"
	# download size per source, shown next to the counts
	: > "$rwdir/source_sizes"
	set -f # urls may contain * or ?
	i=0; running=0
	for url in $sources ; do
		i=$((i + 1))
		echo "[>] fetching $url"
		(
			cf=$(cache_file "$url")
			fetch_cached "$url" "$cf"; rc=$?
			[ "$rc" -ne 1 ] && clean_cached "$cf" && ln -sf "$cf.clean" "$rwdir/src.$i.clean"
			echo "$rc" > "$rwdir/src.$i.rc"
		) &
		running=$((running + 1))
		[ "$running" -ge "$MAX_PARALLEL" ] && { wait; running=0; }
	done
	wait
	total_downloads=$i
	i=0
	for url in $sources ; do
		i=$((i + 1))
		case "$(cat "$rwdir/src.$i.rc" 2>/dev/null)" in
			0) fresh_ok=$((fresh_ok + 1)) ;;
			2) echo "[!] $url unreachable, using cached copy" ;;
			*)
				echo "-1 -1 $url" >> "$rwdir/source_stats"
				echo "[x] failed downloading $url"
				continue ;;
		esac
		cache_file "$url" >> "$rwdir/used_cache"
		echo "$(stat -c %s "$(cache_file "$url")" 2>/dev/null || echo 0) $url" >> "$rwdir/source_sizes"
		echo "$(wc -l < "$rwdir/src.$i.clean" | tr -d ' ') @@$i $url" >> "$rwdir/source_stats"
		echo "$(cache_file "$url").clean" >> "$rwdir/merge_list"
		rm -f "$rwdir/src.$i.rc"
	done
	set +f
	cp "$rwdir/source_sizes" "$PERSISTENT_DIR/source_sizes" 2>/dev/null
	rm -f "$rwdir/source_sizes"

	# nothing could be reached (offline), abort the update.
	if [ "$fresh_ok" -eq 0 ] && [ "$total_downloads" -gt 0 ]; then
		echo "[!] all downloads failed, aborting update."
		echo "[!] keeping existing hosts file."
		rm -f "$rwdir/temphosts"
		return
	fi

	touch "$rwdir/temphosts" "$rwdir/merge_list"

	# if every source came back empty (can happen if sources were valid but returned no content)
	_any=0
	while read -r _f; do [ -s "$_f" ] && { _any=1; break; }; done < "$rwdir/merge_list"
	[ "$_any" -eq 0 ] && {
		echo "[!] downloaded hosts content is empty or invalid"
		echo "[!] using old hosts file!"
		# strip first two lines since thats just localhost
		# and keep only the blocked entries, custom rules are restored below
		tail -n +3 $target_hostsfile | grep '^0\.0\.0\.0 ' > "$rwdir/temphosts"
		}
	# localhost
	# the new hosts file is built aside and written to the target in one go
	# so a failure midway never leaves a half written hosts file
	printf "127.0.0.1 localhost\n::1 localhost\n" > "$rwdir/newhosts"
	# always restore user's custom rules
	sed 's/#.*//; /^$/d; s/\r$//; s/^disabled|//g' $PERSISTENT_DIR/custom*.txt >> "$rwdir/newhosts"
	# blacklist.txt
	sed 's/#.*//; s/\r$//; s/^[[:space:]]*//; s/[[:space:]]*$//; /^$/d; s/^/0.0.0.0 /' $PERSISTENT_DIR/blacklist.txt | clean_hosts >> "$rwdir/temphosts"
	# whitelist.txt
	echo "[+] processing whitelist"
	# make sure tempwhitelist isnt empty
	# or it will grep out nothingness from everything
	# which actually greps out everything.
	echo "256.256.256.256 HostSentinel" > "$rwdir/tempwhitelist"
	set -f # whitelist entries may contain * or ?
	i=0
	for url in $(sed 's/#.*//' $PERSISTENT_DIR/sources_whitelist.txt | grep http) ; do
		i=$((i + 1))
		echo "[>] fetching $url"
		( fetch_cached "$url" "$(cache_file "$url")"; echo $? > "$rwdir/wl.$i.rc" ) &
	done
	wait
	i=0
	for url in $(sed 's/#.*//' $PERSISTENT_DIR/sources_whitelist.txt | grep http) ; do
		i=$((i + 1))
		if [ "$(cat "$rwdir/wl.$i.rc" 2>/dev/null)" = "1" ]; then
			echo "[x] failed downloading $url"
			continue
		fi
		cache_file "$url" >> "$rwdir/used_cache"
		cat "$(cache_file "$url")" >> "$rwdir/remote_whitelist"
	done
	# if there is a remote whitelist, we clean it up
	if [ -f "$rwdir/remote_whitelist" ]; then
		sed -i 's/#.*//; /!/d; s/  */ /g; /^$/d; s/\r$//' "$rwdir/remote_whitelist"
		for i in $(sort -u "$rwdir/remote_whitelist" ); do echo "$i" ; done >> "$rwdir/tempwhitelist"
	fi
	for i in $(sed 's/#.*//' $PERSISTENT_DIR/whitelist.txt); do echo "$i" ; done >> "$rwdir/tempwhitelist"
	set +f
	# domains allowed temporarily stay out until their time is up
	if [ -s "$PERSISTENT_DIR/temp_allow" ]; then
		_now=$(date +%s)
		while read -r _exp _dom; do
			[ -n "$_dom" ] && [ "$_exp" -gt "$_now" ] && echo "0.0.0.0 $_dom" >> "$rwdir/tempwhitelist"
		done < "$PERSISTENT_DIR/temp_allow"
	fi
	# drop cached lists that are no longer used
	for f in "$CACHE_DIR"/*; do
		[ -f "$f" ] || continue
		_base=${f%.new}; _base=${_base%.clean}; _base=${_base%.sig}; _base=${_base%.etag}
		grep -qxF "$_base" "$rwdir/used_cache" || rm -f "$f"
	done
	# nothing changed since the last build? then there is nothing to rebuild
	build_sig=$( {
		while read -r f; do cat "$f.sig" 2>/dev/null || cksum < "$f"; done < "$rwdir/used_cache"
		cat "$PERSISTENT_DIR"/custom*.txt "$PERSISTENT_DIR/blacklist.txt" "$PERSISTENT_DIR/whitelist.txt" "$PERSISTENT_DIR/temp_allow" 2>/dev/null
		echo "$versionCode"
	} | cksum | cut -d' ' -f1,2 )
	if [ "$build_sig" = "$(cat "$PERSISTENT_DIR/.build_sig" 2>/dev/null)" ] && [ "$(tail -n 1 "$target_hostsfile" 2>/dev/null)" = "# HostSentinel v$versionCode" ]; then
		echo "[+] hosts already up to date, nothing to rebuild"
		# keep the unique counts computed on the last rebuild
		while read -r cnt idx url; do
			old=$(grep -F " $url" "$PERSISTENT_DIR/source_stats" 2>/dev/null | head -n 1 | cut -d' ' -f2)
			case "$old" in ''|*[!0-9-]*) old=-1 ;; esac
			[ "$cnt" = "-1" ] && old=-1
			echo "$cnt $old $url"
		done < "$rwdir/source_stats" | sed 's/@@[0-9]* //' > "$rwdir/source_stats.new"
		cp "$rwdir/source_stats.new" "$PERSISTENT_DIR/source_stats" 2>/dev/null
		rm -f "$rwdir/temphosts" "$rwdir/tempwhitelist" "$rwdir/remote_whitelist" "$rwdir/newhosts" "$rwdir"/src.* "$rwdir/source_stats.new" "$rwdir/merge_list"
		return
	fi
	compute_unique_stats
	# temphosts is already sanitized, sort uniq then grep out whitelist.txt from it
	# no need to -x on grep, allow wildmatches! HostSentinel/issue #112
	# the lists are lowercase now, the whitelist has to match that
	tr 'A-Z' 'a-z' < "$rwdir/tempwhitelist" > "$rwdir/tempwhitelist.lc" && mv -f "$rwdir/tempwhitelist.lc" "$rwdir/tempwhitelist"
	# sources are sorted already, only the small leftovers (blacklist, old hosts fallback) need a real sort
	LC_ALL=C sort -u "$rwdir/temphosts" > "$rwdir/temp.sorted"
	# shellcheck disable=SC2046 # the list is split on purpose
	LC_ALL=C sort $SORT_MERGE -u $(cat "$rwdir/merge_list") "$rwdir/temp.sorted" | grep -Fvf "$rwdir/tempwhitelist" >> "$rwdir/newhosts"
	rm -f "$rwdir/temp.sorted" "$rwdir/merge_list"
	# sanity check before touching the live hosts file: with the same sources, a result that lost more
	# than half of the entries (or is empty) means something went wrong, keep what works
	new_count=$(grep -c '^0\.0\.0\.0 ' "$rwdir/newhosts")
	old_count=$(grep -c '^0\.0\.0\.0 ' "$target_hostsfile" 2> /dev/null)
	src_sig=$(cksum < "$PERSISTENT_DIR/sources.txt" 2> /dev/null | cut -d' ' -f1)
	if [ "$old_count" -ge 1000 ] && [ "$src_sig" = "$(cat "$PERSISTENT_DIR/.src_sig" 2> /dev/null)" ] && [ $((new_count * 2)) -lt "$old_count" ]; then
		echo "[!] new hosts looks wrong ($new_count entries, was $old_count): previous hosts kept"
		echo "$(date '+%F %T') new $new_count, previous $old_count: update discarded" > "$PERSISTENT_DIR/last_guard"
		rm -f "$rwdir/temphosts" "$rwdir/tempwhitelist" "$rwdir/remote_whitelist" "$rwdir/newhosts" "$rwdir"/src.* "$rwdir/merge_list"
		return
	fi
	# mark it, will be read by service.sh to deduce
	echo "# HostSentinel v$versionCode" >> "$rwdir/newhosts"
	cp "$target_hostsfile" "$rwdir/oldhosts" 2> /dev/null
	# cat and not mv, the target may be a bind mount source
	cat "$rwdir/newhosts" > $target_hostsfile
	# written completely? otherwise put the previous file back
	if [ "$(grep -c '^0\.0\.0\.0 ' "$target_hostsfile")" != "$new_count" ] || [ "$(tail -n 1 "$target_hostsfile")" != "# HostSentinel v$versionCode" ]; then
		echo "[!] hosts file failed verification, previous one restored"
		[ -s "$rwdir/oldhosts" ] && cat "$rwdir/oldhosts" > $target_hostsfile
		echo "$(date '+%F %T') write failed, previous hosts restored" > "$PERSISTENT_DIR/last_guard"
		rm -f "$rwdir/oldhosts" "$PERSISTENT_DIR/.build_sig"
		return
	fi
	rm -f "$rwdir/oldhosts" "$PERSISTENT_DIR/last_guard"
	echo "$src_sig" > "$PERSISTENT_DIR/.src_sig"
	echo "$build_sig" > "$PERSISTENT_DIR/.build_sig"
}

reset() {
	echo "[+] reset toggled!" 
	# localhost
	printf "127.0.0.1 localhost\n::1 localhost\n" > $target_hostsfile
	# always restore user's custom rules
	sed 's/#.*//; /^$/d; s/^disabled|//g' $PERSISTENT_DIR/custom*.txt >> $target_hostsfile
        string="description=status: reset 🤐 | $(date)"
        sed -i "s/^description=.*/$string/g" $MODDIR/module.prop
        echo "[+] hosts file reset!"
        # reset state
        rm $PERSISTENT_DIR/HostSentinel_state > /dev/null 2>&1
}

run() {
	adblock
	# store these as variables
	# this way we dont do the grepping twice
	custom=$( grep -vEc "0.0.0.0| localhost|#" $target_hostsfile)
	blocked=$(grep -c "0.0.0.0" $target_hostsfile )
	# now use them
	echo "[+] blocked: $blocked | custom: $custom "
	string="description=status: active ✅ | blocked: $blocked 🚫 | custom: $custom 🤖 $helper_mode"
	sed -i "s/^description=.*/$string/g" $MODDIR/module.prop
	# ready for reset again
	(cat $PERSISTENT_DIR/*.txt; date +%F) | busybox crc32 > $PERSISTENT_DIR/HostSentinel_state
	# cleanup
	rm -f "$rwdir/remote_whitelist" "$rwdir/temphosts" "$rwdir/tempwhitelist" "$rwdir/newhosts" "$rwdir/source_stats" "$PERSISTENT_DIR/HostSentinel_backup" > /dev/null 2>&1
}

# adaway is installed and hosts are modified by adaway, dont overthrow
pm path org.adaway > /dev/null 2>&1 && grep -q "generated by AdAway" /system/etc/hosts && {
	# adaway coex
	string="description=status: active ✅ | 🛑 AdAway 🕊️"
	sed -i "s/^description=.*/$string/g" $MODDIR/module.prop
	echo "[*] 🚨 hosts modified by Adaway 🛑"
	echo "[*] assuming coexistence operation"
	echo "[*] please reset hosts in Adaway before continuing"
	case "$1" in
		--query|--toggle-updatejson|--setup-link) true ;;
		*) return ;;
	esac
}

quick_reset_restore () {
	if [ -f $PERSISTENT_DIR/HostSentinel_backup ]; then
		# force an update if HostSentinel_backup == target_hostsfile
		# this can happen when hosts file got updated to blank
		# and user will just be reset/restoring hosts with a blank file
		if [ "$(busybox head -n -1 $PERSISTENT_DIR/HostSentinel_backup | busybox crc32 )" = "$(cat $target_hostsfile | busybox crc32 )" ]; then
			run
			rm -rf $rwdir/HostSentinel_lockfile $PERSISTENT_DIR/HostSentinel_backup > /dev/null 2>&1
			exit 0
		fi
		echo "[+] restoring backed up hosts file!"
		cat $PERSISTENT_DIR/HostSentinel_backup > $target_hostsfile
		rm $PERSISTENT_DIR/HostSentinel_backup
		# store these as variables
		# this way we dont do the grepping twice
		custom=$( grep -vEc "0.0.0.0| localhost|#" $target_hostsfile)
		blocked=$(grep -c "0.0.0.0" $target_hostsfile )
		# now use them
		echo "[+] blocked: $blocked | custom: $custom "
		string="description=status: active ✅ | blocked: $blocked 🚫 | custom: $custom 🤖 $helper_mode"
	else
		echo "[+] backing up hosts file!"
		cat $target_hostsfile > $PERSISTENT_DIR/HostSentinel_backup
		echo "[+] quick reset toggled!" 
		# localhost
		printf "127.0.0.1 localhost\n::1 localhost\n" > $target_hostsfile
		# always restore user's custom rules
		sed 's/#.*//; /^$/d; s/^disabled|//g' $PERSISTENT_DIR/custom*.txt >> $target_hostsfile
		string="description=status: reset 🤐 | $(date)"
		echo "[+] hosts file reset!"
	fi
	sed -i "s/^description=.*/$string/g" $MODDIR/module.prop
}

# locked_exec <command...>: run a function unless another instance is running
# used by --force-update (cron too), --pause and --resume. unlike --action,
# which toggles, these never kill a running instance
locked_exec() {
	if [ -f "$rwdir/HostSentinel_lockfile" ]; then
		locked_pid=$(cat "$rwdir/HostSentinel_lockfile")
		if [ -d "/proc/$locked_pid" ] && grep -q "HostSentinel" "/proc/$locked_pid/cmdline" > /dev/null 2>&1; then
			echo "[*] HostSentinel is already running (pid $locked_pid), skipping"
			return 1
		fi
	fi
	echo $$ > "$rwdir/HostSentinel_lockfile"
	"$@"
	locked_rc=$?
	rm -f "$rwdir/HostSentinel_lockfile" > /dev/null 2>&1
	return $locked_rc
}

# --pause: reset hosts but keep a backup, --resume puts it back
# --pause [minutes]: with minutes, the protection comes back by itself
pause_protection() {
	rm -f "$PERSISTENT_DIR/autopause_active"
	if [ -f "$PERSISTENT_DIR/HostSentinel_backup" ]; then
		echo "[*] already paused"
		return 0
	fi
	_mins="$1"
	case "$_mins" in *[!0-9]*) _mins="" ;; esac
	[ -n "$_mins" ] && [ "$_mins" -gt 720 ] && _mins=720
	quick_reset_restore
	rm -f "$PERSISTENT_DIR/pause_until"
	if [ -n "$_mins" ] && [ "$_mins" -gt 0 ]; then
		_end=$(( $(date +%s) + _mins * 60 ))
		echo "$_end" > "$PERSISTENT_DIR/pause_until"
		pause_arm "$_end"
		echo "[+] paused for $_mins min"
	fi
}

pause_arm() {
	if command -v setsid > /dev/null 2>&1; then
		setsid sh "$MODDIR/HostSentinel.sh" --pause-worker "$1" > /dev/null 2>&1 &
	else
		nohup sh "$MODDIR/HostSentinel.sh" --pause-worker "$1" > /dev/null 2>&1 &
	fi
}

# waits for the end of a timed pause and resumes, unless it was resumed or re-paused meanwhile
pause_worker() {
	_end="$1"
	_left=$(( _end - $(date +%s) ))
	[ "$_left" -gt 0 ] && sleep "$_left"
	[ "$(cat "$PERSISTENT_DIR/pause_until" 2> /dev/null)" = "$_end" ] || return 0
	sh "$MODDIR/HostSentinel.sh" --resume > /dev/null 2>&1
}

# after a reboot: resume what expired, wait for the rest
pause_recover() {
	[ -f "$PERSISTENT_DIR/pause_until" ] || return 0
	_end=$(cat "$PERSISTENT_DIR/pause_until")
	if [ "$(date +%s)" -ge "$_end" ]; then
		sh "$MODDIR/HostSentinel.sh" --resume > /dev/null 2>&1
	else
		pause_arm "$_end"
	fi
}

resume_protection() {
	rm -f "$PERSISTENT_DIR/autopause_active"
	rm -f "$PERSISTENT_DIR/pause_until"
	if [ -f "$PERSISTENT_DIR/HostSentinel_backup" ]; then
		# restores the backup (or updates if the backup is blank)
		quick_reset_restore
	else
		# paused with --force-reset, or never active: build it again
		run
	fi
}

action () {
	# single instance lock
	# as the script sometimes takes some time processing
	# we implement a simple lockfile logic around here to
	# prevent multiple instances.
	# if the file is there and pid is still up then thats shady
	if [ -f "$rwdir/HostSentinel_lockfile" ]; then
		HostSentinel_old_pid=$(cat $rwdir/HostSentinel_lockfile)
		# now check and fucking kill old instance
		if [ -d "/proc/$HostSentinel_old_pid" ] && grep -q "HostSentinel" "/proc/$HostSentinel_old_pid/cmdline" >/dev/null 2>&1; then
			echo "[*] HostSentinel with pid: $HostSentinel_old_pid is still running!"
			busybox kill -9 $HostSentinel_old_pid
			echo "[*] killing $HostSentinel_old_pid"
			rm "$rwdir/HostSentinel_lockfile" >/dev/null 2>&1
			exit 1
		fi
	fi
	# now make sure its not there and write our own pid to it
	rm "$rwdir/HostSentinel_lockfile" >/dev/null 2>&1 ; echo $$ > "$rwdir/HostSentinel_lockfile"

	rm -f "$PERSISTENT_DIR/autopause_active"
	# toggle start!
	if [ -f $PERSISTENT_DIR/HostSentinel_state ]; then
		# handle rule changes, add date change detect, I guess a change of 1 day to update is sane.
		newhash=$( (cat $PERSISTENT_DIR/*.txt; date +%F) | busybox crc32 )
		oldhash=$(cat $PERSISTENT_DIR/HostSentinel_state)
		if [ "$newhash" = "$oldhash" ]; then
			if grep -q "generated by AdAway" /system/etc/hosts; then
				# avoid quick reset when switching from AdAway
				run
			else
				# well if theres no rule change
				# we can have user toggle onto reset/restore
				quick_reset_restore
			fi
		else
			echo "[+] rule change detected!"
			echo "[*] new: $newhash"
			echo "[*] old: $oldhash"
			run
		fi
	else
		# basically if no HostSentinel_state and hosts file is marked just update, its a reinstall
		grep -q "# HostSentinel v" $target_hostsfile && echo "[+] update triggered!"
		# normal flow
		run
	fi

	# cleanup lockfile
	[ -f "$rwdir/HostSentinel_lockfile" ] && rm "$rwdir/HostSentinel_lockfile" > /dev/null 2>&1
}

tcpdump_cleanup() {
	# ctrl+c / kill: put hosts back the way it was
	trap - INT TERM
	echo ""
	echo "[+] restoring hosts file"
	[ -f "$PERSISTENT_DIR/HostSentinel_backup" ] && quick_reset_restore
	exit 0
}

# not named tcpdump: a function with that name shadows the binary,
# so command -v always succeeded and the "not found" branch never ran
run_tcpdump () {
	if command -v tcpdump > /dev/null 2>&1; then
		# reset hosts
		[ ! -f $PERSISTENT_DIR/HostSentinel_backup ] && quick_reset_restore || reset
		echo "[+] restore hosts as needed"
		echo "[+] make sure private dns is disabled!"
		echo "[+] spawning tcpdump"
		echo "[!] press ctrl+c to exit"
		trap tcpdump_cleanup INT TERM
		tcpdump -ltni any dst port 53
	else
		echo "[!] tcpdump not found"
		echo "[x] bailing out"
		exit 1
	fi
}

stop_tcpdump() {
	for i in $(busybox pidof tcpdump); do
		kill $i
	done
	[ -f $PERSISTENT_DIR/HostSentinel_backup ] && quick_reset_restore
}

hosts_lastmod () {
	echo "[+] Last update at: $(date -r $target_hostsfile)"
}

# unix time of the last hosts update, for the webui
# --why <domain>: where a blocked domain comes from
# prints "blacklist", "custom <file>" or "source <url>" lines
why_blocked() {
	shift
	_d="$1"
	if ! echo "$_d" | grep -qE '^[A-Za-z0-9._-]+$'; then
		echo "[x] syntax: --why <domain>"
		return 1
	fi
	_re="(^|[[:space:]])$(printf %s "$_d" | sed 's/\./\\./g')([[:space:]]|\$)"
	grep -qixE "$_d" "$PERSISTENT_DIR/whitelist.txt" 2>/dev/null && echo "whitelist"
	grep -qiE "$_re" "$PERSISTENT_DIR/blacklist.txt" 2>/dev/null && echo "blacklist"
	for _f in "$PERSISTENT_DIR"/custom*.txt; do
		[ -f "$_f" ] && grep -qiE "$_re" "$_f" && echo "custom $(basename "$_f")"
	done
	sed 's/#.*//; s/^disabled|//; /^[[:space:]]*$/d' "$PERSISTENT_DIR/sources.txt" 2>/dev/null | while read -r _u; do
		_c=$(cache_file "$_u")
		[ -s "$_c" ] && grep -qiE -m1 "$_re" "$_c" && echo "source $_u"
	done
	return 0
}

# after an install module.prop has no counters until the next update, restore them from the hosts file
refresh_status() {
	grep -q '^description=status: ' "$MODDIR/module.prop" && return 0
	tail -n 1 "$target_hostsfile" 2>/dev/null | grep -q '^# HostSentinel v' || return 0
	custom=$( grep -vEc "0.0.0.0| localhost|#" $target_hostsfile)
	blocked=$(grep -c "0.0.0.0" $target_hostsfile )
	string="description=status: active ✅ | blocked: $blocked 🚫 | custom: $custom 🤖 $helper_mode"
	sed -i "s/^description=.*/$string/g" $MODDIR/module.prop
	echo "[+] status restored: blocked $blocked | custom $custom"
}

hosts_epoch () {
	date -r "$target_hostsfile" +%s
}

hosts_query () {
	shift
	if [ -z "$1" ]; then 
		echo "[!] empty query"
		echo "[!] example usage: HostSentinel --query doubleclick.net"
		return
	fi
	printf "Hosts \tDomain\n"
	grep -F -- "$1" "$target_hostsfile" || echo "[!] no match found"
}

instant_whitelist() {
	# Backend for WebUI: whitelist domains instantly without re-run action
	shift
	[ -n "$1" ] || return
	for domain in "$@"; do
		# exact line match only, so whitelisting ads.com does not drop ads.com.br
		# and the domain is never interpreted as a sed/grep pattern
		grep -vxF -e "0.0.0.0 $domain" "$target_hostsfile" > "$rwdir/temphosts"
		cat "$rwdir/temphosts" > "$target_hostsfile"
		grep -qxF -e "$domain" "$PERSISTENT_DIR/whitelist.txt" || echo "$domain" >> "$PERSISTENT_DIR/whitelist.txt"
	done
	rm -f "$rwdir/temphosts"
}

# --blacklist <domain...>: block domains right away and keep them in blacklist.txt
# add "0.0.0.0 <domain>" to the live hosts file, keeping the marker last
# returns 1 when it was already there
block_in_hosts() {
	grep -qxF -e "0.0.0.0 $1" "$target_hostsfile" && return 1
	{
		grep -v '^# HostSentinel v' "$target_hostsfile"
		echo "0.0.0.0 $1"
		grep '^# HostSentinel v' "$target_hostsfile"
	} > "$rwdir/temphosts"
	cat "$rwdir/temphosts" > "$target_hostsfile"
}

# temporary allow: take the domain out of hosts for N minutes, then block it again
# records "<expiry epoch> <domain>" in $PERSISTENT_DIR/temp_allow
allow_temp() {
	shift
	domain="$1"; minutes="$2"
	if ! echo "$domain" | grep -qE '^[A-Za-z0-9._-]+$' || ! echo "$minutes" | grep -qE '^[0-9]+$' || [ "$minutes" -lt 1 ] || [ "$minutes" -gt 1440 ]; then
		echo "[x] syntax: --allow-temp <domain> <minutes 1-1440>"
		return 1
	fi
	if ! grep -qxF -e "0.0.0.0 $domain" "$target_hostsfile"; then
		echo "[!] $domain is not blocked"
		return 0
	fi
	grep -vxF -e "0.0.0.0 $domain" "$target_hostsfile" > "$rwdir/temphosts"
	cat "$rwdir/temphosts" > "$target_hostsfile"
	rm -f "$rwdir/temphosts"
	expiry=$(( $(date +%s) + minutes * 60 ))
	touch "$PERSISTENT_DIR/temp_allow"
	grep -vF " $domain" "$PERSISTENT_DIR/temp_allow" > "$rwdir/temp_allow.new"
	echo "$expiry $domain" >> "$rwdir/temp_allow.new"
	cat "$rwdir/temp_allow.new" > "$PERSISTENT_DIR/temp_allow"
	rm -f "$rwdir/temp_allow.new"
	# timer that blocks it again, --expire-temp also runs at boot in case this gets killed
	( sleep $((minutes * 60 + 1)); sh "$MODDIR/HostSentinel.sh" --expire-temp > /dev/null 2>&1 ) > /dev/null 2>&1 &
	echo "[+] $domain allowed for $minutes min"
}

# block again every temporary allow whose time is up
expire_temp() {
	[ -s "$PERSISTENT_DIR/temp_allow" ] || return 0
	now=$(date +%s)
	: > "$rwdir/temp_allow.new"
	while read -r expiry domain; do
		[ -n "$domain" ] || continue
		if [ "$expiry" -le "$now" ]; then
			# a domain whitelisted for good in the meantime stays open
			grep -qxF -e "$domain" "$PERSISTENT_DIR/whitelist.txt" || { block_in_hosts "$domain" && echo "[+] blocked $domain again"; }
		else
			echo "$expiry $domain" >> "$rwdir/temp_allow.new"
		fi
	done < "$PERSISTENT_DIR/temp_allow"
	cat "$rwdir/temp_allow.new" > "$PERSISTENT_DIR/temp_allow"
	rm -f "$rwdir/temp_allow.new" "$rwdir/temphosts"
	# still pending ones need a timer after a reboot
	if [ -s "$PERSISTENT_DIR/temp_allow" ]; then
		next=$(cut -d' ' -f1 "$PERSISTENT_DIR/temp_allow" | sort -n | head -n 1)
		wait_s=$((next - $(date +%s) + 1))
		[ "$wait_s" -lt 1 ] && wait_s=1
		( sleep "$wait_s"; sh "$MODDIR/HostSentinel.sh" --expire-temp > /dev/null 2>&1 ) > /dev/null 2>&1 &
	fi
}

instant_blacklist() {
	shift
	[ -n "$1" ] || return 1
	for domain in "$@"; do
		# plain hostnames only, nothing that could end up as something else in the hosts file
		if ! echo "$domain" | grep -qE '^[A-Za-z0-9._-]+$'; then
			echo "[x] invalid domain: $domain"
			return 1
		fi
		grep -qxF -e "$domain" "$PERSISTENT_DIR/blacklist.txt" || echo "$domain" >> "$PERSISTENT_DIR/blacklist.txt"
		block_in_hosts "$domain" && echo "[+] blocked $domain"
	done
	rm -f "$rwdir/temphosts"
}

setup_link() {
	# Backend for WebUI: locate target hosts file for querying and file fetching
	rm -rf $MODDIR/webroot/link
	mkdir $MODDIR/webroot/link
	ln -sf "$target_hostsfile" "$MODDIR/webroot/link/hosts.txt"
	ln -s "$MODDIR" "$MODDIR/webroot/link/MODDIR"
	ln -s "$PERSISTENT_DIR" "$MODDIR/webroot/link/PERSISTENT_DIR"
}

manager_install_zip() {
	# sanity check	
	if [ -z "$1" ] || [ ! -f "$1" ] || [ ! -f "$PERSISTENT_DIR/root_manager.sh" ]; then 
		echo "[!] no manager logged, nothing specified or file not found"
		return 1
	fi
	# webui flag
	[ -n "$KSU_WEBUI" ] && touch "$PERSISTENT_DIR/HostSentinel_webui"
	# read which manager
	. "$PERSISTENT_DIR/root_manager.sh"
	install_rc=0
	case $manager in
		APatch) 
			echo "[+] installing via apd" 
			apd module install "$1" || install_rc=1
			;;
		KernelSU) 
			echo "[+] installing via ksud" 
			ksud module install "$1" || install_rc=1
			;;
		Magisk) 
			echo "[+] installing via magisk" 
			magisk --install-module "$1" || install_rc=1
			;;
		*) # catch invalid
			echo "[!] root manager unknown??"
			install_rc=1
			;;
	esac
	# cleanup
	rm -f "$PERSISTENT_DIR/HostSentinel_webui"
	return $install_rc
}


##### self update
# updates are only ever fetched from this repo's GitHub releases, over https,
# and the zip must match the sha256 published next to it in the same release
UPDATE_REPO="kherio/HostSentinel"
UPDATE_JSON_URL="https://raw.githubusercontent.com/$UPDATE_REPO/master/update.json"
UPDATE_URL_PREFIX="https://github.com/$UPDATE_REPO/releases/"
CANARY_ZIP_URL="${UPDATE_URL_PREFIX}download/canary/HostSentinel-canary.zip"
UPDATE_STATUS="$PERSISTENT_DIR/update_status"
UPDATE_CHECK_INTERVAL=21600 # seconds, 6h

# https only, curl only (wget has no certificate checking here)
secure_download() {
	case "$1" in https://*) ;; *) return 1 ;; esac
	if ! curl --version > /dev/null 2>&1; then
		echo "[!] curl is required for secure downloads" >&2
		return 1
	fi
	curl --proto '=https' --proto-redir '=https' --connect-timeout 10 --max-time 120 --retry 2 --retry-delay 1 -fLsS "$1"
}

# json_get <key>: read a flat json value from stdin, keeps only safe characters
json_get() {
	sed -n 's/.*"'"$1"'"[[:space:]]*:[[:space:]]*"\{0,1\}\([^",}]*\).*/\1/p' | head -n1 | tr -cd 'A-Za-z0-9._:/+-'
}

# --check-update [--force]
# writes $UPDATE_STATUS, which the webui reads
check_update() {
	shift
	if ! grep -q "^updateJson" "$MODDIR/module.prop"; then
		echo "[x] module update checks are disabled"
		return 1
	fi
	now=$(date +%s)
	if [ "$1" != "--force" ] && [ -f "$UPDATE_STATUS" ]; then
		. "$UPDATE_STATUS"
		if [ $((now - ${update_checked:-0})) -lt "$UPDATE_CHECK_INTERVAL" ] && [ "${update_current_code:-0}" = "$versionCode" ]; then
			echo "[+] checked recently, use --check-update --force to check again"
			[ "$update_available" = 1 ] && echo "[+] update available: $update_latest_version"
			return 0
		fi
	fi
	update_json=$(secure_download "$UPDATE_JSON_URL")
	latest_version=$(echo "$update_json" | json_get version)
	latest_code=$(echo "$update_json" | json_get versionCode)
	latest_zip=$(echo "$update_json" | json_get zipUrl)
	case "$latest_code" in ''|*[!0-9]*)
		echo "[!] could not read update info, are you offline?"
		return 1 ;;
	esac
	available=0
	[ "$latest_code" -gt "$versionCode" ] && available=1
	{
		echo "update_checked=$now"
		echo "update_current_code=$versionCode"
		echo "update_latest_version=$latest_version"
		echo "update_latest_code=$latest_code"
		echo "update_url=$latest_zip"
		echo "update_available=$available"
	} > "$UPDATE_STATUS"
	if [ "$available" = 1 ]; then
		echo "[+] update available: $latest_version (installed code: $versionCode)"
	else
		echo "[+] up to date (code $versionCode)"
	fi
}

# fetch_and_install_zip <url>: download, verify sha256 and hand it to the root manager
fetch_and_install_zip() {
	case "$1" in
		"$UPDATE_URL_PREFIX"*) ;;
		*) echo "[!] refusing to download from outside github.com/$UPDATE_REPO/releases"; return 1 ;;
	esac
	if [ ! -f "$PERSISTENT_DIR/root_manager.sh" ]; then
		echo "[!] root manager not detected"
		return 1
	fi
	update_zip="$rwdir/HostSentinel_update.zip"
	rm -f "$update_zip"
	echo "[+] downloading: $1"
	secure_download "$1" > "$update_zip"
	dl_rc=$?
	if [ ! -s "$update_zip" ]; then
		echo "[!] download failed (curl exit $dl_rc) or file is empty"
		rm -f "$update_zip"
		return 1
	fi
	echo "[+] downloaded $(wc -c < "$update_zip" | tr -d ' ') bytes, checking sha256"
	expected=$(secure_download "$1.sha256" | sed -n 's/^\([0-9a-fA-F]\{64\}\).*/\1/p' | head -n1 | tr 'A-F' 'a-f')
	if [ -z "$expected" ]; then
		echo "[!] no checksum published for this zip, refusing to install"
		rm -f "$update_zip"
		return 1
	fi
	actual=$(busybox sha256sum "$update_zip" | cut -d ' ' -f1)
	if [ "$expected" != "$actual" ]; then
		echo "[!] checksum mismatch, refusing to install"
		echo "[!] expected: $expected"
		echo "[!] got:      $actual"
		rm -f "$update_zip"
		return 1
	fi
	echo "[+] checksum ok"
	echo "[+] handing the zip to the root manager"
	manager_install_zip "$update_zip"
	fetch_rc=$?
	[ "$fetch_rc" -ne 0 ] && echo "[!] the root manager failed to install the zip (exit $fetch_rc)"
	rm -f "$update_zip"
	return $fetch_rc
}

# --update
update_module() {
	check_update x --force || return 1
	. "$UPDATE_STATUS"
	if [ "$update_available" != 1 ]; then
		echo "[+] nothing to update"
		return 0
	fi
	echo "[+] updating to $update_latest_version"
	rm -f "$PERSISTENT_DIR/hot_install"
	fetch_and_install_zip "$update_url" || return 1
	rm -f "$UPDATE_STATUS"
	report_install update
}

# the hot install says if it applied everything; without its word a reboot is the safe answer
report_install() {
	if [ "$(cat "$PERSISTENT_DIR/hot_install" 2> /dev/null)" = "ok" ]; then
		echo "[+] $1 installed, no reboot needed"
	else
		echo "[+] $1 installed, reboot to apply"
	fi
}

# --install-canary
install_latest_artifact() {
	echo "[!] canary builds are untested pre-releases"
	rm -f "$PERSISTENT_DIR/hot_install"
	fetch_and_install_zip "$CANARY_ZIP_URL" || return 1
	report_install canary
}

show_help () {
	echo "[%] $( grep '^description=' $MODDIR/module.prop | sed 's/description=//' )"
	echo "usage:"
	printf " --action \t\tsimulate action.sh\n"
	printf " --diagnose \t\tprint a report to share when something fails\n"
	printf " --inspect-app <secs>\tlog which domains apps ask for\n"
	printf " --tcpdump \t\tsniff dns requests via tcpdump\n"
	printf " --query <URL> \t\tcheck hosts file for pattern\n"
	printf " --force-update \tforce an update\n" 
	printf " --blacklist <domain>\tblock a domain right away\n"
	printf " --force-reset \t\tforce a reset\n"
	printf " --pause \t\tpause blocking (hosts reset, backup kept)\n"
	printf " --resume \t\tresume blocking\n"
	printf " --custom-cron \t\tcustom update schedule\n"
	printf "\t\t\tif you do NOT know this, use --enable-cron\n"
	printf " --enable-cron \t\tenables scheduled updates (10AM daily)\n"
	printf " --set-schedule \t<HH> <MM> <days> <wifi 0|1> scheduled updates at a time\n"
	printf " --allow-temp \t\t<domain> <minutes> allow a domain for a while\n"
	printf " --disable-cron \tdisables scheduled updates\n"
	printf " --check-update \tcheck for a new HostSentinel version\n"
	printf " --update \t\tdownload, verify and install the latest version\n"
	printf " --help \t\tdisplays this message\n"
}

# add arguments
case "$1" in 
	--action) action; exit ;;
	--tcpdump) run_tcpdump; exit ;;
	--stop-tcpdump) stop_tcpdump; exit ;;
	--query) hosts_query "$@"; exit ;;
	--force-update) locked_exec run; exit $? ;;
	--pause) locked_exec pause_protection "$2"; exit $? ;;
	--pause-worker) pause_worker "$2"; exit ;;
	--pause-recover) pause_recover; exit ;;
	--check-conflicts) check_conflicts; exit ;;
	--autopause-apps) shift; autopause_apps "$@"; exit $? ;;
	--autopause-start) autopause_start; exit ;;
	--autopause-worker) autopause_worker; exit ;;
	--autopause-on) locked_exec autopause_on; exit $? ;;
	--autopause-off) locked_exec autopause_off; exit $? ;;
	--resume) locked_exec resume_protection; exit $? ;;
	--force-reset) reset; exit ;;
	--custom-cron) custom_cron "$@"; exit ;;
	--enable-cron) enable_cron; exit ;;
	--set-schedule) set_schedule "$@"; exit $? ;;
	--cron-update) cron_update; exit $? ;;
	--allow-temp) allow_temp "$@"; exit $? ;;
	--expire-temp) expire_temp; exit ;;
	--disable-cron) disable_cron; exit ;;
	--toggle-updatejson) toggle_updatejson; exit ;;
	--hosts-lastmod) hosts_lastmod; exit ;;
	--hosts-epoch) hosts_epoch; exit ;;
	--refresh-status) refresh_status; exit ;;
	--diagnose) diagnose; exit ;;
	--inspect-app) shift; inspect_app "$@"; exit $? ;;
	--inspect-worker) shift; inspect_worker "$@"; exit ;;
	--inspect-stop) inspect_stop; exit ;;
	--inspect-recover) inspect_recover; exit ;;
	--check-sources) check_sources; exit $? ;;
	--remove-dead-sources) remove_dead_sources; exit ;;
	--why) why_blocked "$@"; exit $? ;;
	--whitelist) instant_whitelist "$@"; exit ;;
	--blacklist) instant_blacklist "$@"; exit $? ;;
	--install-canary) install_latest_artifact; exit $? ;;
	--check-update) check_update "$@"; exit $? ;;
	--update) update_module; exit $? ;;
	--setup-link) setup_link; exit;;
	--help|*) show_help; exit ;;
esac

# EOF
