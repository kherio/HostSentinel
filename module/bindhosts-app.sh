#!/bin/sh
PATH=/data/adb/ap/bin:/data/adb/ksu/bin:/data/adb/magisk:/data/data/com.termux/files/usr/bin:$PATH
# Replace with your repository details
REPO_OWNER="itejo443"
REPO_NAME="BindHosts-app"

# App package name
APP_PACKAGE="me.itejo443.bindhosts"

# Temporary directory to store the APK
TEMP_DIR="/data/local/tmp/bindhosts-app"
APK_PATH="$TEMP_DIR/app.apk"

# Create necessary directories
mkdir -p "$TEMP_DIR"

# curl only: an apk is code, never fetch it without certificate checking
download() {
	if ! command -v curl > /dev/null 2>&1; then
		echo "[x] curl is required to download the app securely" >&2
		return 1
	fi
	curl --proto '=https' --proto-redir '=https' --connect-timeout 10 --max-time 120 -fLs "$1"
}

# Get the latest apk url and its sha256 (published by GitHub as "digest")
release_json=$(download "https://api.github.com/repos/$REPO_OWNER/$REPO_NAME/releases/latest")
apk_info=$(echo "$release_json" | awk -F'"' '
	/"name":/ { d = "" }
	/"digest":/ { d = $4 }
	/"browser_download_url":/ && $4 ~ /\.apk$/ { print $4, d; exit }')
latest_release_url=${apk_info%% *}
apk_digest=${apk_info#* }
[ "$apk_digest" = "$apk_info" ] && apk_digest=""
apk_digest=${apk_digest#sha256:}

# Check if the URL is valid
if [ -z "$latest_release_url" ]; then
	echo "Error: Could not find a latest release URL."
	exit 1
fi

echo "Latest APK URL: $latest_release_url"

# Download the APK file using download()
download "$latest_release_url" > "$APK_PATH" || echo "[x] Failed to download the APK."

# Verify the download before handing it to the package manager
if [ -n "$apk_digest" ]; then
	apk_actual=$(busybox sha256sum "$APK_PATH" | cut -d ' ' -f1)
	if [ "$apk_actual" != "$apk_digest" ]; then
		echo "[x] Checksum mismatch, not installing the APK."
		rm -rf "$TEMP_DIR"
		exit 1
	fi
	echo "[+] APK checksum verified"
else
	echo "[!] No checksum published for this APK, installing unverified"
fi

# Install the APK as a user app
pm install -r "$APK_PATH" 2>&1 </dev/null | cat

# Check if the installation was successful by verifying the app's presence
if pm path "$APP_PACKAGE" > /dev/null 2>&1 ; then
	echo "APK installed successfully as a user app."
	echo "[+] BindHosts-app Installed"
	echo "[+] Enable SU with Capabilities"
	echo "[+] Enable Tile Bindhosts-app Tile && Notification Permission"
else
	echo "[x] Failed to install apk."
	# Save the APK to the failsafe directory if devpts hooks fail
	mkdir -p /sdcard/Download/bindhosts-app
	cp -f "$APK_PATH" /sdcard/Download/bindhosts-app/app.apk
	echo "[*] Please manually install app from /sdcard/Download/bindhosts-app"
fi

# Clean up
rm -rf "$TEMP_DIR"
