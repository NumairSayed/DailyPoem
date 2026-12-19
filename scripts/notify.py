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

    intro = roman[0] if roman else []
    plain = "\n".join(
        [heading + (f"  ({title_ur})" if title_ur else ""), ""]
        + intro + ["...", "", f"Read the whole poem: {link}"]
    )

    e = html.escape
    intro_html = '<p style="margin:0">' + "<br>".join(e(l) for l in intro) + "</p>"
    body = f"""<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;background:#f6f0e6">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f0e6;padding:40px 16px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fffcf6;border:1px solid #e2d7c6;border-radius:18px">
<tr><td style="padding:44px 36px 40px;text-align:center;font-family:'Cormorant Garamond',Georgia,'Times New Roman',serif;color:#2c2520">
  <div style="font-size:11px;letter-spacing:4px;text-transform:uppercase;color:#968a7d">{e(site_name)} · No. {e(str(n))}</div>
  <div style="font-size:28px;line-height:1.3;margin:14px 0 4px;{'' if title else 'font-style:italic;'}">{e(heading)}</div>
  {f'<div dir="rtl" style="font-size:22px;color:#9b3d48;margin-bottom:4px">{e(title_ur)}</div>' if title_ur else ''}
  <div style="color:#9b3d48;margin:18px 0 26px;font-size:14px">— ◆ —</div>
  <div style="font-size:18px;line-height:1.75;font-style:italic;color:#4a413a">{intro_html}<p style="margin:10px 0 0;color:#968a7d">…</p></div>
  <a href="{e(link)}" style="display:inline-block;margin-top:26px;padding:12px 28px;border-radius:999px;background:#9b3d48;color:#fffcf6;text-decoration:none;font-size:16px;letter-spacing:1px">Read the whole poem</a>
  {'<div style="margin-top:14px;font-size:13px;color:#968a7d;font-style:italic">in Urdu and Roman, with its meanings</div>' if urdu else ''}
</td></tr></table>
</td></tr></table></body></html>"""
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
