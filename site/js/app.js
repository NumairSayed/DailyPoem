import { buildLookup, annotate } from "./format.js";

const SITE = window.SITE || {};
const $ = (s, el = document) => el.querySelector(s);
const app = $("#app");
const tools = $("#tools");
const store = {
  get: (k, d) => localStorage.getItem("hr-" + k) ?? d,
  set: (k, v) => localStorage.setItem("hr-" + k, v),
};

let POEMS = [];
let GLOBAL = null; // glossary from every poem, used as a fallback
let byNumber = new Map();

/* ───────── helpers ───────── */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : String(kid));
  return el;
}
const URDU_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const toUrduDigits = (n) => String(n).replace(/\d/g, (d) => URDU_DIGITS[d]);
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function fmtDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || "");
  if (!m) return s || "";
  return `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}`;
}
const firstLine = (p) => (p.roman[0] && p.roman[0][0]) || "";
const displayTitle = (p) => p.title || firstLine(p).replace(/[,.;:!]+$/, "");
const hasUrdu = (p) => !!(p.urdu && p.urdu.length);
const ornament = () => h("div", { class: "ornament", "aria-hidden": "true" }, h("i"));
const icon = (d) => {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.innerHTML = d;
  return s;
};
const ICONS = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  plus: '<path d="M12 3c1 4 5 8 9 9-4 1-8 5-9 9-1-4-5-8-9-9 4-1 8-5 9-9z"/>',
};

/* ───────── toolbar ───────── */
function themeButton() {
  const night = document.documentElement.dataset.theme === "night";
  return h(
    "button",
    {
      class: "tool",
      title: night ? "Day" : "Night",
      "aria-label": "Toggle day / night",
      onclick: () => {
        const t = document.documentElement.dataset.theme === "night" ? "day" : "night";
        document.documentElement.dataset.theme = t;
        store.set("theme", t);
        renderTools(current);
      },
    },
    icon(night ? ICONS.sun : ICONS.moon)
  );
}
function sizeButtons() {
  const step = (d) => () => {
    const cur = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--scale")) || 1;
    const next = Math.min(1.4, Math.max(0.85, Math.round((cur + d) * 100) / 100));
    document.documentElement.style.setProperty("--scale", next);
    store.set("scale", next);
  };
  return [
    h("button", { class: "tool size", title: "Smaller text", "aria-label": "Smaller text", onclick: step(-0.05) }, h("span", { style: "font-size:12px" }, "A")),
    h("button", { class: "tool size", title: "Larger text", "aria-label": "Larger text", onclick: step(0.05) }, h("span", { style: "font-size:17px" }, "A")),
  ];
}
function scriptToggle(p) {
  if (!hasUrdu(p)) return null;
  const mode = store.get("script", "both");
  const opt = (val, label, cls) =>
    h(
      "button",
      {
        class: cls,
        "aria-pressed": String(mode === val),
        onclick: () => {
          store.set("script", val);
          renderPoem(p, { keepScroll: true });
        },
      },
      label
    );
  return h("div", { class: "seg", role: "group", "aria-label": "Script" }, opt("roman", "Roman"), opt("urdu", "اردو", "ur"), opt("both", "Both"));
}
let current = null;
function renderTools(p) {
  tools.replaceChildren(...[p ? scriptToggle(p) : null, ...sizeButtons(), themeButton()].filter(Boolean));
}

