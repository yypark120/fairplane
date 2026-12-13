const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
// Plain-language routing reason (the engine's reason string carries raw verb scores).
const why = (r) => /manual/.test(r || "") ? "you picked it" : /posting/.test(r || "") ? "the posting's wording" : /title/.test(r || "") ? "the job title" : "the default";
(async () => {
  $("ver").textContent = chrome.runtime.getManifest().version;
  $("x").onclick = () => window.close();
  document.querySelectorAll(".la").forEach((b) => (b.onclick = () => { chrome.tabs.create({ url: chrome.runtime.getURL("apps.html") + b.dataset.h }); window.close(); }));
  const cfg = await chrome.runtime.sendMessage({ type: "config" }).catch(() => null);
  const profile = (cfg && cfg.profile) || { resume: { variants: {}, default: "" } };
  const variants = (profile.resume && profile.resume.variants) || {};
  const label = (v) => (variants[v] && variants[v].label) || v;
  $("v").innerHTML = `<option value="auto">Auto</option>` + Object.keys(variants).map((v) => `<option value="${esc(v)}">${esc(label(v))}</option>`).join("");
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  let detected = null;

  // Last report for this tab, with live progress from the page panel.
  const showReport = (r) => {
    if (!r) return;
    const live = r.live || { done: r.filled.length, total: r.filled.length + r.unfilled.length, left: r.unfilled.map((u) => u.q.slice(0, 60)) };
    const pct = live.total ? Math.round((100 * live.done) / live.total) : 100;
    $("out").hidden = false;
    $("out").innerHTML = `<div><b class="n">${live.done}/${live.total}</b> done · ${esc(label(r.variant))}</div><div class="bar"><i style="width:${pct}%"></i></div>` +
      (live.left.length ? `<div class="mut">Still needs you:</div><ul>${live.left.slice(0, 8).map((q) => `<li>${esc(q)}</li>`).join("")}${live.left.length > 8 ? `<li class="mut">+${live.left.length - 8} more</li>` : ""}</ul>` : `<div class="mut">All filled. Read it over, then send it yourself.</div>`);
  };
  const k = tab && tab.id != null ? "report_" + tab.id : null;
  if (k) showReport((await chrome.storage.session.get(k))[k]);

  if (!tab || tab.id == null) {
    $("det").innerHTML = `<span class="mut">Formerly can't read this page. Browser pages and the Web Store are off limits.</span>`;
  } else try {
    const d = await chrome.runtime.sendMessage({ type: "popup-detect", tabId: tab.id });
    if (d && !d.error && d.variant) {
      detected = d.variant;
      $("det").innerHTML = `<div class="t" title="${esc(d.title)}">${esc(d.title || "(no title found)")}</div><div class="mut" style="margin-top:4px"><span class="stamp">${esc(d.ats === "generic" ? "Form" : d.ats[0].toUpperCase() + d.ats.slice(1))}</span> Resume picked by ${esc(why(d.reason))}</div>`;
      $("v").options[0].textContent = `Auto → ${label(d.variant)}`;
    } else $("det").innerHTML = `<span class="mut">No application form on this page yet. Fill form still tries the usual fields.</span>`;
  } catch (e) { $("det").innerHTML = `<span class="mut">Formerly can't read this page. Browser pages and the Web Store are off limits.</span>`; }

  $("pv").onclick = () => {
    const v = $("v").value === "auto" ? detected || (profile.resume && profile.resume.default) : $("v").value;
    if (variants[v] && variants[v].file) chrome.tabs.create({ url: chrome.runtime.getURL(variants[v].file) });
    else chrome.tabs.create({ url: chrome.runtime.getURL("apps.html#profile") });
  };
  // A newer version on GitHub (copies installed from the release zip only; the Web Store updates by itself).
  const update = await chrome.runtime.sendMessage({ type: "check-updates" }).catch(() => null);
  if (update && update.status === "available") {
    $("upd").hidden = false;
    $("upd").innerHTML = `Version ${esc(update.latest)} is out · <a href="https://github.com/yypark120/formerly#updating" target="_blank" rel="noopener">How to update</a>`;
  }

  $("go").onclick = async () => {
    if (!tab || tab.id == null) { $("out").hidden = false; $("out").textContent = "No form found in this tab."; return; }
    $("go").disabled = true; $("go").firstChild.textContent = "Filling…";
    const r = await chrome.runtime.sendMessage({ type: "popup-fill", tabId: tab.id, variant: $("v").value }).catch((e) => ({ error: String(e) }));
    $("go").disabled = false; $("go").firstChild.textContent = "Fill form again";
    if (!r) { $("out").hidden = false; $("out").textContent = "No form found in this tab."; return; }
    if (r.error) { $("out").hidden = false; $("out").textContent = "Error: " + r.error; return; }
    showReport(r);
    window.close(); // the on-page panel takes over
  };
})();
