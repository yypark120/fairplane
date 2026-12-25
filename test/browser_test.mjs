// End-to-end checks in headless Chromium with the extension loaded: setup on install, the Fill form button,
// the panel, resume attach, the applications log and the extension pages. Run: npm run test:browser
import { launch, seed, demoState, storage, FORM_URL, ROOT } from "./lib.mjs";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AsyncLocalStorage } from "node:async_hooks";

let failed = 0;
const buffer = new AsyncLocalStorage();
const print = (line) => { const lines = buffer.getStore(); if (lines) lines.push(line); else console.log(line); };
const check = (ok, name, detail = "") => { print(`${ok ? "pass" : "FAIL"}  ${name}${ok || !detail ? "" : "  (" + detail + ")"}`); if (!ok) failed++; };
// Runs independent tasks at the same time, then prints each one's results together, in the order given.
async function together(tasks) {
  const lines = tasks.map(() => []);
  const results = await Promise.allSettled(tasks.map((task, i) => buffer.run(lines[i], task)));
  lines.flat().forEach(print);
  const bad = results.find((r) => r.status === "rejected");
  if (bad) throw bad.reason;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// profile.json in the extension folder is optional, so a failed fetch of it is expected.
const OPTIONAL = /\/profile\.json$/;
const errorsOf = (page) => {
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  page.on("console", (m) => m.type() === "error" && !/^Failed to load resource/.test(m.text()) && errs.push(m.text()));
  page.on("requestfailed", (r) => !OPTIONAL.test(r.url()) && errs.push("failed to load " + r.url()));
  return errs;
};
const attached = (page, sel) => page.waitForSelector(sel, { state: "attached", timeout: 10000 }).then(() => true, () => false);
// Poll until fn() is truthy; false on timeout, so the check after it reports the failure.
const until = async (fn, ms = 10000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(100)) if (await fn()) return true; return false; };
// Text of one element in the panel. The whole shadow root's textContent also holds the stylesheet.
const inPanel = (page, sel) => page.evaluate((s) => document.getElementById("job-autofill-panel")?.shadowRoot?.querySelector(s)?.textContent || "", sel);
const values = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("input, select")].map((e) => [e.name, e.type === "file" ? (e.files[0] || {}).name || "" : e.value])));

