#!/bin/sh
# tests the hosts sanitizer used by HostSentinel.sh (clean_hosts)
# usage: sh tests/clean_hosts.sh
cd "$(dirname "$0")/.." || exit 1
eval "$(sed -n '/^clean_hosts() {/,/^}/p' module/HostSentinel.sh)"

fail=0
check() { # name, input, expected
	got=$(printf '%b' "$2" | clean_hosts)
	if [ "$got" = "$(printf '%b' "$3")" ]; then echo "ok   $1"; else echo "FAIL $1"; echo "  got: $got"; fail=1; fi
}

check "html error page is dropped"      '<html>404 Not Found</html>\n' ''
check "127.0.0.1 becomes 0.0.0.0"       '127.0.0.1 ads.test\n' '0.0.0.0 ads.test'
check "comments and tabs"               '0.0.0.0\ta.test # x\n# full\n' '0.0.0.0 a.test'
check "CRLF"                            '0.0.0.0 a.test\r\n' '0.0.0.0 a.test'
check "custom ruleset ip is kept"       '1.2.3.4 a.test\n' '1.2.3.4 a.test'
check "ipv6 is kept"                    '::1 a.test\n' '::1 a.test'
check "bad hostname is dropped"         '0.0.0.0 bad!host\n' ''
check "not an ip is dropped"            'Not Found\n256 foo\n' ''
exit $fail
