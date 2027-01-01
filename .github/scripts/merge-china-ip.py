#!/usr/bin/env python3
"""Merge and aggregate China mainland IP CIDR lists.

Usage: merge-china-ip.py <ipv4|ipv6> <output> <input> [<input> ...]

Reads every input file (one CIDR per line, blank lines and # comments are
ignored), validates the address family, drops invalid duplicates and writes
the minimal collapsed, sorted CIDR set to <output> atomically.
"""
import ipaddress
import os
import sys
import tempfile

def main(argv):
    if len(argv) < 4 or argv[1] not in ("ipv4", "ipv6"):
        sys.stderr.write("usage: merge-china-ip.py <ipv4|ipv6> <output> <input> [<input> ...]\n")
        return 1
    family = 4 if argv[1] == "ipv4" else 6
    output, inputs = argv[2], argv[3:]
    net_cls = ipaddress.IPv4Network if family == 4 else ipaddress.IPv6Network
    addr_cls = ipaddress.IPv4Address if family == 4 else ipaddress.IPv6Address
    nets = set()
    bad = 0
    for path in inputs:
        with open(path, "r", encoding="utf-8", errors="replace") as fh:
            for raw in fh:
                line = raw.strip()
                if not line or line.startswith("#"):
                    continue
                try:
                    net = ipaddress.ip_network(line, strict=False)
                except ValueError:
                    bad += 1
                    continue
                if net.version != family:
                    bad += 1
                    continue
                nets.add(net)
    if not nets:
        sys.stderr.write("merge-china-ip.py: no valid IPv%d networks found\n" % family)
        return 1
    merged = list(ipaddress.collapse_addresses(nets))
    # collapse_addresses yields sorted, minimal, non-overlapping networks
    out_dir = os.path.dirname(os.path.abspath(output)) or "."
    fd, tmp = tempfile.mkstemp(prefix=".merge-", dir=out_dir)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as out:
            for net in merged:
                out.write("%s\n" % net)
        os.replace(tmp, output)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)
    total = sum(net.num_addresses for net in merged)
    print("IPv%d: %d inputs -> %d CIDRs, %d addresses%s" % (
        family, len(nets), len(merged), total,
        (", skipped %d invalid entries" % bad) if bad else ""))
    return 0

if __name__ == "__main__":
    sys.exit(main(sys.argv))
