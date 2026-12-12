import json
import subprocess
import os

BLOCK_FILE = "blocked_ips.json"


def load_blocked_ips():
    if not os.path.exists(BLOCK_FILE):
        return []
    with open(BLOCK_FILE, "r") as f:
        return json.load(f)


def save_blocked_ips(ips):
    with open(BLOCK_FILE, "w") as f:
        json.dump(ips, f, indent=4)


def block_ip(ip):
    """
    Add a Windows Defender Firewall rule to block the IP.
    """
    rule_name = f"NIDS_BLOCK_{ip.replace('.', '_')}"
    cmd = [
        "netsh", "advfirewall", "firewall", "add", "rule",
        f"name={rule_name}", "dir=in", "action=block", f"remoteip={ip}"
    ]
    subprocess.run(cmd, shell=True)

    blocked = load_blocked_ips()
    if ip not in blocked:
        blocked.append(ip)
        save_blocked_ips(blocked)


def unblock_ip(ip):
    """
    Remove the block rule from Windows Defender Firewall.
    """
    rule_name = f"NIDS_BLOCK_{ip.replace('.', '_')}"
    cmd = [
        "netsh", "advfirewall", "firewall", "delete", "rule",
        f"name={rule_name}"
    ]
    subprocess.run(cmd, shell=True)

    blocked = load_blocked_ips()
    if ip in blocked:
        blocked.remove(ip)
        save_blocked_ips(blocked)
