#!/usr/bin/env node
// Builds the password-protected /work page.
//
//   WORK_PASSWORD='...' node scripts/build-work.mjs
//   WORK_PASSWORD='...' node scripts/build-work.mjs --add-link wise   (adds a link, then builds)
//
// Besides the password, the page can be opened with a private link,
//   https://www.vcent.in/work/#k=<key>&for=<name>
// Each link has its own random key, kept in _private/links.json (git-ignored).
// The page is encrypted once with a random content key; that key is then
// wrapped separately by the password and by every link key, so a link never
// reveals the password, and deleting a link from links.json and rebuilding
// switches that link off without touching the others. The part after # is
// never sent to the server, and the page strips it from the address bar before
// analytics loads.
//
// Reads  _private/work.src.html  (plaintext page, git-ignored) and
//        _private/resume.pdf     (git-ignored), embeds the PDF, encrypts the
// whole page with AES-256-GCM (key = PBKDF2-SHA256, 600k iterations) and writes
// work/index.html, which is the only file that gets committed.
// The password is never written to disk. Uses Node built-ins only.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { webcrypto as crypto } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const password = process.env.WORK_PASSWORD;
if (!password) {
  console.error("Set WORK_PASSWORD in the environment.");
  process.exit(1);
}

const ITERATIONS = 600000;
const SITE = "https://www.vcent.in";
const b64 = (buf) => Buffer.from(buf).toString("base64");
const b64url = (buf) => Buffer.from(buf).toString("base64url");

// Private links: { "<name>": "<base64url 256-bit key>" }
const linksPath = join(root, "_private/links.json");
const links = existsSync(linksPath) ? JSON.parse(readFileSync(linksPath, "utf8")) : {};
const addAt = process.argv.indexOf("--add-link");
if (addAt > -1) {
  const name = (process.argv[addAt + 1] || "").trim().toLowerCase();
  if (!/^[a-z0-9-]{1,40}$/.test(name)) {
    console.error("Usage: --add-link <name>  (letters, digits and dashes, e.g. wise or cloudtalk)");
    process.exit(1);
  }
  if (!links[name]) links[name] = b64url(crypto.getRandomValues(new Uint8Array(32)));
  writeFileSync(linksPath, JSON.stringify(links, null, 2) + "\n", { mode: 0o600 });
}

