/*
 * hs-dnslog: print the DNS queries that apps make, with the uid that made them.
 *
 * Reads packets that iptables sends to an NFLOG group (no tcpdump or libpcap needed):
 *   iptables -I OUTPUT -p udp --dport 53 -j NFLOG --nflog-group 91
 *   hs-dnslog 91 60        # group, seconds
 * Output, one line per query: "<uid> <name> <qtype>"
 *
 * hs-dnslog --parse < packet.bin   parses one raw IP packet from stdin (for tests)
 */
#include <arpa/inet.h>
#include <ctype.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>
#include <linux/netlink.h>

#define NFNETLINK_V0 0
#define NFNL_SUBSYS_ULOG 4
#define NFULNL_MSG_PACKET 0
#define NFULNL_MSG_CONFIG 1
#define NFULA_PAYLOAD 9
#define NFULA_UID 11
#define NFULA_CFG_CMD 1
#define NFULA_CFG_MODE 2
#define NFULNL_CFG_CMD_BIND 1
#define NFULNL_COPY_PACKET 2

struct nfgenmsg_ { uint8_t family; uint8_t version; uint16_t res_id; };

/* ---- DNS ---- */

/* buf = DNS message, prints the first question of a query */
static void dns_query(long uid, const uint8_t *b, size_t n)
{
    char name[256];
    size_t i = 12, o = 0;
    if (n < 17) return;
    if (b[2] & 0x80) return;                 /* a response, not a query */
    if (((b[4] << 8) | b[5]) < 1) return;    /* no question */
    for (;;) {
        if (i >= n) return;
        uint8_t l = b[i++];
        if (l == 0) break;
        if (l & 0xC0 || i + l > n || o + l + 2 > sizeof(name)) return;
        if (o) name[o++] = '.';
        for (uint8_t k = 0; k < l; k++) name[o++] = tolower(b[i++]);
    }
    name[o] = 0;
    if (i + 2 > n || !o) return;
    printf("%ld %s %u\n", uid, name, (b[i] << 8) | b[i + 1]);
}

/* TLS ClientHello (b = start of the TCP payload): print the server name (SNI), which exists whatever
 * path the DNS took (cache, encrypted DNS, direct IP) */
static void tls_sni(long uid, const uint8_t *b, size_t n)
{
    size_t i = 5 + 4 + 2 + 32;               /* record + handshake headers, version, random */
    if (n < i + 1 || b[0] != 0x16 || b[1] != 3 || b[5] != 1) return;
    i += 1 + b[i];                           /* session id */
    if (i + 2 > n) return;
    i += 2 + ((b[i] << 8) | b[i + 1]);       /* cipher suites */
    if (i + 1 > n) return;
    i += 1 + b[i];                           /* compression */
    if (i + 2 > n) return;
    i += 2;                                  /* extensions length */
    while (i + 4 <= n) {
        unsigned type = (b[i] << 8) | b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
        i += 4;
        if (type == 0) {                     /* server_name */
            if (i + 5 > n || b[i + 2] != 0) return;
            unsigned nl = (b[i + 3] << 8) | b[i + 4];
            if (!nl || nl > 253 || i + 5 + nl > n) return;
            char name[256];
            for (unsigned k = 0; k < nl; k++) {
                uint8_t c = b[i + 5 + k];
                if (c <= ' ' || c >= 0x7F) return;
                name[k] = tolower(c);
            }
            name[nl] = 0;
            printf("%ld %s SNI\n", uid, name);
            return;
        }
        if (i + len > n) return;
        i += len;
    }
}

/* raw IPv4 / IPv6 packet carrying UDP or TCP */
static void ip_packet(long uid, const uint8_t *p, size_t n)
{
    size_t off;
    int proto;
    if (n < 20) return;
    if ((p[0] >> 4) == 4) {
        off = (p[0] & 0x0F) * 4;
        proto = p[9];
    } else if ((p[0] >> 4) == 6) {
        off = 40;
        proto = p[6];
    } else return;
    if (proto == 17) {
        off += 8;
    } else if (proto == 6) {
        if (off + 13 > n) return;
        off += (p[off + 12] >> 4) * 4;
        if (off + 6 < n && p[off] == 0x16 && p[off + 1] == 3) { tls_sni(uid, p + off, n - off); return; }
        off += 2;                            /* dns over tcp: 2 byte length prefix */
    } else return;
    if (off >= n) return;
    dns_query(uid, p + off, n - off);
}

