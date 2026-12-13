// Helpers shared by the engine (content.js): company detection, success-page detection, text similarity,
// and a small PDF writer for cover letters. Loaded into the page just before content.js; no state.
(() => {
  if (window.__jaTrack) return;
  const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();
  const words = (s) => clean(s).toLowerCase().replace(/[^a-z0-9+#]+/g, " ").split(" ").filter((w) => w.length > 1);
  const STOP = new Set(["the", "and", "for", "with", "of", "to", "in", "at", "an", "a", "or", "on", "job", "application", "apply", "role", "position", "opening", "careers", "career", "jobs"]);

  // ---------- company ----------
  const PATH_FIRST = /(^|\.)(greenhouse\.io|lever\.co|ashbyhq\.com|smartrecruiters\.com|workable\.com|jobvite\.com|rippling\.com)$/i;
  const SUBDOMAIN = /^([a-z0-9-]+)\.(?:wd\d+\.)?(myworkdayjobs\.com|myworkdaysite\.com|bamboohr\.com|breezy\.hr|applytojob\.com|icims\.com|eightfold\.ai|paylocity\.com)$/i;
  const titleCase = (s) => s.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  // Job boards and ATS vendors: never the employer, even when they are the page's host or site name.
  const PLATFORM = /^(greenhouse|lever|ashby|ashbyhq|workday|myworkdayjobs|smartrecruiters|workable|jobvite|bamboo ?hr|icims|breezy|jazz ?hr|linkedin|indeed|handshake|joinhandshake|glassdoor|ziprecruiter|wellfound|angellist|simplify|paylocity|rippling|teamtailor|recruitee|personio|dover|gem|careers?|jobs?|recruiting|apply|hiring|talent)$/i;
  const GENERIC_SUB = /^(recruiting|careers?|jobs?|apply|hr|talent|hire|hiring|www|app|portal|external)$/i;
  // schema.org JobPosting, which most career sites embed for search engines.
  function jobPosting() {
    const found = [];
    const walk = (o) => { if (!o || typeof o !== "object") return; if (Array.isArray(o)) return o.forEach(walk); const t = o["@type"]; if (t === "JobPosting" || (Array.isArray(t) && t.includes("JobPosting"))) found.push(o); if (o["@graph"]) walk(o["@graph"]); };
    for (const sc of document.querySelectorAll('script[type="application/ld+json"]')) { try { walk(JSON.parse(sc.textContent)); } catch (e) {} }
    return found[0] || null;
  }
  const orgName = (o) => clean(o && (typeof o === "string" ? o : o.name));
  function company() {
    const jp = jobPosting();
    if (jp && orgName(jp.hiringOrganization) && !PLATFORM.test(orgName(jp.hiringOrganization))) return orgName(jp.hiringOrganization);
    const t = clean(document.title);
    // "Job Application for X at Acme", "X - Acme", "Acme - X | Lever" ...
    let m = t.match(/\bat ([^|–—-]{2,60})$/i);
    if (m && !PLATFORM.test(clean(m[1]))) return clean(m[1]);
    // "Role | Acme | Handshake": drop the platform's own segment, then the segment that isn't the role is the employer.
    const segs = t.split(/\s+[|–—·]\s+|\s+-\s+/).map(clean).filter(Boolean).filter((x) => !PLATFORM.test(x.replace(/\.(com|io|co)$/i, "")));
    const ROLE = /\b(intern(ship)?|analyst|associate|engineer|developer|designer|scientist|manager|consultant|specialist|coordinator|assistant|director|lead|fellow|co-?op|apprentice|trainee|representative|executive|application|position|job|role|summer|program)\b/i;
    if (segs.length >= 2) { const non = segs.filter((x) => !ROLE.test(x) && x.length <= 60); if (non.length) return non[0]; }
    const og = document.querySelector('meta[property="og:site_name"]');
    const ogv = og && clean(og.content);
    if (ogv && !PLATFORM.test(ogv) && !/greenhouse|lever|ashby|workday|smartrecruiters|workable|jobvite|bamboo|icims|breezy|jazz|linkedin|indeed|handshake/i.test(ogv)) return ogv;
    // Handshake and similar boards print the employer next to the title.
    const emp = document.querySelector('[data-hook="employer-name"], a[href*="/e/"][href*="joinhandshake"], a[href^="/e/"], [class*="employer-name" i], [class*="company-name" i], [data-testid*="company" i]');
    if (emp && clean(emp.textContent) && clean(emp.textContent).length < 60) return clean(emp.textContent);
    const h = location.hostname.replace(/^www\./, "");
    const path = location.pathname.split("/").filter(Boolean);
    const q = new URLSearchParams(location.search);
    if (q.get("for")) return titleCase(q.get("for"));
    if (PATH_FIRST.test(h) && path[0] && !/^(embed|jobs|j|o|v\d+)$/i.test(path[0])) return titleCase(decodeURIComponent(path[0]));
    m = h.match(SUBDOMAIN);
    if (m && !GENERIC_SUB.test(m[1])) return titleCase(m[1].replace(/^careers-|-careers$/i, ""));
    // careers.acme.com / jobs.acme.co.uk / acme.com/careers
    const parts = h.split(".");
    const core = parts.length > 2 && /^(co|com|org|net|ac)$/.test(parts[parts.length - 2]) ? parts[parts.length - 3] : parts[parts.length - 2];
    if (core && PLATFORM.test(core)) return "";
    return titleCase(core || h);
  }

  // Basic facts about the job, read from the posting: pay, location, on-site or remote, type, dates.
  function jobInfo() {
    const jp = jobPosting() || {};
    const info = {};
    const money = (n) => { const v = Number(n); return !isFinite(v) ? "" : v >= 1000 ? "$" + Math.round(v).toLocaleString("en-US") : "$" + (Math.round(v * 100) / 100).toLocaleString("en-US"); };
    const UNIT = { HOUR: "/hr", DAY: "/day", WEEK: "/wk", MONTH: "/mo", YEAR: "/yr" };
    const bs = jp.baseSalary && (jp.baseSalary.value || jp.baseSalary);
    if (bs && (bs.minValue != null || bs.maxValue != null || bs.value != null)) {
      const lo = bs.minValue != null ? bs.minValue : bs.value, hi = bs.maxValue;
      info.pay = (hi != null && hi !== lo ? `${money(lo)}–${money(hi)}` : money(lo)) + (UNIT[String(bs.unitText || "").toUpperCase()] || "");
    }
    const locs = [].concat(jp.jobLocation || []).map((l) => l && l.address).filter(Boolean).map((a) => [a.addressLocality, a.addressRegion].filter(Boolean).join(", ")).filter(Boolean);
    if (locs.length) info.location = [...new Set(locs)].slice(0, 3).join(" · ");
    if (/TELECOMMUTE/i.test(jp.jobLocationType || "")) info.workplace = "Remote";
    if (jp.employmentType) info.type = [].concat(jp.employmentType).map((x) => titleCase(String(x).toLowerCase().replace(/_/g, " "))).join(", ");
    if (jp.datePosted) info.posted = String(jp.datePosted).slice(0, 10);
    if (jp.validThrough) info.deadline = String(jp.validThrough).slice(0, 10);
    // Fallbacks from the page text when the posting has no structured data.
    const body = clean(document.body ? document.body.innerText : "").slice(0, 60000);
    if (!info.pay) {
      const m = body.match(/\$\s?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?\s?[kK]?(?:\s?(?:-|–|—|to)\s?\$?\s?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?\s?[kK]?)?(?:\s?(?:\/|per|an|a)\s?(?:hour|hr|year|yr|annum|month|week))?/);
      if (m && /\d/.test(m[0])) info.pay = clean(m[0]).replace(/\s?(?:per|an|a)\s?(hour|hr)$/i, "/hr").replace(/\s?(?:per|an|a)\s?(year|yr|annum)$/i, "/yr");
    }
    if (!info.location) {
      const el = document.querySelector('[data-automation-id="locations"], [data-automation-id="location"], .location, [class*="job-location" i], [class*="jobLocation" i], [data-testid*="location" i], [class*="posting-categories"] .location');
      const v = el && clean(el.textContent).replace(/^locations?:?\s*/i, "");
      if (v && v.length < 90) info.location = v;
    }
    if (!info.workplace) { const w = body.match(/\b(remote|hybrid|on-?site|in-?office)\b/i); if (w) info.workplace = titleCase(w[1].toLowerCase().replace(/-/, "-")); }
    if (!info.type) { const ty = body.match(/\b(internship|full[- ]time|part[- ]time|contract|co-?op|temporary)\b/i); if (ty) info.type = titleCase(ty[1].toLowerCase()); }
    for (const k of Object.keys(info)) if (!info[k]) delete info[k]; else info[k] = String(info[k]).slice(0, 120);
    return info;
  }
  const companyKey = (s) => words(s).filter((w) => !/^(inc|llc|ltd|corp|corporation|co|company|group|plc|gmbh|the|technologies|technology|labs)$/.test(w)).join(" ");

  // ---------- similarity ----------
  function jaccard(a, b) {
    const A = new Set(words(a).filter((w) => !STOP.has(w))), B = new Set(words(b).filter((w) => !STOP.has(w)));
    if (!A.size || !B.size) return 0;
    let n = 0; for (const w of A) if (B.has(w)) n++;
    return n / (A.size + B.size - n);
  }
  // Job identity: host + path, plus the query parameters that name a job on embedded boards (Greenhouse's
  // gh_jid, Lever/iCIMS-style ids), so two jobs on one careers page don't collide.
  const JOB_PARAMS = ["gh_jid", "jobid", "job_id", "jid", "jobreqid", "req", "reqid", "requisitionid", "token", "id", "pid"];
  const jobKey = (url) => { try {
    const u = new URL(url), q = [];
    for (const [k, v] of u.searchParams) if (JOB_PARAMS.includes(k.toLowerCase()) && v) q.push(k.toLowerCase() + "=" + v);
    return ((u.hostname + u.pathname).replace(/\/(apply|application|thanks?|confirmation)\/?$/i, "").replace(/\/$/, "") + (q.length ? "?" + q.sort().join("&") : "")).toLowerCase();
  } catch (e) { return String(url); } };

  // ---------- success page ----------
  const SUCCESS = /thank(s| you) for (applying|your (application|interest|submission))|application (has been |was )?(successfully )?(submitted|received|complete)|we('ve| have) (successfully )?received your application|successfully (submitted|applied)|your application (is complete|has been sent)|application submitted/i;
  const isSuccess = () => SUCCESS.test((document.body && document.body.innerText || "").slice(0, 8000)) && !document.querySelector("input[type=file]:not([disabled]), textarea:not([disabled])");

  // ---------- dates ----------
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const monthNum = (m) => { if (m == null || m === "") return null; if (/^\d+$/.test(String(m))) return +m; const i = MONTHS.findIndex((x) => x.toLowerCase().startsWith(String(m).toLowerCase().slice(0, 3))); return i < 0 ? null : i + 1; };

  // ---------- PDF (letter size, Helvetica 11 pt, wrapped, multi-page) ----------
  // Helvetica advance widths (1/1000 em) for ASCII 32-126.
  const W = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  // WinAnsi extras: curly quotes, dashes, ellipsis, bullet, accented Latin-1 letters.
  const WIN = { "‘": [0o221, 222], "’": [0o222, 222], "“": [0o223, 333], "”": [0o224, 333], "•": [0o225, 350], "–": [0o226, 556], "—": [0o227, 1000], "…": [0o205, 1000] };
  const ascii = (s) => String(s).replace(/ /g, " ").replace(/[^\x20-\x7e\n‘’“”•–—…À-ÿ]/g, "");
  const cw = (c) => { const k = c.charCodeAt(0); return WIN[c] ? WIN[c][1] : k >= 32 && k < 127 ? W[k - 32] : 556; };
  const width = (s, size) => [...s].reduce((n, c) => n + cw(c), 0) * size / 1000;
  function pdf(text, opts = {}) {
    const size = opts.size || 11, lead = size * 1.4, left = 72, top = 792 - 72, maxW = 612 - 144, bottom = 72;
    const lines = [];
    for (const para of ascii(text).split("\n")) {
      if (!para.trim()) { lines.push(""); continue; }
      let cur = "";
      for (const w of para.split(/ +/)) {
        const next = cur ? cur + " " + w : w;
        if (width(next, size) <= maxW || !cur) cur = next; else { lines.push(cur); cur = w; }
      }
      lines.push(cur);
    }
    const perPage = Math.floor((top - bottom) / lead) + 1, pages = [];
    for (let i = 0; i < lines.length; i += perPage) pages.push(lines.slice(i, i + perPage));
    const esc = (s) => [...s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)")].map((c) => { const k = c.charCodeAt(0); return WIN[c] ? "\\" + WIN[c][0].toString(8) : k > 126 ? "\\" + k.toString(8) : c; }).join("");
    const objs = [];
    objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
    objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
    const kids = [];
    pages.forEach((pg, i) => {
      const content = `BT /F1 ${size} Tf ${lead} TL ${left} ${top} Td\n` + pg.map((l) => `(${esc(l)}) Tj T*`).join("\n") + "\nET";
      const pid = 4 + i * 2, cid = pid + 1;
      objs[cid] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
      objs[pid] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${cid} 0 R >>`;
      kids.push(`${pid} 0 R`);
    });
    objs[2] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${kids.length} >>`;
    if (opts.title) objs.push(`<< /Title (${esc(ascii(opts.title))}) /Producer (Formerly) >>`);
    let out = "%PDF-1.4\n"; const offs = [];
    for (let i = 1; i < objs.length; i++) { offs[i] = out.length; out += `${i} 0 obj\n${objs[i]}\nendobj\n`; }
    const xref = out.length;
    out += `xref\n0 ${objs.length}\n0000000000 65535 f \n` + offs.slice(1).map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
    out += `trailer\n<< /Size ${objs.length} /Root 1 0 R${opts.title ? ` /Info ${objs.length - 1} 0 R` : ""} >>\nstartxref\n${xref}\n%%EOF`;
    return btoa(out);
  }

  // ---------- resume matching ----------
  // Term weights for a resume's text, and a score of how well a posting fits them. Plain word overlap with
  // log-scaled counts: cheap, runs on every page, and good enough to tell a data resume from a consulting one.
  const RSTOP = new Set("the and for with you your our are was were will that this from have has had not but all any can may who what when where how their they them his her its into out about over under more most such than then there these those also each other some only very just able per via using use used work working team teams role roles job jobs including include includes within across well new year years experience experienced strong skills skill ability etc inc llc ltd company opportunity candidate candidates position please apply application equal employer status".split(" "));
  const rwords = (t) => (String(t || "").toLowerCase().match(/[a-z][a-z+#.]{2,}/g) || []).map((w) => w.replace(/\.+$/, "")).filter((w) => w.length > 2 && !RSTOP.has(w));
  function terms(text, max = 160) {
    const c = {}; for (const w of rwords(text)) c[w] = (c[w] || 0) + 1;
    return Object.fromEntries(Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, max).map(([w, n]) => [w, +(1 + Math.log(n)).toFixed(2)]));
  }
  function fit(resumeTerms, title, posting) {
    const tw = new Set(rwords(title)), pw = {}; for (const w of rwords(posting).slice(0, 6000)) pw[w] = (pw[w] || 0) + 1;
    let score = 0; const shared = [];
    for (const [w, wt] of Object.entries(resumeTerms || {})) {
      const s = (tw.has(w) ? 3 : 0) + (pw[w] ? Math.min(3, 1 + Math.log(pw[w])) : 0);
      if (s) { score += s * wt; shared.push([w, s * wt]); }
    }
    return { score: score / Math.sqrt(Object.keys(resumeTerms || {}).length || 1), shared: shared.sort((a, b) => b[1] - a[1]).slice(0, 4).map((x) => x[0]) };
  }
  // Role families (roles.json) a title and text belong to, best first. A title match outweighs keyword counts.
  function families(roles, title, text) {
    const t = String(title || "").toLowerCase(), body = " " + String(text || "").toLowerCase().replace(/\s+/g, " ").slice(0, 60000) + " ";
    return ((roles && roles.families) || []).map((f) => {
      let titleHit = false; try { titleHit = !!t && new RegExp(f.title, "i").test(t); } catch (e) {}
      const kws = f.kw.filter((k) => body.includes(k.length <= 3 ? " " + k + " " : k));
      return { id: f.id, label: f.label, title: titleHit, kw: kws.length, score: (titleHit ? 10 : 0) + kws.length };
    }).filter((x) => x.score >= 3).sort((a, b) => b.score - a.score);
  }

  // ---------- employer codes ----------
  // A three-letter code for an employer, like an airport code: "West Monroe" -> WMO, "DwyerOmega" -> DWY.
  // Job sites aren't employers, so they get no code. Codes that spell something rude are skipped for the
  // next candidate (other letters of the name), and "···" if every candidate is blocked.
  const SITE_NAME = /^(join ?handshake|handshake|recruiting|careers?|jobs?|apply|view|linkedin|indeed|glassdoor|ziprecruiter|greenhouse|lever|ashby|workday|myworkdayjobs|smartrecruiters|workable|jobvite|icims|paylocity|rippling|simplify|wellfound|unknown)$/i;
  const BLOCKED = new Set(("ASS ARS ANL ANS AZZ BJS BOB BOO BRA BUM BUT BTT CNT COC COK CUM CUN CRP CUK DCK DIC DIK DIE DED DMN DTF DUM FAG FAP FAT FCK FKU FUC FUK FUX GAY GOD GUN HOE HOR HIV IUD JIZ JIS JOI KKK KMS KYS LSD MOF NAZ NIG NGR NUT ORG PEE PIS PMS PNS POO POR PRN PUS PSY RAP RPE SEX SXY SHT SUC SUK SUX STD TIT TTS THC VAG WAP WTF XXX").split(" "));
  function code3(name) {
    const raw = String(name || "").trim();
    if (!raw || SITE_NAME.test(raw.replace(/\.(com|io|co)$/i, ""))) return "···";
    const w = raw.replace(/[^A-Za-z0-9 ]+/g, " ").trim().split(/\s+/).filter((x) => x && !/^(inc|llc|ltd|corp|co|the|and|of|group)$/i.test(x)).map((x) => x.toUpperCase());
    if (!w.length) return "···";
    const one = w.join(""), cons = (s) => s.slice(1).replace(/[AEIOU]/g, "");
    const cands = [];
    if (w.length >= 3) cands.push(w.slice(0, 3).map((x) => x[0]).join(""));
    if (w.length >= 2) cands.push(w[0][0] + w[1].slice(0, 2), w[0].slice(0, 2) + w[1][0], w[0][0] + w[1][0] + (cons(w[1])[0] || w[1][1] || ""));
    cands.push(one.slice(0, 3), one[0] + cons(one).slice(0, 2), one[0] + one.slice(2, 4), one[0] + cons(one).slice(1, 3), one[0] + one.slice(-2));
    return cands.find((c) => c.length === 3 && /^[A-Z0-9]{3}$/.test(c) && !BLOCKED.has(c)) || "···";
  }

  window.__jaTrack = { code3, company, jobInfo, jobPosting, companyKey, jaccard, jobKey, isSuccess, SUCCESS, MONTHS, monthNum, pdf, clean, terms, fit, families };
})();
