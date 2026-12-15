#!/usr/bin/env python3
"""Count SplusEins users per day from the nginx access log of the web app.

Run it on the server, so no IP address leaves it, e.g.
  ssh root@spluseins.de python3 - --from 2026-10-05 --to 2026-10-09 < server/scripts/usage-stats.py

Columns:
  devices  browsers (IP + user agent) with at least 2 successful requests,
           including the installed app, which only loads sw.js and /api
  ips      different IPs of these devices
  plans    IPs that loaded a timetable (/api/splus/)
  feeds    calendar subscriptions (/api/ics/ URLs) that were answered
  expired  calendar subscriptions answered with 404, e.g. of past semesters
  bots     IP + user agent pairs left out as bots or scanners
"""

import argparse
import datetime as dt
import glob
import gzip
import os
import re
from collections import defaultdict

LINE = re.compile(
    r'^(\S+) \S+ \S+ \[(\d\d/\w{3}/\d{4}):[^\]]*\] "(?:\S+) (\S+)[^"]*" (\d{3}) \S+ "([^"]*)" "([^"]*)"'
)
BOT_AGENT = re.compile(
    r"bot|crawl|spider|slurp|preview|headless|lighthouse|uptime|kuma|monitor|scan|"
    r"curl|wget|python|go-http|java/|libwww|axios|node-fetch|okhttp|facebookexternalhit|whatsapp",
    re.IGNORECASE,
)
SCANNER_PATH = re.compile(r"\.php|/wp-|/wordpress|/\.env|/\.git", re.IGNORECASE)
# our own headless Chrome sessions
OWN_REFERER = re.compile(r"//localhost[:/]")


def parse_args():
    today = dt.date.today()
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "--from",
        dest="start",
        type=dt.date.fromisoformat,
        default=today - dt.timedelta(days=7),
    )
    parser.add_argument("--to", dest="end", type=dt.date.fromisoformat, default=today)
    parser.add_argument("--logs", default="/var/log/nginx/web-access.log*")
    return parser.parse_args()


def log_files(pattern, start, end):
    # daily rotation: a file ends on the day it was last written
    for path in sorted(glob.glob(pattern), key=os.path.getmtime):
        last = dt.date.fromtimestamp(os.path.getmtime(path))
        if start <= last <= end + dt.timedelta(days=2):
            yield path


def read_lines(path):
    opener = gzip.open if path.endswith(".gz") else open
    with opener(path, "rt", encoding="utf-8", errors="replace") as file:
        yield from file


def new_client():
    return {"ok": 0, "plans": False, "bot": False}


def main():
    args = parse_args()
    clients = defaultdict(lambda: defaultdict(new_client))
    feeds = defaultdict(set)
    expired = defaultdict(set)

    for path in log_files(args.logs, args.start, args.end):
        for line in read_lines(path):
            match = LINE.match(line)
            if not match:
                continue
            ip, day, url, status, referer, agent = match.groups()
            date = dt.datetime.strptime(day, "%d/%b/%Y").date()
            if not args.start <= date <= args.end:
                continue
            ok = status[0] in "23"
            if url.startswith("/api/ics/"):
                feed = url.split("?")[0]
                if ok:
                    feeds[date].add(feed)
                elif status == "404":
                    expired[date].add(feed)
                continue
            client = clients[date][(ip, agent)]
            if (
                not agent.startswith("Mozilla/")
                or BOT_AGENT.search(agent)
                or OWN_REFERER.search(referer)
                or SCANNER_PATH.search(url)
            ):
                client["bot"] = True
            if ok:
                client["ok"] += 1
                if url.startswith("/api/splus/"):
                    client["plans"] = True

    print(
        f"{'date':<10}  {'day':<3}  {'devices':>7}  {'ips':>5}  {'plans':>5}  {'feeds':>5}  {'expired':>7}  {'bots':>5}"
    )
    day = args.start
    while day <= args.end:
        users = {
            key: c for key, c in clients[day].items() if not c["bot"] and c["ok"] >= 2
        }
        bots = sum(c["bot"] for c in clients[day].values())
        plan_ips = {ip for (ip, _), c in users.items() if c["plans"]}
        print(
            f"{day}  {day:%a}  {len(users):>7}  {len({ip for ip, _ in users}):>5}  {len(plan_ips):>5}"
            f"  {len(feeds[day]):>5}  {len(expired[day]):>7}  {bots:>5}"
        )
        day += dt.timedelta(days=1)


if __name__ == "__main__":
    main()