async function mainBrowser() {
const b = await launch();
try {
  // 1. First install opens the setup screen.
  let setupTab = false;
  for (let i = 0; i < 20 && !setupTab; i++) { setupTab = b.context.pages().some((p) => p.url().endsWith("apps.html#setup")); if (!setupTab) await wait(250); }
  check(setupTab, "setup opens on install");

  // 2. With no profile, the button refuses to fill and says why.
  let page = await b.context.newPage();
  let errs = errorsOf(page);
  await page.goto(FORM_URL);
  check(await attached(page, "#job-autofill-pill"), "Fill form button appears on an application page");
  await page.locator("#job-autofill-pill .go").click();
  await until(async () => /set up your profile/i.test(await page.evaluate(() => document.getElementById("job-autofill-pill")?.shadowRoot?.textContent || "")));
  const v0 = await values(page);
  check(!v0.first_name && !v0.email, "nothing is filled before setup", JSON.stringify(v0));
  check(await page.locator("#job-autofill-pill").count() === 1, "button stays when the fill can't run");
  await page.close();

  // 3. With a profile, one click fills the form, attaches a resume and opens the panel.
  await seed(b.sw, demoState());
  page = await b.context.newPage();
  errs = errorsOf(page);
  await page.goto(FORM_URL);
  await attached(page, "#job-autofill-pill");
  await page.locator("#job-autofill-pill .go").click();
  check(await attached(page, "#job-autofill-panel"), "panel opens after Fill form");
  const v = await values(page);
  const expect = { first_name: "Alex", last_name: "Example", email: "alex@example.com", phone: "(555) 010-0000", school: "Example University", auth: "Yes", sponsor: "No" };
  for (const [k, want] of Object.entries(expect)) check(v[k] === want, `fills ${k}`, `got ${JSON.stringify(v[k])}`);
  check(/\.pdf$/i.test(v.resume), "attaches a resume PDF", `got ${JSON.stringify(v.resume)}`);
  check(v.q1 === "", "leaves an unknown question blank");
  check(await page.locator("#job-autofill-pill").count() === 0, "button hides once the panel is up");
  const panel = await page.evaluate(() => document.getElementById("job-autofill-panel")?.shadowRoot?.textContent || "");
  check(/favorite programming language/i.test(panel), "panel lists the unanswered question");

  // 3b. A value the page sets itself (a resume parser, a script) is not saved as the user's answer.
  await page.evaluate(() => { const e = document.getElementById("q1"); e.value = "Parsed"; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); });
  await wait(2200);
  check(!((await storage(b.sw, "learned")).learned || []).some((x) => x.text === "Parsed"), "does not remember a value the page filled in");
  await page.evaluate(() => { document.getElementById("q1").value = ""; });

  // 4. Submitting logs the application with the answers sent.
  await page.fill("#q1", "Python");
  await page.click("#sub");
  let app = null;
  for (let i = 0; i < 20 && !(app && app.status === "submitted"); i++) { await wait(250); app = ((await storage(b.sw, "apps")).apps || [])[0]; }
  check(app && app.company === "Northwind Analytics" && app.title === "Data Analyst Intern", "logs company and job title", JSON.stringify(app && [app.company, app.title]));
  check(app && app.status === "submitted", "marks the application submitted", app && app.status);
  check(app && (app.answers || []).some((a) => a.a === "Python"), "keeps the answers sent");
  const learned = (await storage(b.sw, "learned")).learned || [];
  check(learned.some((x) => x.text === "Python" && /programming language/i.test(x.q)), "remembers an answer the user typed", JSON.stringify(learned.map((x) => x.text)));
  check(learned.length === 1, "remembers nothing Fairplane filled itself", JSON.stringify(learned.map((x) => x.text)));
  check(errs.length === 0, "no errors on the application page", errs.join(" | "));
  await page.close();

  // 5. A second visit warns about the earlier application.
  page = await b.context.newPage();
  await page.goto(FORM_URL);
  await attached(page, "#job-autofill-pill");
  await page.locator("#job-autofill-pill .go").click();
  await attached(page, "#job-autofill-panel");
  await until(async () => /already applied/i.test(await inPanel(page, ".dup:not([hidden])")));
  check(/already applied/i.test(await inPanel(page, ".dup:not([hidden])")), "warns before applying to the same job twice", await inPanel(page, ".dup:not([hidden])"));
  await page.close();

  // 6. The extension pages load without errors and show the log.
  page = await b.context.newPage();
  errs = errorsOf(page);
  await page.goto(b.extUrl("apps.html"));
  await attached(page, "#appList .item");
  const list = await page.textContent("#appList");
  check(/Data Analyst Intern/.test(list), "Applications tab lists the application");
  check(!/lib-analytics/.test(list) && /Data analytics/.test(list), "log shows the resume's name, not its id");
  for (const tab of ["profile", "answers", "settings"]) {
    const btn = page.locator(`nav button[data-tab="${tab}"], nav [data-tab="${tab}"]`).first();
    if (await btn.count()) { await btn.click(); await wait(200); }
  }
  check(errs.length === 0, "no errors on the extension page", errs.join(" | "));
  await page.goto(b.extUrl("popup.html")); await wait(500);
  check(errs.length === 0, "no errors in the toolbar menu", errs.join(" | "));

  // 7. Stages and results by resume.
  await page.goto(b.extUrl("apps.html")); await attached(page, "#appList .item");
  check(await page.locator("#stats").isHidden(), "results table stays hidden until something is heard back");
  await page.locator("#appList .item").first().click();
  await page.selectOption("#dStatus", "interview");
  await until(async () => ((await storage(b.sw, "apps")).apps || [])[0]?.status === "interview" && await page.locator("#stats").isVisible());
  const st = ((await storage(b.sw, "apps")).apps || [])[0];
  check(st && st.status === "interview", "an application can be moved to Interview", st && st.status);
  check(await page.locator("#stats").isVisible(), "results table appears once an application moves forward");
  const statsText = await page.textContent("#statsBody");
  // Two sent (the submitted one and the one just moved to Interview), one moved forward.
  check(/Data analytics\s*2\s*1\s*1\s*0\s*50%/.test(statsText), "results table counts by resume", statsText);
  check((await page.textContent("#overhead .sign[data-f=\"interview\"] b")).trim() === "1", "overhead sign counts interviews");
  await page.keyboard.press("Escape");

  // 8. Back up everything, wipe, restore.
  const nApps = ((await storage(b.sw, "apps")).apps || []).length;
  await page.click('nav [data-tab="settings"]');
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#backup")]);
  const backupPath = join(mkdtempSync(join(tmpdir(), "fairplane-backup-")), "backup.json");
  await dl.saveAs(backupPath);
  const backup = JSON.parse(readFileSync(backupPath, "utf8"));
  check(backup.fairplane_backup === 1 && backup.data.apps.length === nApps && backup.data.profileOverride && Object.keys(backup.data.resumeFiles || {}).length === 2, "backup holds the profile, resumes and log");
  await b.sw.evaluate(() => chrome.storage.local.clear());
  page.once("dialog", (d) => d.accept());
  await page.setInputFiles("#restoreFile", backupPath);
  await until(async () => ((await storage(b.sw, "apps")).apps || []).length === nApps);
  const after = await storage(b.sw, ["apps", "profileOverride", "resumeLib"]);
  check((after.apps || []).length === nApps && after.apps.some((a) => a.status === "interview") && after.profileOverride && (after.resumeLib || []).length === 2, "restore brings everything back");
  check(errs.length === 0, "no errors during stages, backup and restore", errs.join(" | "));
} finally {
  await b.close();
}
}

