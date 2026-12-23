// Unlocks /work/ with the password or a private link (see scripts/build-work.mjs).
// Runs each time the page is shown; the unlocked page is kept in memory until the tab is closed or reloaded.
(function () {
  var form = document.getElementById("work-form");
  if (!form) return;
  var box = form.closest(".page"), input = form.querySelector("input"), btn = form.querySelector("button"), err = form.querySelector("[role=alert]");
  if (window.__workPage) return show(window.__workPage);

  var D = JSON.parse(document.getElementById("work-data").textContent);
  function u8(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function u8url(s) { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return u8(s); }
  function aesKey(raw) { return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]); }
  function open(key, box) { return crypto.subtle.decrypt({ name: "AES-GCM", iv: u8(box.i) }, key, u8(box.c || box.w)); }

  // The decrypted file is a whole page: show its styles, its <main> and its own scripts inside the site's layout.
  function show(html) {
    window.__workPage = html;
    var d = new DOMParser().parseFromString(html, "text/html");
    box.replaceChildren();
    d.querySelectorAll("head style").forEach(function (s) { box.append(document.importNode(s, true)); });
    box.append.apply(box, Array.from(document.importNode(d.querySelector("main"), true).childNodes));
    d.querySelectorAll("body script:not([src])").forEach(function (s) {
      var n = document.createElement("script"); n.textContent = s.textContent; box.append(n);
    });
    var scroller = box.parentNode; if (scroller) scroller.scrollTop = 0;
  }
  function track(how, who) {
    var tries = 0; // PostHog loads on its own time
    (function go() {
      if (window.posthog && window.posthog.capture) window.posthog.capture("work_unlocked", who ? { via: how, link: who } : { via: how });
      else if (++tries < 40) setTimeout(go, 250);
    })();
  }
  async function finish(plain, how, who) { show(new TextDecoder().decode(plain)); track(how, who); }

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    err.textContent = ""; btn.disabled = true; btn.textContent = "Unlocking…";
    var plain = null;
    try {
      var p = D.p || D; // older builds encrypt the page with the password itself; newer ones wrap a page key
      var base = await crypto.subtle.importKey("raw", new TextEncoder().encode(input.value), "PBKDF2", false, ["deriveKey"]);
      var key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: u8(p.s), iterations: p.n, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
      plain = await open(key, p);
      if (D.p) plain = await open(await aesKey(plain), D);
    } catch (x) { plain = null; }
    if (plain) return finish(plain, "password");
    err.textContent = "Wrong password."; btn.disabled = false; btn.textContent = "Unlock";
  });

  (async function () {
    var link = window.__workLink;
    if (!link || !link.k) return;
    window.__workLink = null;
    var lk = null, list = D.l || [];
    try { lk = await aesKey(u8url(link.k)); } catch (x) {}
    if (lk) for (var j = 0; j < list.length; j++) {
      var contentKey;
      try { contentKey = await open(lk, list[j]); } catch (x) { continue; }
      return finish(await open(await aesKey(contentKey), D), "link", link.f);
    }
    err.textContent = "This link no longer works. Please enter the password, or get in touch.";
  })();
})();
