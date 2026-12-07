# hs-dnslog
Reads DNS queries from an iptables NFLOG group and prints `<uid> <name> <qtype>`.
Build (static arm64): `python3 -m ziglang cc -target aarch64-linux-musl -static -Os -s -o ../module/bin/hs-dnslog hs-dnslog.c`