/* ───────── home ───────── */
function renderHome() {
  current = null;
  renderTools(null);
  document.body.dataset.view = "home";
  document.title = SITE.title || "Poems";
  // "today's poem": the most recently dated one, else the highest number
  const dated = POEMS.filter((p) => /^\d{4}-\d{2}-\d{2}/.test(p.date));
  const latest = dated.length
    ? dated.reduce((a, b) => (b.date > a.date || (b.date === a.date && b.number > a.number) ? b : a))
    : POEMS[POEMS.length - 1];

  const list = h("ul", { class: "index" });
  const fill = (q = "") => {
    q = q.trim().toLowerCase();
    const rows = POEMS.slice()
      .reverse()
      .filter((p) => !q || JSON.stringify([p.title, p.title_ur, p.roman, p.urdu, p.number]).toLowerCase().includes(q))
      .map((p) =>
        h(
          "li",
          {},
          h(
            "a",
            { href: `#/${p.number}` },
            h("span", { class: "n" }, p.number),
            h("span", {}, h("span", { class: "t" + (p.title ? "" : " untitled") }, displayTitle(p)), p.date ? h("span", { class: "d" }, fmtDate(p.date)) : null),
            p.title_ur ? h("span", { class: "tu ur", lang: "ur" }, p.title_ur) : h("span")
          )
        )
      );
    list.replaceChildren(...(rows.length ? rows : [h("li", { class: "empty" }, "Nothing here by that name.")]));
  };
  fill();

  const view = h(
    "div",
    { class: "view home" },
    h(
      "section",
      { class: "masthead" },
      SITE.title_ur ? h("span", { class: "ur", lang: "ur" }, SITE.title_ur) : null,
      h("h1", {}, SITE.title || "Poems"),
      SITE.tagline ? h("p", {}, SITE.tagline) : null
    ),
    latest
      ? h(
          "a",
          { class: "latest", href: `#/${latest.number}` },
          h("div", { class: "eyebrow" }, latest.date ? fmtDate(latest.date) : "The latest"),
          h("div", { class: "t" + (latest.title ? "" : " untitled") }, displayTitle(latest)),
          latest.title_ur ? h("span", { class: "tu ur", lang: "ur" }, latest.title_ur) : null,
          h("span", { class: "go" }, "read today’s poem →")
        )
      : null,
    h(
      "div",
      { class: "index-head" },
      h("span", { class: "eyebrow" }, `All poems · ${POEMS.length}`),
      h("input", { class: "search", type: "search", placeholder: "search…", "aria-label": "Search poems", oninput: (e) => fill(e.target.value) })
    ),
    list,
    SITE.footer ? h("footer", { class: "foot" }, SITE.footer) : null
  );
  app.replaceChildren(view);
  window.scrollTo({ top: 0 });
}

/* ───────── poem ───────── */
function lookupFor(p) {
  const local = buildLookup(p.glossary || []);
  if (p.language === "english") return local;
  // fall back to words glossed in other poems
  for (const [k, v] of GLOBAL.roman) if (!local.roman.has(k)) local.roman.set(k, v);
  for (const [k, v] of GLOBAL.urdu) if (!local.urdu.has(k)) local.urdu.set(k, v);
  return local;
}

