// Poem file format — shared by the build script (Node) and the upload page (browser).
//
// ---
// number: 12
// title: Doori              (optional)
// title_ur: دوری            (optional)
// date: 2026-12-19          (optional, YYYY-MM-DD)
// language: urdu | english
// notify: no                (optional — set to "no" to skip the email for this poem)
// ---
//
// # Roman        stanzas separated by a blank line, one verse per line
// # Urdu         same shape as Roman, line for line (omit for English poems)
// # Preface      free text shown above the poem
// # Glossary     one per line:  roman word(s) = اردو = meaning      (alternate spellings: a/b = ...)
// # Tashreeh     text before any sub-heading is a note on the whole poem;
//                "## 2" is a note on stanza 2;  "## 2.3" is a note on stanza 2, line 3

const SECTION = /^#\s+(.+?)\s*$/;
const SUB = /^##\s+(.+?)\s*$/;

export function parsePoem(md, fallbackNumber) {
  md = String(md).replace(/\r\n?/g, "\n").replace(/^﻿/, "");
  const meta = {};
  let body = md;
  const fm = md.match(/^---\n([\s\S]*?)\n---[ \t]*(\n|$)/);
  if (fm) {
    for (const line of fm[1].split("\n")) {
      const m = line.match(/^([A-Za-z_]+)\s*:\s*(.*)$/);
      if (m) meta[m[1].toLowerCase()] = m[2].trim();
    }
    body = md.slice(fm[0].length);
  }

  const sections = {};
  let cur = null;
  for (const line of body.split("\n")) {
    const h = line.match(SECTION);
    if (h) {
      cur = h[1].toLowerCase();
      sections[cur] = [];
      continue;
    }
    if (cur) sections[cur].push(line);
  }

  const number = Number(meta.number) || Number(fallbackNumber) || 0;
  const roman = stanzas(sections.roman || sections.poem || []);
  const urdu = stanzas(sections.urdu || []);
  const language = (meta.language || (urdu.length ? "urdu" : "english")).toLowerCase();

  return {
    number,
    title: meta.title || "",
    title_ur: meta.title_ur || "",
    date: meta.date || "",
    language,
    notify: !/^(no|false|off|0)$/i.test(meta.notify || ""),
    roman,
    urdu: urdu.length ? urdu : null,
    preface: paragraphs(sections.preface || []),
    glossary: glossary(sections.glossary || sections.lughat || []),
    tashreeh: tashreeh(sections.tashreeh || sections.tashrih || []),
  };
}

function stanzas(lines) {
  const out = [];
  let cur = [];
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, "").replace(/^\s+/, "");
    if (!line) {
      if (cur.length) out.push(cur), (cur = []);
    } else cur.push(line);
  }
  if (cur.length) out.push(cur);
  return out;
}

function paragraphs(lines) {
  return stanzas(lines).map((p) => p.join(" "));
}

function glossary(lines) {
  const out = [];
  for (const line of lines) {
    if (!line.trim() || !line.includes("=")) continue;
    const [r, u, ...rest] = line.split("=").map((s) => s.trim());
    const meaning = rest.join(" = ").trim();
    if (!r) continue;
    out.push({
      roman: r.split("/").map((s) => s.trim()).filter(Boolean),
      urdu: (u || "").split("/").map((s) => s.trim()).filter(Boolean),
      meaning,
    });
  }
  return out;
}

function tashreeh(lines) {
  const out = {};
  let key = "poem";
  let buf = [];
  const flush = () => {
    const paras = paragraphs(buf);
    if (paras.length) out[key] = paras;
    buf = [];
  };
  for (const line of lines) {
    const h = line.match(SUB);
    if (h) {
      flush();
      key = h[1].replace(/^(stanza|band)\s*/i, "").trim();
      continue;
    }
    buf.push(line);
  }
  flush();
  return out;
}

