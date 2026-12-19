# Har Roz — a poem, every day

A small static website for the daily poems: Roman and Urdu (Nastaliq) script, side by side line by line, with word meanings on hover, a preface, and tashreeh for each stanza or line. Everything here is free: GitHub Pages hosts it, GitHub Actions builds it, and Gmail sends the email.

```
poems/NNN.md          one file per poem (the only thing you ever add)
site/                 the website (index.html, admin.html, css/, js/, config.js)
scripts/build.mjs     poems/*.md → site/data/poems.json
scripts/notify.py     emails a newly added poem
.github/workflows/    builds, deploys, emails
```

## See it locally

```bash
node scripts/build.mjs
cd site && python3 -m http.server 8000
# open http://localhost:8000
```

## One-time setup (about 10 minutes)

1. **Create the GitHub repo and push**
   ```bash
   git init -b main && git add . && git commit -m "Har Roz"
   gh repo create DailyPoem --public --source . --push
   ```
   GitHub Pages is free for **public** repos. A public repo means anyone who finds it can read the poems. To keep the repo private for free, use Cloudflare Pages instead (build command `node scripts/build.mjs`, output folder `site`); the email step then needs its own small workflow.

2. **Turn on Pages**: Repo → Settings → Pages → Source: **GitHub Actions**.

3. **Site URL**: Repo → Settings → Secrets and variables → Actions → **Variables** → add `SITE_URL` = `https://<username>.github.io/DailyPoem/`

4. **Email (free, through your Gmail)**
   - Turn on 2-Step Verification on the Gmail account, then create an App Password at <https://myaccount.google.com/apppasswords>.
   - Repo → Settings → Secrets and variables → Actions → **Secrets**:
     - `SMTP_USER` = the Gmail address
     - `SMTP_PASSWORD` = the 16-character app password
     - `NOTIFY_TO` = her email (add more, separated by commas, to send yourself a copy too)

5. **Upload page token**: GitHub → Settings → Developer settings → Fine-grained tokens → generate one for **only this repo** with **Contents: Read and write**. Open `https://<username>.github.io/DailyPoem/admin.html`, click *GitHub settings*, and paste it in. It is stored only in that browser.

## Adding a poem every day

Open **`/admin.html`**. Paste the Roman text and the Urdu text, and add a title, preface, tashreeh and words if you want them. Then click **Publish**. About a minute later the poem is live and she gets the email.

You can also add `poems/023.md` by hand and push. The file format is described at the top of `site/js/format.js`. Copy any existing poem to start.

- **Stanzas**: separate them with one blank line. Every line break is kept.
- **Urdu**: must have the same stanzas and lines as the Roman. The upload page warns you when they don't line up.
- **Words**: `rukhsar = رُخسار = cheeks`. Words glossed in earlier poems show their meanings in new poems automatically.
- **Tashreeh**: text at the top is about the whole poem. `## 2` adds a note to stanza 2, and `## 2.3` adds one to line 3 of stanza 2.
- **Editing later**: choose the poem under *Which poem* in the upload page. Edits never send a second email.
- **Skipping the email**: untick the box, or put `notify: no` in the file.

Change the site name and tagline in `site/config.js`.

## About SMS

There is no reliable free SMS service, especially to Indian numbers. Twilio's trial only sends to verified numbers and adds a trial banner to every message. Paid gateways like Fast2SMS cost money. So the site sends email only. If a phone ping is wanted later, a Telegram bot is a free option.