function renderPoem(p, { keepScroll = false } = {}) {
  current = p;
  renderTools(p);
  document.body.dataset.view = "poem";
  document.title = `${displayTitle(p)} · ${SITE.title || "Poems"}`;
  const urduAvail = hasUrdu(p);
  const mode = urduAvail ? store.get("script", "both") : "roman";
  const meanings = store.get("meanings", "on") === "on";
  const look = lookupFor(p);
  const t = p.tashreeh || {};
  const idx = POEMS.indexOf(p);
  const prev = POEMS[idx - 1];
  const next = POEMS[idx + 1];
  const y = window.scrollY;

  const word = (text, script) =>
    annotate(text, script === "urdu" ? look.urdu : look.roman, script).map((seg) => {
      if (!seg.entry) return seg.text;
      const el = h("span", { class: script === "urdu" && mode === "both" ? "w quiet" : "w", tabindex: "0", onmouseenter: showPop, onmouseleave: hidePop, onfocus: showPop, onblur: hidePop, onclick: togglePop }, seg.text);
      el._entry = seg.entry;
      return el;
    });

  const stanzas = p.roman.map((st, si) => {
    const n = si + 1;
    const notes = [];
    if (t[String(n)]) notes.push({ label: null, paras: t[String(n)] });
    st.forEach((_, li) => {
      const k = `${n}.${li + 1}`;
      if (t[k]) notes.push({ label: `Line ${li + 1}`, paras: t[k], line: li });
    });
    const lineHasNote = new Set(notes.filter((x) => x.line != null).map((x) => x.line));

    let body;
    if (mode === "roman") {
      body = h("div", { class: "ro" }, st.map((line, li) => h("p", { class: "line" + (lineHasNote.has(li) ? " has-note" : "") }, word(line, "roman"))));
    } else if (mode === "urdu") {
      const us = (p.urdu[si] || []);
      body = h("div", { class: "ur-only", lang: "ur", dir: "rtl" }, us.map((line, li) => h("p", { class: "line" + (lineHasNote.has(li) ? " has-note" : "") }, word(line, "urdu"))));
    } else {
      const us = p.urdu[si] || [];
      body = h(
        "div",
        { class: "both" },
        st.map((line, li) =>
          h(
            "div",
            { class: "pair" + (lineHasNote.has(li) ? " has-note" : "") },
            us[li] ? h("p", { class: "line u", lang: "ur", dir: "rtl" }, word(us[li], "urdu")) : null,
            h("p", { class: "line r" }, word(line, "roman"))
          )
        )
      );
    }

    let mark = null;
    let note = null;
    if (notes.length) {
      note = h(
        "div",
        { class: "note", id: `note-${n}` },
        h(
          "div",
          {},
          h("span", { class: "lbl" }, "Tashreeh"),
          notes.flatMap((x) => [x.label ? h("span", { class: "lbl", style: "margin-top:.6rem;opacity:.7" }, x.label) : null, ...x.paras.map((pp) => h("p", {}, pp))])
        )
      );
      mark = h(
        "button",
        {
          class: "t-mark",
          title: "Why this was written",
          "aria-label": `Tashreeh for stanza ${n}`,
          "aria-expanded": "false",
          "aria-controls": `note-${n}`,
          onclick: (e) => {
            const open = note.classList.toggle("open");
            e.currentTarget.setAttribute("aria-expanded", String(open));
          },
        },
        icon(ICONS.plus)
      );
    }
    return h("div", { class: "stanza", style: `animation-delay:${Math.min(si, 8) * 90}ms` }, mark, body, note);
  });

  const hasAnyNotes = Object.keys(t).some((k) => k !== "poem");
  const after = [];
  if (t.poem)
    after.push(
      h("details", { open: true }, h("summary", {}, "Tashreeh", h("span", { class: "ur", lang: "ur" }, "تشریح")), h("div", { class: "body" }, t.poem.map((x) => h("p", {}, x))))
    );
  if (p.glossary && p.glossary.length)
    after.push(
      h(
        "details",
        {},
        h("summary", {}, "Words", h("span", { class: "ur", lang: "ur" }, "لغت")),
        h(
          "div",
          { class: "body lughat" },
          p.glossary.flatMap((g) => [h("span", { class: "lr" }, g.roman[0]), h("span", { class: "lu", lang: "ur", dir: "rtl" }, g.urdu[0] || ""), h("span", { class: "lm" }, g.meaning)])
        )
      )
    );

  const view = h(
    "article",
    { class: "view poem" + (mode === "roman" ? "" : " wide") + (meanings ? "" : " plain") + (p.language === "english" ? " english" : "") },
    h(
      "header",
      { class: "poem-head" },
      h(
        "div",
        { class: "eyebrow" },
        h("span", { class: "num" }, `No. ${p.number}`),
        urduAvail ? h("span", { class: "sep" }, "·") : null,
        urduAvail ? h("bdi", { class: "ur num-ur", lang: "ur", dir: "rtl" }, `نظم ${toUrduDigits(p.number)}`) : null
      ),
      h("h1", { class: p.title ? "" : "untitled" }, p.title || (urduAvail ? "Bila unwaan" : "Untitled")),
      mode !== "roman" && (p.title_ur || (!p.title && urduAvail)) ? h("span", { class: "tu ur", lang: "ur" }, p.title_ur || "بلا عنوان") : null,
      p.date ? h("div", { class: "date" }, fmtDate(p.date)) : null,
      p.preface && p.preface.length ? h("div", { class: "preface" }, p.preface.map((x) => h("p", {}, x))) : null
    ),
    ornament(),
    h("section", { class: "verses" }, stanzas),
    ornament(),
    after.length ? h("section", { class: "after" }, after) : null,
    h(
      "nav",
      { class: "pager" },
      prev ? h("a", { class: "prev", href: `#/${prev.number}` }, h("span", { class: "lbl" }, "← Previous"), h("span", { class: "tt" + (prev.title ? "" : " untitled") }, displayTitle(prev))) : h("span"),
      next ? h("a", { class: "next", href: `#/${next.number}` }, h("span", { class: "lbl" }, "Next →"), h("span", { class: "tt" + (next.title ? "" : " untitled") }, displayTitle(next))) : null
    ),
    h("div", { class: "to-index" }, h("a", { href: "#/" }, "All poems")),
    h(
      "div",
      { class: "kbd-hint" },
      (p.glossary.length || look.roman.size ? "Underlined words reveal their meaning · " : "") + (hasAnyNotes ? "✦ opens the tashreeh · " : "") + "← → to turn the page",
      " · ",
      h(
        "button",
        {
          style: "text-decoration:underline;text-underline-offset:3px;font-style:italic",
          onclick: () => {
            store.set("meanings", meanings ? "off" : "on");
            renderPoem(p, { keepScroll: true });
          },
        },
        meanings ? "hide underlines" : "show underlines"
      )
    )
  );
  app.replaceChildren(view);
  if (keepScroll) window.scrollTo({ top: y });
  else window.scrollTo({ top: 0 });
}