// The site footer, rendered from the same include every other page uses so the
// two stay in sync. Only the few Liquid expressions it contains are handled.
const config = readFileSync(join(root, "_config.yml"), "utf8");
const cfg = (k) => (config.match(new RegExp(`^${k}:\\s*(.+)$`, "m")) || [])[1]?.trim().replace(/^["']|["']$/g, "");
const footer = readFileSync(join(root, "_includes/footer.html"), "utf8")
  .replace(/\{\{\s*site\.time\s*\|\s*date:\s*"%Y"\s*\}\}/g, String(new Date().getFullYear()))
  .replace(/\{\{\s*site\.author\s*\}\}/g, cfg("author"))
  .replace(/\{\{\s*site\.email\s*\}\}/g, cfg("email"))
  .replace(/\{\{\s*'([^']+)'\s*\|\s*relative_url\s*\}\}/g, "$1");
if (/\{\{|\{%/.test(footer)) {
  console.error("_includes/footer.html has Liquid this script does not render; update build-work.mjs.");
  process.exit(1);
}

const pdf = readFileSync(join(root, "_private/resume.pdf"));
const src = readFileSync(join(root, "_private/work.src.html"), "utf8");
if (!src.includes("__FOOTER__")) {
  console.error("_private/work.src.html is missing the __FOOTER__ placeholder.");
  process.exit(1);
}
const plaintext = src.replace("__RESUME_B64__", b64(pdf)).replace("__FOOTER__", footer);

// Same PostHog snippet as the rest of the site, so visits to /work are counted.
const analytics = readFileSync(join(root, "_includes/analytics.html"), "utf8");

const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
const aes = (raw) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);

// 1. Encrypt the page with a random content key.
const contentKey = rand(32);
const iv = rand(12);
const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aes(contentKey), new TextEncoder().encode(plaintext));

// 2. Wrap the content key with the password.
const salt = rand(16);
const pwIv = rand(12);
const baseKey = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
const pwKey = await crypto.subtle.deriveKey(
  { name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" },
  baseKey,
  { name: "AES-GCM", length: 256 },
  false,
  ["encrypt"]
);
const pwWrapped = await crypto.subtle.encrypt({ name: "AES-GCM", iv: pwIv }, pwKey, contentKey);

// 3. Wrap the content key with each link key. No names go into the page.
const linkWraps = [];
for (const k of Object.values(links)) {
  const li = rand(12);
  const w = await crypto.subtle.encrypt({ name: "AES-GCM", iv: li }, await aes(Buffer.from(k, "base64url")), contentKey);
  linkWraps.push({ i: b64(li), w: b64(w) });
}
// Shuffle so the order doesn't hint at which link was added when.
linkWraps.sort(() => Math.random() - 0.5);

// Jekyll front matter keeps the page out of the sitemap and out of the layout;
// {% raw %} stops Liquid from touching the page script.
const page = `---
layout: null
permalink: /work/
sitemap: false
---
{% raw %}<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="robots" content="noindex, nofollow">
  <title>Work · Vince J</title>
  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="icon" href="/assets/icons/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/assets/icons/apple-touch-icon.png">
  <script>
    // Private link: read the key from #k=..., then remove it from the address
    // bar before analytics loads, so it is never recorded or left on screen.
    (function () {
      var h = location.hash.slice(1);
      if (h.indexOf("k=") < 0) return;
      var p = new URLSearchParams(h);
      window.__workLink = { k: p.get("k") || "", f: p.get("for") || "" };
      history.replaceState(null, "", location.pathname + location.search);
    })();
  </script>
${analytics}
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;1,6..72,400&family=Hanken+Grotesk:wght@400;500;600&display=swap">
  <link rel="stylesheet" href="/assets/css/style.css">
  <style>
    a.button, a.button:hover { display:inline-flex; align-items:center; text-decoration:none; color:var(--paper); }
    .alt { margin:16px 0 0; font-family:var(--sans); font-size:15px; color:var(--muted); }
    .unlock { max-width:360px; }
    .reach { margin-top:24px; padding-top:32px; border-top:1px solid var(--rule); max-width:360px; }
    .reach > p:first-child { margin:0 0 12px; font-family:var(--sans); font-size:15px; color:var(--muted); }
    .unlock p { margin:0 0 12px; font-family:var(--sans); font-size:15px; color:var(--muted); }
    .unlock input { width:100%; height:48px; padding:0 14px; font:inherit; font-size:16px; border:1px solid var(--rule); background:transparent; color:var(--ink); }
    .unlock button { width:100%; margin-top:10px; }
    .unlock button:disabled { opacity:.6; cursor:wait; }
    #err { margin:10px 0 0; min-height:1.5em; font-family:var(--sans); font-size:14px; color:var(--accent); }
  </style>
</head>
<body>
  <header class="site-header">
    <div class="wrap">
      <a class="site-title" href="/" aria-label="vcent.in, home"><span class="wordmark" data-wordmark>vcent.in</span></a>
      <nav class="site-nav" aria-label="Main">
        <a href="/writing/">Writing</a>
        <a href="/music-reviews/">Music Reviews</a>
        <a href="/photography/">Photography</a>
        <a href="/projects/">Side projects</a>
        <a href="/work/" aria-current="page">Work</a>
      </nav>
    </div>
  </header>
  <main>
    <div class="wrap">
      <header class="page-head">
        <div class="page-head-text">
          <h1>Work</h1>
        </div>
        <p class="intro">This page contains my professional work experience, body of work and references. To get access to this page, please reach out to me.</p>
      </header>
      <div class="page-body">
        <form id="f" class="unlock" autocomplete="off">
          <p>Already have the password?</p>
          <input id="pw" type="password" placeholder="Password" aria-label="Password" required>
          <button class="button" id="go" type="submit">Unlock</button>
          <div id="err" role="alert"></div>
        </form>
        <div class="reach">
          <p>Don’t have one yet?</p>
          <a class="button" href="https://www.linkedin.com/in/vincentjyrwa/" target="_blank" rel="noopener">Message me on LinkedIn</a>
          <p class="alt">Or email me at <a href="mailto:me@vcent.in">me@vcent.in</a></p>
        </div>
      </div>
    </div>
  </main>
${footer}
  <script>
    var D = ${JSON.stringify({ c: b64(ciphertext), i: b64(iv), p: { s: b64(salt), n: ITERATIONS, i: b64(pwIv), w: b64(pwWrapped) }, l: linkWraps })};
    function u8(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
    function u8url(s) { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return u8(s); }
    function aesKey(raw) { return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]); }
    function track(how, who) {
      // Best effort: PostHog loads asynchronously and survives document.write.
      var tries = 0;
      (function go() {
        if (window.posthog && window.posthog.capture) window.posthog.capture("work_unlocked", who ? { via: how, link: who } : { via: how });
        else if (++tries < 40) setTimeout(go, 250);
      })();
    }
    async function openWith(contentKey, how, who) {
      var plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: u8(D.i) }, await aesKey(contentKey), u8(D.c));
      document.open(); document.write(new TextDecoder().decode(plain)); document.close();
      track(how, who);
    }
    document.getElementById("f").addEventListener("submit", async function (e) {
      e.preventDefault();
      var btn = document.getElementById("go"), err = document.getElementById("err");
      err.textContent = ""; btn.disabled = true; btn.textContent = "Unlocking…";
      try {
        var base = await crypto.subtle.importKey("raw", new TextEncoder().encode(document.getElementById("pw").value), "PBKDF2", false, ["deriveKey"]);
        var key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: u8(D.p.s), iterations: D.p.n, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
        var contentKey = await crypto.subtle.decrypt({ name: "AES-GCM", iv: u8(D.p.i) }, key, u8(D.p.w));
        await openWith(contentKey, "password");
      } catch (x) {
        err.textContent = "Wrong password."; btn.disabled = false; btn.textContent = "Unlock";
      }
    });
    (async function () {
      var link = window.__workLink;
      if (!link || !link.k) return;
      var lk;
      try { lk = await aesKey(u8url(link.k)); } catch (x) { lk = null; }
      if (lk) for (var j = 0; j < D.l.length; j++) {
        var contentKey;
        try { contentKey = await crypto.subtle.decrypt({ name: "AES-GCM", iv: u8(D.l[j].i) }, lk, u8(D.l[j].w)); } catch (x) { continue; }
        await openWith(contentKey, "link", link.f);
        return;
      }
      document.getElementById("err").textContent = "This link no longer works. Please enter the password, or get in touch.";
    })();
  </script>
  <script src="/assets/js/wordmark.js" defer></script>
</body>
</html>{% endraw %}
`;

mkdirSync(join(root, "work"), { recursive: true });
writeFileSync(join(root, "work/index.html"), page);
console.log(`Wrote work/index.html (${(page.length / 1024).toFixed(0)} KB)`);
const names = Object.keys(links);
if (names.length) {
  console.log(`\nPrivate links (${names.length}):`);
  for (const n of names) console.log(`  ${n}: ${SITE}/work/#k=${links[n]}&for=${n}`);
}