/* ---- netlink ---- */

static void send_cfg(int fd, uint16_t group, int mode_msg)
{
    uint8_t buf[64];
    memset(buf, 0, sizeof(buf));
    struct nlmsghdr *h = (struct nlmsghdr *)buf;
    struct nfgenmsg_ *g = (struct nfgenmsg_ *)(buf + NLMSG_HDRLEN);
    struct nlattr *a = (struct nlattr *)(buf + NLMSG_HDRLEN + sizeof(*g));
    size_t len = NLMSG_HDRLEN + sizeof(*g);
    h->nlmsg_type = (NFNL_SUBSYS_ULOG << 8) | NFULNL_MSG_CONFIG;
    h->nlmsg_flags = NLM_F_REQUEST;
    g->family = AF_UNSPEC;
    g->version = NFNETLINK_V0;
    g->res_id = htons(group);
    if (!mode_msg) {
        a->nla_type = NFULA_CFG_CMD;
        a->nla_len = 5;
        ((uint8_t *)a)[4] = NFULNL_CFG_CMD_BIND;
        len += 8;
    } else {
        a->nla_type = NFULA_CFG_MODE;
        a->nla_len = 4 + 6;
        *(uint32_t *)((uint8_t *)a + 4) = htonl(0xFFFF);   /* copy_range */
        ((uint8_t *)a)[8] = NFULNL_COPY_PACKET;
        len += 12;
    }
    h->nlmsg_len = len;
    send(fd, buf, len, 0);
}

static void handle(const uint8_t *buf, size_t n)
{
    const struct nlmsghdr *h = (const struct nlmsghdr *)buf;
    while (NLMSG_OK(h, n)) {
        if ((h->nlmsg_type >> 8) == NFNL_SUBSYS_ULOG && (h->nlmsg_type & 0xFF) == NFULNL_MSG_PACKET) {
            const uint8_t *a = (const uint8_t *)h + NLMSG_HDRLEN + sizeof(struct nfgenmsg_);
            const uint8_t *end = (const uint8_t *)h + h->nlmsg_len;
            long uid = -1;
            const uint8_t *payload = NULL;
            size_t plen = 0;
            while (a + 4 <= end) {
                uint16_t alen, atype;
                memcpy(&alen, a, 2);
                memcpy(&atype, a + 2, 2);
                atype &= 0x7FFF;
                if (alen < 4 || a + alen > end) break;
                if (atype == NFULA_UID && alen >= 8) {
                    uint32_t u;
                    memcpy(&u, a + 4, 4);
                    uid = ntohl(u);
                } else if (atype == NFULA_PAYLOAD) {
                    payload = a + 4;
                    plen = alen - 4;
                }
                a += (alen + 3) & ~3u;
            }
            if (payload) ip_packet(uid, payload, plen);
        }
        h = NLMSG_NEXT(h, n);
    }
    fflush(stdout);
}

int main(int argc, char **argv)
{
    setvbuf(stdout, NULL, _IOLBF, 0);
    if (argc == 2 && !strcmp(argv[1], "--parse")) {
        uint8_t pkt[4096];
        size_t n = fread(pkt, 1, sizeof(pkt), stdin);
        ip_packet(10123, pkt, n);
        return 0;
    }
    if (argc < 2) {
        fprintf(stderr, "usage: hs-dnslog <nflog-group> [seconds]\n");
        return 2;
    }
    int group = atoi(argv[1]);
    int secs = argc > 2 ? atoi(argv[2]) : 0;
    int fd = socket(AF_NETLINK, SOCK_RAW, 12 /* NETLINK_NETFILTER */);
    if (fd < 0) { perror("socket"); return 1; }
    struct sockaddr_nl sa;
    memset(&sa, 0, sizeof(sa));
    sa.nl_family = AF_NETLINK;
    if (bind(fd, (struct sockaddr *)&sa, sizeof(sa)) < 0) { perror("bind"); return 1; }
    send_cfg(fd, group, 0);
    send_cfg(fd, group, 1);
    if (secs > 0) alarm(secs);
    static uint8_t buf[65536];
    for (;;) {
        ssize_t n = recv(fd, buf, sizeof(buf), 0);
        if (n < 0) continue;
        handle(buf, (size_t)n);
    }
}
