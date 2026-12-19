from scapy.all import IP, TCP, UDP, ICMP, Raw
from scapy.layers.http import HTTPRequest, HTTPResponse


def parse_packet(pkt):
    """
    Extract detailed packet info including HTTP request headers.
    This is required to detect Log4j payloads (${jndi:...}) and other attacks.
    """

    if not pkt.haslayer(IP):
        return None

    src_ip = pkt[IP].src
    dst_ip = pkt[IP].dst
    ttl = pkt[IP].ttl
    packet_size = len(pkt)

    protocol = "OTHER"
    src_port = 0
    dst_port = 0
    flags = ""

    if TCP in pkt:
        protocol = "TCP"
        src_port = pkt[TCP].sport
        dst_port = pkt[TCP].dport
        flags = str(pkt[TCP].flags)

    elif UDP in pkt:
        protocol = "UDP"
        src_port = pkt[UDP].sport
        dst_port = pkt[UDP].dport

    elif ICMP in pkt:
        protocol = "ICMP"

    # -------------------------
    # PAYLOAD EXTRACTION LOGIC
    # -------------------------
    payload = ""

    # ---- HTTP REQUEST HEADERS ----
    if pkt.haslayer(HTTPRequest):
        http = pkt[HTTPRequest]

        try:
            method = http.Method.decode() if http.Method else ""
            path = http.Path.decode() if http.Path else ""
        except:
            method, path = "", ""

        payload += f"{method} {path}\n"

        # Extract important headers
        headers = {
            "Host": http.Host,
            "User-Agent": getattr(http, "User_Agent", None),
            "Referer": getattr(http, "Referer", None),
            "X-Api-Version": getattr(http, "X_Api_Version", None),
            "X-Forwarded-For": getattr(http, "X_Forwarded_For", None)
        }

        for key, val in headers.items():
            if val:
                try:
                    decoded = val.decode(errors="ignore")
                except:
                    decoded = str(val)
                payload += f"{key}: {decoded}\n"

    # ---- RAW PAYLOAD ----
    elif Raw in pkt:
        try:
            # Decode full payload, not truncated 200 bytes
            payload = pkt[Raw].load.decode("utf-8", errors="ignore")
        except:
            payload = str(pkt[Raw].load)

    # -------------------------
    # RETURN PARSED DATA
    # -------------------------
    return {
        "src_ip": src_ip,
        "dst_ip": dst_ip,
        "protocol": protocol,
        "src_port": src_port,
        "dst_port": dst_port,
        "packet_size": packet_size,
        "flags": flags,
        "ttl": ttl,
        "payload": payload
    }
