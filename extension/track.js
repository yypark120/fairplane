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
  // Structured data (schema.org JobPosting) wins; then labeled fields on the page; then careful phrase matches,
  // which only count when the wording is specific ("$30/hr", "hybrid", "apply by March 1, 2027").
  const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const parseDay = (s) => { if (/^\d{4}-\d{2}-\d{2}/.test(String(s))) return String(s).slice(0, 10); const d = new Date(String(s).replace(/(\d)(st|nd|rd|th)\b/, "$1").replace(/^Sept\b/i, "Sep")); return isNaN(d) || d.getFullYear() < 2000 ? "" : isoDay(d); };
  const DATE_RE = "(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\\.? \\d{1,2}(?:st|nd|rd|th)?,? \\d{4}|\\d{1,2}/\\d{1,2}/\\d{2,4}|\\d{4}-\\d{2}-\\d{2})";
  const AMT = "\\$\\s?\\d{1,3}(?:,\\d{3})*(?:\\.\\d{1,2})?(?:\\s?[kK]\\b)?";
  const PAY_UNIT = { hour: "/hr", hr: "/hr", hourly: "/hr", year: "/yr", yr: "/yr", annum: "/yr", annually: "/yr", annual: "/yr", month: "/mo", mo: "/mo", monthly: "/mo", week: "/wk", wk: "/wk", weekly: "/wk" };
  function payFromText(t) {
    const range = `(${AMT}(?:\\s?(?:-|–|—|to)\\s?${AMT.replace("\\$", "\\$?")})?)`;
    const big = (m) => /^\s?(m|b|mm|million|billion)\b/i.test(t.slice(m.index + m[0].length, m.index + m[0].length + 9));
    const tidy = (x) => x.replace(/\s+/g, "").replace(/(-|to|—)/g, "–").replace(/\.00(?=\D|$)/g, "");
    // "$30/hr", "$25 - $35 per hour", "$80,000 a year", "$7,000/month"
    for (const m of t.matchAll(new RegExp(`${range}\\s?(?:USD\\s?)?(?:/|per|an|a)\\s?(hour|hr|year|yr|annum|month|mo|week|wk)\\b`, "gi")))
      if (!big(m) && /[1-9]/.test(m[1])) return tidy(m[1]) + PAY_UNIT[m[2].toLowerCase()];
    // "Hourly pay range: $25 - $35", "Salary: $80,000–$95,000 annually"
    for (const m of t.matchAll(new RegExp(`\\b(pay|salary|compensation|base pay|pay range|pay rate|hourly rate|hourly|wage|stipend)\\b[^$.]{0,40}${range}(?:\\s?(?:USD)?\\s?(hourly|annually|annual|monthly|weekly))?`, "gi"))) {
      if (big(m) || !/[1-9]/.test(m[2])) continue;
      const unit = m[3] ? PAY_UNIT[m[3].toLowerCase()] : /hourly|wage/i.test(m[1]) ? "/hr" : "";
      if (unit || /[-–—]|to/.test(m[2])) return tidy(m[2]) + unit;
    }
    return "";
  }
  function workplaceFrom(t) {
    const lab = t.match(/\b(?:workplace type|location type|remote type|remote status|work (?:model|arrangement|style|type|location))\s*[:\-–]?\s*(fully remote|remote|hybrid|on-?site|in[- ]office|in[- ]person)/i);
    const norm = (w) => /hybrid/i.test(w) ? "Hybrid" : /remote/i.test(w) ? "Remote" : "On-site";
    if (lab) return norm(lab[1]);
    if (/\bhybrid\b/i.test(t)) return "Hybrid";
    if (/\b(fully remote|100% remote|remote[- ]first|remote (?:position|role|opportunity|internship)|work from home|work remotely)\b/i.test(t)) return "Remote";
    if (/\b(on-?site|in[- ]office|in[- ]person)\b[^.]{0,30}\b(5|five) days\b|\bfully (on-?site|in[- ]person)\b|\b(?:this|the) (?:role|position|internship|job) is (?:fully )?(?:on-?site|in[- ]person|in[- ]office)\b|\b(?:on-?site|in[- ]office) (?:role|position|internship)\b/i.test(t)) return "On-site";
    return "";
  }
  function postedFrom(raw) {
    const wd = document.querySelector('[data-automation-id="postedOn"]');
    const t = (wd ? wd.textContent + "\n" : "") + raw;
    const m = t.match(new RegExp(`(^|[^a-z])posted\\s*(?:on|date)?\\s*:?\\s*(today|just now|yesterday|(\\d+)(\\+)?\\s*(day|week|month)s?\\s+ago|${DATE_RE})`, "i"));
    if (!m || /re$/i.test(t.slice(Math.max(0, m.index - 2), m.index + m[1].length)) || m[4]) return "";
    const v = m[2].toLowerCase();
    if (/^(today|just now)$/.test(v)) return isoDay(new Date());
    if (v === "yesterday") return isoDay(new Date(Date.now() - 864e5));
    if (m[3]) return "~" + isoDay(new Date(Date.now() - (+m[3]) * { day: 1, week: 7, month: 30 }[m[5].toLowerCase()] * 864e5));
    return parseDay(m[2]);
  }
  function deadlineFrom(raw) {
    const m = raw.match(new RegExp(`\\b(?:apply by|application deadline|deadline to apply|applications? (?:will )?(?:close|closes|are due|due)|closing date|apply before)\\s*(?:on|by|is)?\\s*:?\\s*(${DATE_RE})`, "i"));
    return m ? parseDay(m[1]) : "";
  }
  function jobInfo() {
    const jp = jobPosting() || {};
    const info = {};
    const money = (n) => { const v = Number(n); return !isFinite(v) ? "" : v >= 1000 ? "$" + Math.round(v).toLocaleString("en-US") : "$" + (Math.round(v * 100) / 100).toLocaleString("en-US"); };
    const UNIT = { HOUR: "/hr", DAY: "/day", WEEK: "/wk", MONTH: "/mo", YEAR: "/yr" };
    const bs0 = [].concat(jp.baseSalary || [])[0];
    const bs = bs0 && (bs0.value || bs0);
    if (bs && (bs.minValue != null || bs.maxValue != null || (bs.value != null && typeof bs.value !== "object"))) {
      const lo = bs.minValue != null ? bs.minValue : bs.value, hi = bs.maxValue;
      if (Number(lo) > 0 || Number(hi) > 0) info.pay = (hi != null && hi !== lo ? `${money(lo)}–${money(hi)}` : money(lo != null ? lo : hi)) + (UNIT[String(bs.unitText || bs0.unitText || "").toUpperCase()] || "");
    }
    const locs = [].concat(jp.jobLocation || []).map((l) => l && l.address).filter(Boolean).map((a) => [a.addressLocality, a.addressRegion].filter(Boolean).join(", ")).filter(Boolean);
    if (locs.length) info.location = [...new Set(locs)].slice(0, 3).join(" · ");
    if (/TELECOMMUTE/i.test(jp.jobLocationType || "")) info.workplace = "Remote";
    if (jp.employmentType) info.type = [].concat(jp.employmentType).map((x) => titleCase(String(x).toLowerCase().replace(/_/g, " "))).join(", ");
    if (jp.datePosted) info.posted = parseDay(jp.datePosted) || String(jp.datePosted).slice(0, 10);
    if (jp.validThrough) info.deadline = parseDay(jp.validThrough) || String(jp.validThrough).slice(0, 10);
    // Fallbacks from the page when the posting has no structured data.
    const raw = (document.body ? document.body.innerText : "").slice(0, 80000);
    const body = clean(raw);
    if (!info.pay) info.pay = payFromText(body);
    // Handshake and similar boards print "Hybrid∙St. Louis, MO" in the job's summary.
    const glance = raw.match(/\b(Hybrid|Remote|Onsite|On-site)\s*[∙·•]\s*([A-Z][^\n∙·•]{2,60})/);
    if (!info.location) {
      const el = document.querySelector('[data-automation-id="locations"], [data-automation-id="location"], .location, [class*="job-location" i], [class*="job__location" i], [class*="jobLocation" i], [data-testid*="location" i], [class*="posting-categories"] .location');
      const v = el && clean(el.textContent).replace(/^locations?:?\s*/i, "");
      const lab = raw.match(/(?:^|\n)\s*(?:Job )?Locations?\s*(?::|\n)\s*([^\n]{3,80})/i) || raw.match(/\b(?:Job )?Locations?\s*:\s*([^\n.;|]{3,60})/i);
      if (v && v.length < 90) info.location = v;
      else if (glance) info.location = clean(glance[2]);
      else if (lab && !/^(type|requirements?)/i.test(lab[1])) info.location = clean(lab[1]);
    }
    if (!info.workplace) info.workplace = glance ? (/hybrid/i.test(glance[1]) ? "Hybrid" : /remote/i.test(glance[1]) ? "Remote" : "On-site") : workplaceFrom([info.location || "", jp.title || "", body].join(" \n "));
    if (!info.type) { const ty = (jp.title || document.title + " " + body.slice(0, 4000)).match(/\b(intern(?:ship)?|co-?op|full[- ]time|part[- ]time|contract|temporary)\b/i); if (ty) info.type = /^intern/i.test(ty[1]) ? "Internship" : titleCase(ty[1].toLowerCase()); }
    if (!info.posted) info.posted = postedFrom(raw);
    if (!info.deadline) info.deadline = deadlineFrom(raw);
    for (const k of Object.keys(info)) if (!info[k]) delete info[k]; else info[k] = String(info[k]).slice(0, 120);
    return info;
  }
  // What the posting page shows, for the background to keep until the application is filled.
  function postingSnapshot() {
    const jp = jobPosting();
    const info = jobInfo();
    const h1 = document.querySelector("h1, [data-automation-id='jobPostingHeader']");
    const title = clean((jp && jp.title) || (h1 && h1.textContent) || document.title).slice(0, 160);
    const co = company();
    return { key: jobKey(location.href), url: location.href.split("#")[0], company: co, companyKey: companyKey(co), title, info, posting: !!jp || Object.keys(info).length >= 2 };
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
    if (opts.title) objs.push(`<< /Title (${esc(ascii(opts.title))}) /Producer (Fairplane) >>`);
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

  window.__jaTrack = { code3, company, jobInfo, postingSnapshot, jobPosting, companyKey, jaccard, jobKey, isSuccess, SUCCESS, MONTHS, monthNum, pdf, clean, terms, fit, families };
})();
