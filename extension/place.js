// Where the on-page button and panel sit: one of six spots (top, middle or bottom, on the left or right).
// Dragging either one shows the six spots; it drops into the nearest. Arrow keys on the focused handle move it too. Shared by stub.js and content.js,
// and saved so every page uses the same spot.
(() => {
  if (window.__jaPlace) return;
  const M = 16, KEY = "panelPos";
  let pos = { side: "right", v: "bottom" };
  const live = new Set(); // { el, bottom } to re-place when the spot changes
  const valid = (p) => p && (p.side === "left" || p.side === "right") && ["top", "middle", "bottom"].includes(p.v);

  // Top-left corner of an element of size w×h in spot p. `bottom` lifts bottom spots (reCAPTCHA's badge).
  const corner = (p, w, h, bottom = M) => ({
    x: p.side === "left" ? M : innerWidth - M - w,
    y: p.v === "top" ? M : p.v === "bottom" ? innerHeight - bottom - h : Math.max(M, (innerHeight - h) / 2),
  });
  function apply(el, bottom = M) {
    if (!el) return;
    el.style.left = pos.side === "left" ? M + "px" : "auto";
    el.style.right = pos.side === "right" ? M + "px" : "auto";
    if (pos.v === "bottom") { el.style.top = "auto"; el.style.bottom = bottom + "px"; }
    else { el.style.bottom = "auto"; el.style.top = corner(pos, 0, el.offsetHeight || 48, bottom).y + "px"; }
  }
  function track(el, bottom = M) { const r = { el, bottom }; live.add(r); apply(el, bottom); return () => live.delete(r); }
  const reapply = () => { for (const r of live) if (r.el.isConnected) apply(r.el, r.bottom); else live.delete(r); };
  addEventListener("resize", () => { if (pos.v === "middle") reapply(); });

  try {
    chrome.storage.local.get({ [KEY]: null }).then((o) => { if (valid(o[KEY])) { pos = o[KEY]; reapply(); } }, () => {});
    chrome.storage.onChanged.addListener((c, area) => { if (area === "local" && c[KEY] && valid(c[KEY].newValue)) { pos = c[KEY].newValue; reapply(); } });
  } catch (e) {}

  const SPOTS = ["top", "middle", "bottom"].flatMap((v) => ["left", "right"].map((side) => ({ side, v })));
  // Drag `el` by `handle`. Controls inside the handle still work; a press that moves less than 5px is a click.
  function draggable(el, handle, root, bottom = M) {
    let start = null, dragging = false, slots = null, best = null, off = null;
    const NO = "button,select,input,textarea,a,label,summary";
    // Keyboard: with the handle focused, the arrow keys move it to the next spot over (Up/Down, Left/Right).
    if (!handle.matches("button,a,input,select,textarea,[tabindex]")) handle.tabIndex = 0;
    const hint = "Arrow keys move it to another spot";
    handle.title = handle.title ? `${handle.title}. ${hint}` : hint;
    handle.addEventListener("keydown", (e) => {
      if (e.target !== handle || e.altKey || e.ctrlKey || e.metaKey) return;
      const V = ["top", "middle", "bottom"], vi = V.indexOf(pos.v);
      const next = e.key === "ArrowUp" ? { ...pos, v: V[Math.max(0, vi - 1)] } : e.key === "ArrowDown" ? { ...pos, v: V[Math.min(2, vi + 1)] }
        : e.key === "ArrowLeft" ? { ...pos, side: "left" } : e.key === "ArrowRight" ? { ...pos, side: "right" } : null;
      if (!next) return;
      e.preventDefault(); e.stopPropagation();
      if (next.side === pos.side && next.v === pos.v) return;
      pos = next;
      try { chrome.storage.local.set({ [KEY]: pos }); } catch (err) {}
      reapply(); apply(el, bottom);
    });
    handle.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || (handle !== e.target.closest(NO) && e.target.closest(NO))) return;
      start = { x: e.clientX, y: e.clientY }; dragging = false;
    });
    addEventListener("pointermove", (e) => {
      if (!start) return;
      if (!dragging) {
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5) return;
        dragging = true;
        const r = el.getBoundingClientRect();
        off = { x: start.x - r.left, y: start.y - r.top, w: r.width, h: r.height };
        el.style.transition = "none"; el.style.right = "auto"; el.style.bottom = "auto";
        const radius = getComputedStyle(el).borderRadius;
        slots = document.createElement("div");
        slots.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483645";
        slots.innerHTML = SPOTS.map((p) => { const c = corner(p, off.w, off.h, bottom); return `<i style="position:fixed;left:${c.x}px;top:${c.y}px;width:${off.w}px;height:${off.h}px;border-radius:${radius};border:2px dashed rgba(245,165,36,.75);background:rgba(245,165,36,.08);box-sizing:border-box;transition:background .15s"></i>`; }).join("");
        root.appendChild(slots);
      }
      e.preventDefault();
      const x = e.clientX - off.x, y = e.clientY - off.y;
      el.style.left = x + "px"; el.style.top = y + "px";
      let d = Infinity;
      SPOTS.forEach((p, i) => { const c = corner(p, off.w, off.h, bottom); const k = Math.hypot(c.x - x, c.y - y); if (k < d) { d = k; best = p; } slots.children[i].style.background = "rgba(245,165,36,.08)"; slots.children[i].style.borderStyle = "dashed"; });
      const i = SPOTS.indexOf(best); slots.children[i].style.background = "rgba(245,165,36,.3)"; slots.children[i].style.borderStyle = "solid";
    }, { passive: false });
    addEventListener("pointerup", () => {
      if (!start) return;
      start = null;
      if (!dragging) return;
      if (slots) slots.remove(); slots = null;
      el.style.transition = "";
      // Swallow the click that ends a drag, so dropping the button doesn't also fill the form.
      const swallow = (e) => { e.stopImmediatePropagation(); e.preventDefault(); };
      handle.addEventListener("click", swallow, true);
      setTimeout(() => handle.removeEventListener("click", swallow, true), 80);
      setTimeout(() => { dragging = false; }, 0);
      pos = best || pos;
      try { chrome.storage.local.set({ [KEY]: pos }); } catch (e) {}
      reapply(); apply(el, bottom);
    });
  }
  window.__jaPlace = { apply, track, draggable, get: () => pos };
})();
