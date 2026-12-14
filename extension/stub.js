// Lightweight content script. On known ATS hosts it answers pings and shows the on-page "Fairplane"
// button when a form appears. On other https sites (company career pages) it stays silent unless the
// URL or title looks like a job page and the form passes a stricter application check. The full
// engine (content.js) loads only when needed.
(() => {
  if (window.__jobAutofillStub) return;
  const ATS = /(^|\.)(greenhouse\.io|lever\.co|ashbyhq\.com|rippling\.com|myworkdayjobs\.com|myworkdaysite\.com|workday\.com|icims\.com|successfactors\.(com|eu)|taleo\.net|oraclecloud\.com|smartrecruiters\.com|jobvite\.com|workable\.com|bamboohr\.com|breezy\.hr|applytojob\.com|paylocity\.com|dayforcehcm\.com|eightfold\.ai|joinhandshake\.com)$/i;
  const KNOWN = ATS.test(location.hostname) || location.hostname === "127.0.0.1";
  const JOBISH = /career|job|apply|applicat|position|opening|recruit|talent|hiring|vacanc|internship/i;
  if (!KNOWN && !JOBISH.test(location.href + " " + document.title)) return;
  window.__jobAutofillStub = true;
  // False once the extension is reloaded or updated: this copy of the script can no longer reach it.
  // After the extension reloads, this copy keeps running on the page but chrome.runtime is gone, and
  // sendMessage throws instead of returning a rejected promise. send() turns that into a rejection so
  // every caller's .catch() handles it.
  const send = (msg) => { try { return chrome.runtime.sendMessage(msg); } catch (e) { return Promise.reject(e); } };
  const extAlive = () => { try { return !!(typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id); } catch (e) { return false; } };
  if (!extAlive()) return;
  if (document.contentType && !/html/i.test(document.contentType)) return;
  // UI left by a previous copy of the extension (before an update) can't work any more. Hide and rename it too,
  // because the old copy's watcher may re-append it.
  if (!window.__jobAutofill) for (const id of ["job-autofill-pill", "job-autofill-panel", "job-autofill-launcher"]) { const n = document.getElementById(id); if (n) { n.id = id + "-stale"; n.style.setProperty("display", "none", "important"); n.remove(); } }
  const VERSION = (() => { try { return chrome.runtime && chrome.runtime.getManifest ? chrome.runtime.getManifest().version : ""; } catch (e) { return ""; } })();
  const isTop = window === top;
  // Counts controls inside open shadow roots too (SmartRecruiters' form is all web components).
  const deep = (root, sel) => { const out = [...root.querySelectorAll(sel)]; for (const n of root.querySelectorAll("*")) if (n.shadowRoot && !/^job-autofill/.test(n.id)) out.push(...deep(n.shadowRoot, sel)); return out; };
  const fields = () => deep(document, "input:not([type=hidden]):not([type=search]):not([type=submit]):not([type=button]), select, textarea");
  // Off-ATS pages need more than three inputs: an email field plus a resume upload or "apply / application" wording.
  const looksLikeApplication = () => {
    if (fields().length < 4 || !document.querySelector("input[type=email], input[name*=email i], input[id*=email i], input[autocomplete=email]")) return false;
    const file = [...document.querySelectorAll("input[type=file]")].some((f) => /resume|cv|curriculum/i.test((f.closest("label, fieldset, div") || f).textContent + f.name + f.id + (f.getAttribute("aria-label") || "")));
    const words = /submit (your |my )?application|apply (now|for this)|application form|resume|curriculum vitae/i.test((document.querySelector("form") || document.body || {}).innerText || "");
    return file || words;
  };
  // A job board's own search page (keyword box plus filter dropdowns) is not an application.
  const isJobSearch = () => deep(document, "input").some((e) => e.offsetParent && (e.type === "search" || /search (for )?(jobs|positions|openings|roles)|keyword/i.test((e.placeholder || "") + " " + (e.getAttribute("aria-label") || "")))) && !deep(document, "input[type=email], input[type=tel], input[type=file]").length;
  const hasForm = () => KNOWN ? fields().length >= 3 && !isJobSearch() : looksLikeApplication();
  const isLogin = () => [...document.querySelectorAll("input[type=password]")].some((e) => e.offsetParent);

  async function engine() {
    if (window.__jobAutofill) return window.__jobAutofill;
    const r = await send({ type: "inject" });
    if (!r || r.error || !window.__jobAutofill) throw new Error("engine load failed: " + ((r && r.error) || "unknown"));
    return window.__jobAutofill;
  }

  // Page trigger for browser-automation tools: answer pings here; load the engine for run / verify.
  // Off unless the user turns on "Allow automation" in Settings: any script on a page can post these messages,
  // and a run's reply carries the filled values.
  window.addEventListener("message", async (e) => {
    const d = e.data;
    if (!d || typeof d !== "object" || !d.__jobAutofill || d.__jobAutofill === "result" || d.__jobAutofill === "pong") return;
    if (e.source !== window && e.source !== window.parent) return;
    if (!extAlive()) return;
    const { pageTrigger } = await chrome.storage.local.get({ pageTrigger: false }).catch(() => ({ pageTrigger: false }));
    if (!pageTrigger) return;
    if (window.__jobAutofill) return window.__jobAutofill.handlePage(e);
    if (d.__jobAutofill === "ping") return (e.source || window).postMessage({ __jobAutofill: "pong", id: d.id, version: VERSION, hasForm: hasForm(), frame: isTop ? "top" : "iframe" }, "*");
    if (d.__jobAutofill === "run" || d.__jobAutofill === "verify")
      engine().then((api) => api.handlePage(e), (err) => (e.source || window).postMessage({ __jobAutofill: "result", id: d.id, error: String(err) }, "*"));
  });

  // UI font (IBM Plex, OFL): loaded from bytes so pages can't read extension files and font-src CSP doesn't apply.
  const loadFont = () => window.__jaFont || (window.__jaFont = send({ type: "font" }).then((r) => {
    if (!r || !r.b64 || [...document.fonts].some((f) => f.family.replace(/"/g, "") === "Fairplane Plex")) return;
    const bytes = (b64) => { const b = atob(b64); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
    const faces = [new FontFace("Fairplane Plex", bytes(r.b64), { weight: "100 700" })];
    if (r.mono) faces.push(new FontFace("Fairplane Plex Mono", bytes(r.mono), { weight: "500 700" }));
    return Promise.all(faces.map((ff) => ff.load().then(() => document.fonts.add(ff))));
  }).catch(() => {}));

  // Theme follows the page, not the OS: ATS pages are almost always light, and dark glass over white reads as a black slab.
  const pageIsDark = () => {
    for (const el of [document.body, document.documentElement]) {
      if (!el) continue;
      const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
      if (m && (m[3] === undefined || +m[3] > 0.5)) return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2] < 128;
    }
    return false;
  };
  // Sit above reCAPTCHA's bottom-right badge when the page has one.
  const bottomOffset = () => { const b = document.querySelector(".grecaptcha-badge"); return b && b.getBoundingClientRect().width > 0 && getComputedStyle(b).visibility !== "hidden" ? 90 : 16; };
  // Keep an injected node on the page: React/Remix hydration on some ATS pages removes foreign nodes under <html>.
  const keepAttached = (node, alive) => {
    let t = null;
    const mo = new MutationObserver(() => { if (t) return; t = setTimeout(() => { t = null; if (!extAlive()) { node.remove(); return mo.disconnect(); } if (!alive()) return mo.disconnect(); if (!node.isConnected) document.documentElement.appendChild(node); }, 50); });
    mo.observe(document.documentElement, { childList: true, subtree: true });
    return mo;
  };

  let THEME = "auto";
  chrome.storage.onChanged.addListener((c, area) => {
    if (area !== "local" || !c.theme || !pill) return;
    THEME = c.theme.newValue || "auto";
    const b = pill && pill.shadowRoot && pill.shadowRoot.querySelector(".b"); if (b) b.classList.toggle("dark", THEME === "dark" || (THEME === "auto" && pageIsDark()));
  });
  // On-page button: one click fills the form. Hidden on login pages, tiny iframes, and once the panel is up.
  let pill = null, shown = false, dismissed = false, ON = false;
  // Multi-page application systems: when the previous page of this application was filled in this tab,
  // fill the next page as soon as its form appears. Single-page boards (Greenhouse, Lever...) don't need this.
  const MULTI = /myworkdayjobs|myworkdaysite|workday\.com|icims|taleo|successfactors|oraclecloud|dayforcehcm|paylocity|eightfold/i;
  let autoTried = false;
  async function autoContinue() {
    if (autoTried || !isTop || !MULTI.test(location.hostname)) return; autoTried = true;
    const s = await send({ type: "session-check", host: location.hostname }).catch(() => null);
    if (!s) return;
    try { await (await engine()).run({ variant: s.variant }); } catch (e) {}
  }
  // The panel hides this button while it is open and shows it again when closed.
  window.__jobAutofillPill = { show: () => { if (ON) showPill(); }, hide: (animate) => { if (!pill) return; const p = pill; pill = null; const b = p.shadowRoot && p.shadowRoot.querySelector(".b"); if (animate && b && !matchMedia("(prefers-reduced-motion: reduce)").matches) { b.classList.add("out"); setTimeout(() => p.remove(), 180); } else p.remove(); } };
  function showPill() {
    if (pill || dismissed || document.getElementById("job-autofill-panel") || innerWidth < 360 || innerHeight < 300 || isLogin() || !hasForm()) return;
    shown = true;
    autoContinue();
    pill = document.createElement("div"); pill.id = "job-autofill-pill";
    const sh = pill.attachShadow({ mode: "open" });
    sh.innerHTML = `<style>
      :host{all:initial}
      .b{--paper:#fcfaf5;--ink:#16130f;--ink2:rgba(22,19,15,.66);--rule:rgba(22,19,15,.22);--hover:rgba(22,19,15,.06);--sh:drop-shadow(0 0 .6px rgba(60,40,10,.55)) drop-shadow(0 10px 14px rgba(60,40,10,.2));
        position:fixed;right:16px;bottom:var(--ja-bottom,16px);z-index:2147483646;touch-action:none;color:var(--ink);filter:var(--sh);
        font:600 13.5px/1 "Fairplane Plex",-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;-webkit-font-smoothing:antialiased;animation:in .4s cubic-bezier(.22,1,.36,1)}
      .tk{display:flex;align-items:stretch;height:44px;border-radius:12px;background:var(--paper);overflow:hidden;
        --notch:radial-gradient(circle at calc(100% - 38px) 0,transparent 5px,#000 5.5px) top/100% 51% no-repeat,radial-gradient(circle at calc(100% - 38px) 100%,transparent 5px,#000 5.5px) bottom/100% 51% no-repeat;-webkit-mask:var(--notch);mask:var(--notch)}
      .b.dark{--paper:#24211c;--ink:#f3f0ea;--ink2:rgba(243,240,234,.72);--rule:rgba(255,255,255,.22);--hover:rgba(255,255,255,.07);--sh:drop-shadow(0 0 .6px rgba(255,255,255,.35)) drop-shadow(0 10px 14px rgba(0,0,0,.45))}
      @keyframes in{from{opacity:0;transform:translateY(8px) scale(.98)}}
      .b.out{opacity:0;transform:translateY(8px) scale(.96);transition:opacity .18s,transform .18s cubic-bezier(.22,1,.36,1)}
      button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer;display:flex;align-items:center;transition:background .2s}
      button:hover{background:var(--hover)}
      .go{gap:10px;padding:0 12px 0 0;cursor:grab}
      .go i{align-self:stretch;display:grid;place-items:center;width:40px;background:#ffc24d;color:#16130f;border-right:1px solid rgba(22,19,15,.18)}
      .go svg{width:17px;height:17px;transform:rotate(45deg)}
      .go .t{letter-spacing:-.01em}
      .k{margin-left:2px;font:600 11px/1 "Fairplane Plex Mono",ui-monospace,Menlo,monospace;letter-spacing:.06em;color:var(--ink2)}
      .x{justify-content:center;width:38px;border-left:1.5px dashed var(--rule);color:var(--ink2);font-size:16px}.x:hover{color:var(--ink)}
      button:focus-visible{outline:2px solid var(--ink);outline-offset:-4px;border-radius:8px}
      @media (prefers-reduced-motion:reduce){.b{animation:none}}</style>
      <div class="b${THEME === "dark" || (THEME === "auto" && pageIsDark()) ? " dark" : ""}"><div class="tk"><button class="go" title="Fill this form (⌥⇧F)"><i><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5Z"/></svg></i><span class="t">Fill form</span><span class="k">⌥⇧F</span></button><button class="x" title="Hide on this page" aria-label="Hide the Fill form button">×</button></div></div>`;
    const xBtn = sh.querySelector(".x"), go = sh.querySelector(".go");
    if (!xBtn || !go) { pill = null; return; }
    xBtn.onclick = () => { dismissed = true; pill.remove(); pill = null; };
    const node = pill; keepAttached(node, () => pill === node && !document.getElementById("job-autofill-panel"));
    go.onclick = async () => {
      const label = go.querySelector(".t");
      if (!extAlive()) { if (label) label.textContent = "Extension updated. Reload the page."; return; }
      if (label) label.textContent = "Filling…"; go.disabled = true;
      try { await (await engine()).run({ variant: "auto" }); } catch (err) {
        if (!extAlive() || /context invalidated/i.test(String(err))) { if (label) label.textContent = "Extension updated. Reload the page."; return; }
        if (label) label.textContent = /set up your profile/i.test(String(err)) ? "Set up your profile first" : "Fill failed. Click the toolbar icon.";
        go.disabled = false; console.warn("[job-autofill]", err); return;
      }
      if (pill) { pill.remove(); pill = null; }
    };
    pill.style.setProperty("--ja-bottom", bottomOffset() + "px");
    document.documentElement.appendChild(pill);
    // Drag it to any of six spots; the panel opens in the same spot.
    const P = window.__jaPlace, box = sh.querySelector(".b");
    if (P && box) { P.track(box, bottomOffset()); P.draggable(box, go, sh, bottomOffset()); go.title = "Fill this form (⌥⇧F). Drag to move."; }
    loadFont();
  }
  chrome.storage.local.get({ showPill: true, pillEverywhere: true, theme: "auto" }).then(({ showPill: on, pillEverywhere, theme }) => {
    THEME = theme;
    if (!on || (!KNOWN && !pillEverywhere)) return;
    ON = true;
    showPill();
    if (shown) return;
    // Single-page apps (Workday, Ashby) render the form late: watch for it, throttled, for up to 60 s.
    let t = null;
    const mo = new MutationObserver(() => { if (t) return; t = setTimeout(() => { t = null; if (!extAlive()) return mo.disconnect(); showPill(); if (shown) mo.disconnect(); }, 500); });
    mo.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(() => mo.disconnect(), 60000);
  }, () => {});
  // Job postings on supported job sites: ask the extension to note the posting's details (pay, location, dates),
  // so they go with the application when it's filled, which is often on a page that doesn't show them.
  // Known job sites only; top frame, plus Greenhouse's embedded board frame. Read locally; nothing is sent anywhere.
  if (KNOWN && (isTop || /(^|\.)greenhouse\.io$/i.test(location.hostname))) {
    let last = "", iv = null;
    const scan = (again) => { if (!extAlive()) return clearInterval(iv); const u = location.href.split("#")[0]; if ((u === last && !again) || isLogin()) return; last = u; send({ type: "post-scan" }).catch(() => {}); };
    // Sites that render late (Workday, Ashby) get a second look; it only adds details the first one missed.
    setTimeout(() => scan(), 2500); setTimeout(() => scan(true), 8000);
    // Single-page sites change the job without a page load: rescan when the address changes.
    iv = setInterval(() => { if (location.href.split("#")[0] !== last) setTimeout(() => scan(), 2000); }, 1500);
    setTimeout(() => clearInterval(iv), 30 * 60e3);
  }
})();
