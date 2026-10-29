#!/usr/bin/env python3
"""REVIEW-ONLY. Minimal loopback SMTP sink: accepts every message and writes it
to <dir>/<ns>.eml with an X-Rcpt header. It plays the role of "whoever
receives mail for a recipient domain" in the isolated tests. Never relays.
Usage: smtp-sink.py <port> <dir>"""
import asyncio, os, sys, time

PORT, DIR = int(sys.argv[1]), sys.argv[2]
os.makedirs(DIR, exist_ok=True)

async def handle(r: asyncio.StreamReader, w: asyncio.StreamWriter):
    def say(s: str):
        w.write((s + "\r\n").encode())
    say("220 review-sink ESMTP")
    await w.drain()
    rcpt: list[str] = []
    while True:
        line = await r.readline()
        if not line:
            break
        cmd = line.decode(errors="replace").strip()
        up = cmd.upper()
        if up.startswith("EHLO"):
            say("250-review-sink"); say("250 8BITMIME")
        elif up.startswith("HELO"):
            say("250 review-sink")
        elif up.startswith("MAIL FROM"):
            rcpt = []; say("250 ok")
        elif up.startswith("RCPT TO"):
            rcpt.append(cmd.split(":", 1)[1].strip().strip("<>")); say("250 ok")
        elif up == "DATA":
            say("354 end with ."); await w.drain()
            buf = []
            while True:
                l = await r.readline()
                if not l or l in (b".\r\n", b".\n"):
                    break
                buf.append(l)
            path = os.path.join(DIR, f"{time.time_ns()}.eml")
            with open(path + ".tmp", "wb") as f:
                f.write(("X-Rcpt: " + ",".join(rcpt) + "\r\n").encode() + b"".join(buf))
            os.replace(path + ".tmp", path)
            say("250 queued")
        elif up == "QUIT":
            say("221 bye"); await w.drain(); break
        else:
            say("250 ok")
        await w.drain()
    w.close()

async def main():
    server = await asyncio.start_server(handle, "127.0.0.1", PORT)
    async with server:
        await server.serve_forever()

asyncio.run(main())