async function optionalAccessBrowser() {
// 9. The shipped manifest: all-sites access is optional, so nothing runs on other sites until it's granted.
const manifest = JSON.parse(readFileSync(join(ROOT, "extension/manifest.json"), "utf8"));
check(!manifest.host_permissions.includes("https://*/*") && (manifest.optional_host_permissions || []).includes("https://*/*"), "all-sites access is optional in the manifest");
check(manifest.content_scripts.every((c) => !c.matches.includes("https://*/*")), "no content script asks for all sites");
const b2 = await launch({ allSites: false });
try {
  await seed(b2.sw, demoState());
  let page = await b2.context.newPage();
  await page.goto(FORM_URL); await wait(1000);
  check(await page.locator("#job-autofill-pill").count() === 0, "no button on other sites before access is granted");
  const state = await b2.sw.evaluate(() => chrome.scripting.getRegisteredContentScripts());
  check(state.length === 0, "no career-site script registered before access is granted");
  await page.close();

  // 10. Real application forms from the major job sites (captured markup, scripts removed).
  const urls = JSON.parse(readFileSync(join(ROOT, "test/fixtures/ats/urls.json"), "utf8"));
  await together(Object.entries(urls).map(([ats, { url }]) => async () => {
    const body = readFileSync(join(ROOT, `test/fixtures/ats/${ats}.html`), "utf8");
    await b2.context.route(url, (r) => r.fulfill({ contentType: "text/html", body }));
    const page = await b2.context.newPage();
    const errs = errorsOf(page);
    await page.goto(url);
    const pill = await attached(page, "#job-autofill-pill");
    check(pill, `${ats}: Fill form button appears`);
    if (!pill) { await page.close(); return; }
    await page.locator("#job-autofill-pill .go").click();
    check(await attached(page, "#job-autofill-panel"), `${ats}: panel opens`);
    const vals = await page.evaluate(() => [...document.querySelectorAll("input, textarea")].map((e) => (e.type === "file" ? (e.files[0] ? "FILE:" + e.files[0].name : "") : e.value)));
    check(vals.some((v) => /Alex/.test(v)), `${ats}: fills the name`);
    check(vals.includes("alex@example.com"), `${ats}: fills the email`);
    check(vals.some((v) => /^FILE:.*\.pdf$/i.test(v)), `${ats}: attaches a resume`);
    const panel = await page.evaluate(() => document.getElementById("job-autofill-panel")?.shadowRoot?.textContent || "");
    check(await inPanel(page, ".tag") === ats, `${ats}: recognizes the job site`, await inPanel(page, ".tag"));
    if (ats === "ashby") {
      // Yes/No answers are typeless <button>s: they must be answered, and the form must not submit.
      check(/Requesting visa sponsorship\?\s*No/.test(panel), "ashby: answers the Yes/No sponsorship question", panel.slice(0, 300));
      check(/relocate to[^]*?Yes/.test(panel), "ashby: answers the Yes/No relocation question");
      check(await page.evaluate(() => [...document.querySelectorAll("button[data-option]")].every((x) => x.getAttribute("type") !== "submit")), "ashby: never turns a Yes/No button into a submit");
      check(/Still a student/.test(panel) && await page.evaluate(() => document.getElementById("_systemfield_education_history-isCurrent").checked), "ashby: ticks Still Student when the graduation year isn't listed");
      check(!/is not an option/.test(panel), "ashby: no leftover end-year gap once Still Student is ticked");
      check(page.url() === url, "ashby: the page did not submit or navigate");
    }
    check(errs.length === 0, `${ats}: no page errors`, errs.join(" | "));
    await page.close();
  }));

  // 11. Workday: four steps captured from a real application (selected values reset), plus the Next button rule.
  const WD = "https://micron.wd1.myworkdayjobs.com/en-US/External/job/Boise%2C-ID---Main-Site/Intern---Data-Science--SMAI_JR117444/apply/applyManually";
  const wdPage = async (body) => {
    const pg = await b2.context.newPage();
    await pg.route(WD, (r) => r.fulfill({ contentType: "text/html", body }));
    const errs = errorsOf(pg);
    await pg.goto(WD);
    if (!(await attached(pg, "#job-autofill-pill"))) return { pg, errs, ok: false };
    await pg.locator("#job-autofill-pill .go").click();
    await attached(pg, "#job-autofill-panel");
    return { pg, errs, ok: true };
  };
  const wdFix = (n) => readFileSync(join(ROOT, `test/fixtures/workday/${n}.html`), "utf8");
  const val = (pg, sel) => pg.evaluate((s) => { const e = document.querySelector(s); return e ? (e.type === "checkbox" ? e.checked : e.type === "file" ? (e.files[0] ? e.files[0].name : "") : e.value) : null; }, sel);
  const panelText = (pg) => pg.evaluate(() => document.getElementById("job-autofill-panel")?.shadowRoot?.textContent || "");
  const workdaySteps = [
  async () => {
    const { pg, errs, ok } = await wdPage(wdFix("my-information"));
    // GOOD TEST: this and the first-name check caught a later change that stopped Workday forms being detected.
    check(ok, "workday: Fill form button appears");
    check(await val(pg, "input[id$='legalName--firstName']") === "Alex", "workday: fills the legal first name");
    check(await val(pg, "input[id$='phoneNumber--extension']") === "", "workday: leaves the phone extension empty");
    check(await val(pg, "input[id$='--countryPhoneCode']") === "", "workday: leaves the country phone code search box alone");
    check(errs.length === 0, "workday: no page errors on My Information", errs.join(" | "));
    await pg.close();
  },
  async () => {
    const { pg } = await wdPage(wdFix("my-experience"));
    check(await val(pg, "input[id$='--jobTitle']") === "Data Analyst Intern", "workday: fills the work experience title");
    check(await val(pg, "input[id$='--location']") === "Springfield, IL", "workday: job location comes from the job, not the home address");
    check(await val(pg, "input[id$='--startDate-dateSectionYear-input']") === "2026" && await val(pg, "input[id$='--startDate-dateSectionMonth-input']") === "06", "workday: fills the start month and year");
    check(/\.pdf$/i.test(await val(pg, "input[data-automation-id=file-upload-input-ref]") || ""), "workday: attaches the resume");
    check(await val(pg, "input[name=linkedInAccount]") === "https://www.linkedin.com/in/example", "workday: fills the LinkedIn question");
    await pg.close();
  },
  async () => {
    const { pg } = await wdPage(wdFix("questions"));
    const t = await panelText(pg);
    check(/at least 18 years old/i.test(t) && !/Select One Required/.test(t), "workday: reads dropdown questions from their legend", t.slice(0, 200));
    await pg.close();
  },
  async () => {
    const { pg } = await wdPage(wdFix("self-identify"));
    const d = new Date();
    const date = [await val(pg, "input[id$='dateSignedOn-dateSectionMonth-input']"), await val(pg, "input[id$='dateSignedOn-dateSectionDay-input']"), await val(pg, "input[id$='dateSignedOn-dateSectionYear-input']")].join("/");
    check(date === [String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0"), d.getFullYear()].join("/"), "workday: signs the self-identification form with today's date", date);
    const boxes = await pg.evaluate(() => [...document.querySelectorAll("input[type=checkbox][id$='-disabilityStatus']")].map((e) => (e.checked ? "x" : "-") + (e.labels[0] ? e.labels[0].textContent.trim().slice(0, 12) : "")));
    // GOOD TEST: failed on a real bug (more than one box ticked).
    check(boxes.filter((b) => b.startsWith("x")).length === 1 && boxes.some((b) => /^xI do not wan/.test(b)), "workday: ticks only the matching box of a pick-one group", boxes.join(","));
    await pg.close();
  },
  // Vanguard (2026-12-25): the list has no plain "Bachelor's Degree", so the shortest "Bachelor of ..." won and picked Music.
  async () => {
    const degrees = ["Bachelor of Music", "B.A. - Bachelor of Arts", "Bachelor of Business Administration", "B.S. - Bachelor of Science", "Bachelor of Commerce"];
    const opts = (list) => "<option value=''>Select One</option>" + list.map((d) => `<option>${d}</option>`).join("");
    const body = `<!doctype html><html><body><h2>Intern - Example</h2><h3>My Experience</h3><label for="em">Email</label><input id="em" type="email">
      <label for="d1">Degree*</label><select id="d1">${opts(degrees)}</select>
      <label for="d2">Highest degree</label><select id="d2">${opts(["Bachelor of Music", "Bachelor of Science in Nursing"])}</select>
      <label for="src">How did you hear about us?*</label><select id="src">${opts(["LinkedIn", "Handshake", "Other"])}</select>
      <input type="checkbox" id="tc"><label for="tc">Yes, I have read and consent to the terms and conditions*</label>
      <input type="checkbox" id="pp"><label for="pp">I agree to the privacy policy</label></body></html>`;
    const { pg } = await wdPage(body);
    check(await val(pg, "#d1") === "B.S. - Bachelor of Science", "workday: picks the profile's own degree, not the shortest one", await val(pg, "#d1"));
    check(await val(pg, "#d2") === "", "workday: leaves the degree blank when only other degrees are listed", await val(pg, "#d2"));
    check(await val(pg, "#tc") === false, "workday: never ticks terms and conditions");
    check(await val(pg, "#pp") === true, "workday: still ticks the privacy policy box");
    check(/terms or AI statement/i.test(await panelText(pg)) || /terms and conditions/i.test(await panelText(pg)), "workday: lists the terms box as left for the user");
    await pg.close();
  },
  // Workday's search-and-pick lists: results arrive after a delay, a lone result is selected by itself, and clicking
  // a chosen option again removes it. The extension left field of study blank on Adobe, State Street and Samsung.
  ...[
    ["a lone result Workday selects itself", ["Management Information Science", "Nursing", "History"], "Management Information Science"],
    ["one of several results", ["Library and Information Science", "Information Science", "Nursing"], "Information Science"],
    ["a later choice when the first finds nothing", ["Data Science", "Nursing"], "Data Science"],
    ["nothing when no choice is listed", ["Nursing", "Music", "Information Security"], ""],
  ].map(([what, list, want]) => async () => {
    const prompt = (id, label, opts) => `<div data-automation-id="formField-${id}"><label for="${id}">${label}</label><div class="chips"></div>
      <input id="${id}" data-uxi-widget-type="selectinput" placeholder="Search" data-opts='${JSON.stringify(opts)}'></div>`;
    const body = `<!doctype html><html><body><h2>Intern - Example</h2><h3>My Experience</h3><label for="em">Email</label><input id="em" type="email">
      <h4>Education</h4><div role="group">${prompt("education-1--school", "School or University*", ["Example University", "Other University"])}
      <label for="education-1--degree">Degree*</label><select id="education-1--degree"><option value="">Select One</option><option>Bachelors</option></select>
      ${prompt("education-1--fieldOfStudy", "Field of Study", list)}</div>
      <script>
      for (const el of document.querySelectorAll("[data-opts]")) {
        const all = JSON.parse(el.dataset.opts), chips = el.parentElement.querySelector(".chips"), has = (t) => [...chips.children].find((c) => c.dataset.t === t);
        const single = /school/.test(el.id); // the school list takes one answer, and clicking it again keeps it
        const toggle = (t) => { const c = has(t); if (c) return single ? undefined : c.remove(); if (single) chips.textContent = ""; const d = document.createElement("div"); d.dataset.automationId = "selectedItem"; d.dataset.t = t; d.textContent = t; const x = document.createElement("span"); x.dataset.automationId = "DELETE_charm"; x.addEventListener("click", () => d.remove()); d.append(x); chips.append(d); };
        const close = () => document.querySelectorAll("[role=listbox]").forEach((l) => l.remove());
        el.addEventListener("keydown", (e) => {
          if (e.key === "Escape") return close();
          if (e.key !== "Enter") return;
          const q = el.value.toLowerCase();
          setTimeout(() => {
            close(); el.value = "";
            const hits = all.filter((t) => t.toLowerCase().includes(q));
            const lb = document.createElement("div"); lb.setAttribute("role", "listbox"); lb.dataset.automationId = "activeListContainer";
            for (const t of hits) { const o = document.createElement("div"); o.setAttribute("role", "option"); o.textContent = t; o.addEventListener("click", () => toggle(t)); lb.append(o); }
            if (!hits.length) lb.textContent = "No Items.";
            document.body.append(lb);
            if (hits.length === 1 && !has(hits[0])) toggle(hits[0]);
          }, 300);
        });
      }
      </script></body></html>`;
    const { pg, errs } = await wdPage(body);
    await wait(what.startsWith("nothing") ? 6000 : 2500);
    const chips = (id) => pg.evaluate((i) => [...document.getElementById(i).parentElement.querySelectorAll("[data-automation-id=selectedItem]")].map((c) => c.textContent).join("|"), id);
    check(await chips("education-1--fieldOfStudy") === want, `workday field of study: ${what}`, await chips("education-1--fieldOfStudy"));
    check(await chips("education-1--school") === "Example University", `workday school list: still picks the school (${what})`, await chips("education-1--school"));
    if (!want) check(/Field of study: no matching option/.test(await panelText(pg)), "workday field of study: a blank one is listed for the user");
    check(errs.length === 0, `workday field of study: no page errors (${what})`, errs.join(" | "));
    await pg.close();
  }),
  // Next button: pressed when nothing required is left, never when it says Submit.
  ...[["Save and Continue", true], ["Submit", false]].map(([label, want]) => async () => {
    // GOOD TEST: the Save and Continue check failed on a real bug.
    const body = `<!doctype html><html><body><h2>Intern - Example</h2><h3>My Information</h3><label for="fn">First Name*</label><input id="name--legalName--firstName" aria-required="true">
      <label for="ln">Last Name*</label><input id="name--legalName--lastName" aria-required="true">
      <label for="em">Email</label><input id="em" type="email"><button data-automation-id="pageFooterNextButton">${label}</button>
      <script>document.querySelector("button").addEventListener("click", () => { document.body.dataset.pressed = (+document.body.dataset.pressed || 0) + 1; });</script></body></html>`;
    const { pg } = await wdPage(body);
    // Wait for what auto-advance does next: press the button, or say it is leaving Submit alone.
    await until(async () => (want ? await pg.evaluate(() => !!document.body.dataset.pressed) : /last step/i.test(await inPanel(pg, ".msg"))));
    const pressed = await pg.evaluate(() => +document.body.dataset.pressed || 0);
    check(want ? pressed === 1 : pressed === 0 && /last step/i.test(await inPanel(pg, ".msg")), want ? "workday: presses Save and Continue once the step is filled" : "workday: never presses Submit", `pressed ${pressed}`);
    await pg.close();
  }),
  // GOOD TEST: the check below failed until a page-triggered run stopped advancing the form.
  // A run started by a page script (Claude via ardia) fills the step but leaves Save and Continue to that caller.
  async () => {
    const body = `<!doctype html><html><body><h2>Intern - Example</h2><h3>My Information</h3><label for="fn">First Name*</label><input id="name--legalName--firstName" aria-required="true">
      <label for="ln">Last Name*</label><input id="name--legalName--lastName" aria-required="true">
      <label for="em">Email</label><input id="em" type="email"><button data-automation-id="pageFooterNextButton">Save and Continue</button>
      <script>document.querySelector("button").addEventListener("click", () => { document.body.dataset.pressed = (+document.body.dataset.pressed || 0) + 1; });</script></body></html>`;
    await seed(b2.sw, { pageTrigger: true });
    const pg = await b2.context.newPage();
    await pg.route(WD, (r) => r.fulfill({ contentType: "text/html", body }));
    await pg.goto(WD);
    await attached(pg, "#job-autofill-pill");
    const res = await pg.evaluate(() => new Promise((done) => {
      const id = "t" + Date.now();
      addEventListener("message", (e) => { if (e.data && e.data.__jobAutofill === "result" && e.data.id === id) done(e.data.report ? "ok" : "error " + e.data.error); });
      setTimeout(() => done("timeout"), 15000);
      const go = () => postMessage({ __jobAutofill: "run", id, variant: "auto" }, "*");
      go();
    }));
    // Nothing should happen, so there is no signal to wait for. Auto-advance would press about 1.5 s after the run.
    await wait(3000);
    const pressed = await pg.evaluate(() => +document.body.dataset.pressed || 0);
    const first = await val(pg, "#name--legalName--firstName");
    check(res === "ok" && !!first && pressed === 0, "workday: a page-triggered run fills the step but doesn't press Save and Continue", `${res}, first=${first}, pressed ${pressed}`);
    await pg.close();
    // "How did you hear" takes the source the caller passes in; with no source and no profile answer it stays blank.
    const state = demoState(); delete state.profileOverride.answers.heard_about;
    await seed(b2.sw, { profileOverride: state.profileOverride, learned: [{ q: "How did you hear about us?", nq: "how did you hear about us?", kind: "choice", text: "Handshake" }] });
    const form = `<!doctype html><html><body><h2>Intern - Example</h2><h3>My Information</h3><label for="name--legalName--firstName">First Name*</label><input id="name--legalName--firstName">
      <label for="em">Email</label><input id="em" type="email"><label for="src">How did you hear about us?*</label><select id="src"><option value="">Select One</option><option>LinkedIn</option><option>Handshake</option></select></body></html>`;
    await b2.context.unroute(WD).catch(() => {});
    await b2.context.route(WD, (r) => r.fulfill({ contentType: "text/html", body: form }));
    for (const [source, want] of [["LinkedIn", "LinkedIn"], [undefined, ""]]) {
      const p2 = await b2.context.newPage();
      await p2.goto(WD);
      await p2.evaluate((source) => new Promise((done) => {
        addEventListener("message", (e) => { if (e.data && e.data.__jobAutofill === "result" && e.data.id === "src") done(); });
        setTimeout(done, 15000);
        setTimeout(() => postMessage({ __jobAutofill: "run", id: "src", variant: "auto", source }, "*"), 1500);
      }), source);
      const got = await val(p2, "#src"), first = await val(p2, "#name--legalName--firstName");
      check(first === "Alex" && got === want, source ? "uses the job source it is given" : "leaves the job source blank when nobody gives one", `first=${first}, source=${got}`);
      await p2.close();
    }
    await seed(b2.sw, { pageTrigger: false });
  },
  ];
  await together(workdaySteps);
} finally {
  await b2.close();
}
}
await together([mainBrowser, optionalAccessBrowser]);
console.log(failed ? `\n${failed} failed` : "\nall browser checks pass");
process.exit(failed ? 1 : 0);