/* ───────── glossary popover ───────── */
const pop = $("#pop");
let popFor = null;
function showPop(e) {
  const el = e.currentTarget;
  const g = el._entry;
  if (!g || el.closest(".plain")) return;
  popFor = el;
  $("#pop-ur").textContent = g.urdu[0] || "";
  $("#pop-ro").textContent = g.roman[0] || "";
  $("#pop-mean").textContent = g.meaning || "";
  pop.hidden = false;
  el.classList.add("on");
  const r = el.getBoundingClientRect();
  const pr = pop.getBoundingClientRect();
  let left = r.left + r.width / 2 - pr.width / 2;
  left = Math.max(10, Math.min(left, innerWidth - pr.width - 10));
  let top = r.top - pr.height - 12;
  const below = top < 60;
  if (below) top = r.bottom + 12;
  pop.classList.toggle("below", below);
  pop.style.left = left + "px";
  pop.style.top = top + "px";
  pop.style.setProperty("--arrow", r.left + r.width / 2 - left + "px");
  requestAnimationFrame(() => pop.classList.add("show"));
}
function hidePop() {
  if (popFor) popFor.classList.remove("on");
  popFor = null;
  pop.classList.remove("show");
}
function togglePop(e) {
  e.stopPropagation();
  if (popFor === e.currentTarget) hidePop();
  else showPop(e);
}
document.addEventListener("click", hidePop);
addEventListener("scroll", hidePop, { passive: true });

/* ───────── routing ───────── */
function route() {
  hidePop();
  const m = location.hash.match(/^#\/(\d+)/);
  const p = m && byNumber.get(+m[1]);
  if (p) renderPoem(p);
  else renderHome();
}

addEventListener("keydown", (e) => {
  if (!current || e.target.matches("input, textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
  const i = POEMS.indexOf(current);
  if (e.key === "ArrowLeft" && POEMS[i - 1]) location.hash = `#/${POEMS[i - 1].number}`;
  if (e.key === "ArrowRight" && POEMS[i + 1]) location.hash = `#/${POEMS[i + 1].number}`;
  if (e.key === "Escape") location.hash = "#/";
});

// swipe between poems on phones
let tx = null, ty = null;
addEventListener("touchstart", (e) => ((tx = e.touches[0].clientX), (ty = e.touches[0].clientY)), { passive: true });
addEventListener("touchend", (e) => {
  if (!current || tx == null) return;
  const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
  tx = null;
  if (Math.abs(dx) < 80 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
  const i = POEMS.indexOf(current);
  const target = POEMS[i + (dx < 0 ? 1 : -1)];
  if (target) location.hash = `#/${target.number}`;
});

/* ───────── boot ───────── */
$("#bar-title").textContent = SITE.title || "Poems";
try {
  const res = await fetch("data/poems.json", { cache: "no-cache" });
  const data = await res.json();
  POEMS = data.poems;
  byNumber = new Map(POEMS.map((p) => [p.number, p]));
  GLOBAL = buildLookup(POEMS.flatMap((p) => p.glossary || []));
  addEventListener("hashchange", route);
  route();
} catch (err) {
  app.replaceChildren(h("p", { class: "empty" }, "The poems could not be loaded. If you opened this file directly, run a local server (see README)."));
  console.error(err);
}