export function serializePoem(p) {
  const block = (st) => (st || []).map((s) => s.join("\n")).join("\n\n");
  const fm = [
    "---",
    `number: ${p.number}`,
    `title: ${p.title || ""}`,
    `title_ur: ${p.title_ur || ""}`,
    `date: ${p.date || ""}`,
    `language: ${p.language || "urdu"}`,
    ...(p.notify === false ? ["notify: no"] : []),
    "---",
  ].join("\n");
  const parts = [fm, "", "# Roman", "", block(p.roman), ""];
  if (p.urdu && p.urdu.length) parts.push("# Urdu", "", block(p.urdu), "");
  parts.push("# Preface", "", (p.preface || []).join("\n\n"), "");
  parts.push(
    "# Glossary",
    "",
    (p.glossary || [])
      .map((g) => `${g.roman.join("/")} = ${g.urdu.join("/")} = ${g.meaning}`)
      .join("\n"),
    ""
  );
  const t = p.tashreeh || {};
  const tl = [];
  if (t.poem) tl.push(t.poem.join("\n\n"), "");
  for (const k of Object.keys(t)) if (k !== "poem") tl.push(`## ${k}`, t[k].join("\n\n"), "");
  parts.push("# Tashreeh", "", ...tl);
  return parts.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

// Shape check: Urdu must mirror Roman stanza-for-stanza, line-for-line.
export function shapeProblems(p) {
  if (!p.urdu) return [];
  const probs = [];
  if (p.urdu.length !== p.roman.length)
    probs.push(`Roman has ${p.roman.length} stanzas, Urdu has ${p.urdu.length}.`);
  p.roman.forEach((s, i) => {
    const u = p.urdu[i];
    if (u && u.length !== s.length)
      probs.push(`Stanza ${i + 1}: Roman has ${s.length} lines, Urdu has ${u.length}.`);
  });
  return probs;
}

// ---- word matching for the hover glossary ----
const URDU_MARKS = /[ً-ٰٟ۪-ۭ‌‍ـ]/g;
export function normRoman(s) {
  return s
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[-–]+/g, " ")
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/'+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
export function normUrdu(s) {
  return s
    .replace(URDU_MARKS, "")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ه/g, "ہ")
    .replace(/[،؛؟۔!?.,:;"'()\-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildLookup(entries) {
  const roman = new Map();
  const urdu = new Map();
  for (const e of entries) {
    for (const r of e.roman) {
      const k = normRoman(r);
      if (k && !roman.has(k)) roman.set(k, e);
    }
    for (const u of e.urdu) {
      const k = normUrdu(u);
      if (k && !urdu.has(k)) urdu.set(k, e);
    }
  }
  return { roman, urdu };
}

// Split a line into segments: {text} or {text, entry} for glossary hits.
export function annotate(line, map, script) {
  const norm = script === "urdu" ? normUrdu : normRoman;
  const parts = line.split(/(\s+)/); // keep whitespace
  const words = [];
  for (let i = 0; i < parts.length; i += 2) words.push(i);
  const out = [];
  let w = 0;
  let last = 0;
  while (w < words.length) {
    let hit = null;
    for (let len = Math.min(4, words.length - w); len >= 1; len--) {
      const start = words[w];
      const end = words[w + len - 1];
      const phrase = parts.slice(start, end + 1).join("");
      const k = norm(phrase);
      if (k && map.has(k)) {
        hit = { len, start, end, entry: map.get(k) };
        break;
      }
    }
    if (hit) {
      if (hit.start > last) out.push({ text: parts.slice(last, hit.start).join("") });
      const raw = parts.slice(hit.start, hit.end + 1).join("");
      // keep trailing punctuation outside the highlight
      const m = raw.match(/^(.*?)([،؛؟۔!?.,:;"']*)$/s);
      out.push({ text: m[1], entry: hit.entry });
      if (m[2]) out.push({ text: m[2] });
      last = hit.end + 1;
      w += hit.len;
    } else w++;
  }
  if (last < parts.length) out.push({ text: parts.slice(last).join("") });
  return out;
}
