"""Email a newly published poem.

Usage: python3 scripts/notify.py poems/023.md [more.md ...]

Environment (set as GitHub Actions secrets):
  SMTP_USER       Gmail address that sends the mail
  SMTP_PASSWORD   Gmail *App Password* (not your normal password)
  NOTIFY_TO       recipient address(es), comma-separated
  SITE_URL        e.g. https://username.github.io/DailyPoem/
Optional: SMTP_HOST (default smtp.gmail.com), SMTP_PORT (465), SITE_NAME, FROM_NAME
"""
import html
import os
import re
import smtplib
import ssl
import sys
from email.message import EmailMessage
from email.utils import formatdate, make_msgid


def parse(path):
    text = open(path, encoding="utf-8").read().replace("\r\n", "\n")
    meta = {}
    m = re.match(r"^---\n(.*?)\n---[ \t]*\n", text, re.S)
    if m:
        for line in m.group(1).split("\n"):
            k, _, v = line.partition(":")
            meta[k.strip().lower()] = v.strip()
        text = text[m.end():]
    sections, cur = {}, None
    for line in text.split("\n"):
        h = re.match(r"^#\s+(.+?)\s*$", line)
        if h:
            cur = h.group(1).lower()
            sections[cur] = []
        elif cur:
            sections[cur].append(line.strip())

    def stanzas(lines):
        out, buf = [], []
        for l in lines:
            if l:
                buf.append(l)
            elif buf:
                out.append(buf)
                buf = []
        if buf:
            out.append(buf)
        return out

    return meta, stanzas(sections.get("roman", [])), stanzas(sections.get("urdu", [])), stanzas(sections.get("preface", []))


def build(path, site_url, site_name):
    meta, roman, urdu, preface = parse(path)
    n = meta.get("number") or re.sub(r"\D", "", os.path.basename(path)).lstrip("0")
    title = meta.get("title") or ""
    title_ur = meta.get("title_ur") or ""
    link = site_url.rstrip("/") + f"/#/{n}"
    first = roman[0] if roman else []
    heading = title or (first[0] if first else f"Poem {n}")
    subject = f"Today's poem: {heading}" if title else "Today's poem"

    plain = "\n".join(
        [heading + (f"  ({title_ur})" if title_ur else ""), ""]
        + ["\n".join(s) + "\n" for s in roman]
        + [f"Read it in Urdu too, with the meanings: {link}"]
    )

    # Kept deliberately simple, like a personal note: plain text-heavy HTML,
    # one ordinary link, no buttons or layout tables (these trip junk filters).
    e = html.escape
    stanza_html = "".join(
        '<p style="margin:0 0 1.2em">' + "<br>".join(e(l) for l in s) + "</p>" for s in roman
    )
    body = f"""<!doctype html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:24px 16px;font-family:Georgia,'Times New Roman',serif;color:#2c2520;font-size:17px;line-height:1.7">
<div style="max-width:520px;margin:0 auto">
<p style="margin:0 0 .2em;font-size:22px">{e(heading)}</p>
{f'<p dir="rtl" style="margin:0 0 1em;font-size:19px;color:#9b3d48;text-align:left">{e(title_ur)}</p>' if title_ur else '<p style="margin:0 0 1em"></p>'}
<div style="font-style:italic;color:#3d352f">{stanza_html}</div>
<p style="margin:1.6em 0 0;font-size:15px;color:#6b6058">Read it {"in Urdu too, with the meanings of the words" if urdu else "on the site"}:<br>
<a href="{e(link)}" style="color:#9b3d48">{e(link)}</a></p>
</div></body></html>"""
    return subject, plain, body


def main(paths):
    user = os.environ.get("SMTP_USER")
    password = os.environ.get("SMTP_PASSWORD")
    to = [a.strip() for a in os.environ.get("NOTIFY_TO", "").split(",") if a.strip()]
    site_url = os.environ.get("SITE_URL", "")
    site_name = os.environ.get("SITE_NAME", "Har Roz")
    if not (user and password and to and site_url):
        print("Email secrets not set (SMTP_USER, SMTP_PASSWORD, NOTIFY_TO, SITE_URL) — skipping.")
        return
    host = os.environ.get("SMTP_HOST", "smtp.gmail.com")
    port = int(os.environ.get("SMTP_PORT", "465"))

    msgs = []
    for p in paths:
        meta = parse(p)[0]
        if re.match(r"^(no|false|off|0)$", meta.get("notify", ""), re.I):
            print(f"{p}: notify is off — skipping")
            continue
        subject, plain, body = build(p, site_url, site_name)
        m = EmailMessage()
        m["Subject"] = subject
        m["From"] = f"{os.environ.get('FROM_NAME') or site_name} <{user}>"
        m["To"] = ", ".join(to)
        m["Reply-To"] = user
        m["Date"] = formatdate(localtime=True)
        m["Message-ID"] = make_msgid(domain=user.split("@")[-1])
        m.set_content(plain)
        m.add_alternative(body, subtype="html")
        msgs.append((p, m))

    if not msgs:
        return
    with smtplib.SMTP_SSL(host, port, context=ssl.create_default_context()) as s:
        s.login(user, password)
        for p, m in msgs:
            s.send_message(m)
            print(f"Sent: {p}")


if __name__ == "__main__":
    main(sys.argv[1:])
