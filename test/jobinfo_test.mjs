// Posting details read by track.js jobInfo(): pay, location, workplace, type, posted, deadline.
// Each case is a small page shaped like a real job site; run with `node test/jobinfo_test.mjs`.
import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const TRACK = readFileSync(new URL("../extension/track.js", import.meta.url), "utf8");
const day = (offset) => { const d = new Date(Date.now() + offset * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

// GOOD TEST: the schema.org, Handshake and "passing mention of remote" cases failed on real parsing bugs.
const CASES = [
  {
    name: "schema.org JobPosting",
    html: `<script type="application/ld+json">${JSON.stringify({ "@type": "JobPosting", title: "Data Analyst Intern", datePosted: "2026-11-20T00:00:00Z", validThrough: "2027-01-15", employmentType: "INTERN", jobLocation: { address: { addressLocality: "Chicago", addressRegion: "IL" } }, baseSalary: { value: { minValue: 30, maxValue: 35, unitText: "HOUR" } } })}</script><h1>Data Analyst Intern</h1>`,
    want: { pay: "$30–$35/hr", location: "Chicago, IL", posted: "2026-11-20", deadline: "2027-01-15", type: "Intern" },
  },
  {
    name: "Handshake summary",
    html: `<h1>Transformation Intern-Summer</h1><p>Posted 1 week ago∙Apply by January 1, 2027 at 12:59 AM</p><h3>At a glance</h3><div>$20–30/hr</div><div>Hybrid∙St. Louis, MO</div><div>In person part of the week</div><div>Internship</div>`,
    want: { pay: "$20–30/hr", location: "St. Louis, MO", workplace: "Hybrid", type: "Internship", posted: "~" + day(-7), deadline: "2027-01-01" },
  },
  {
    name: "pay sentence, not a dollar figure elsewhere",
    html: `<h1>Analyst Intern</h1><p>The firm paid a $290M settlement in 2023.</p><p>The hourly pay range for this role is $25 - $32.</p><p>This role is on-site in our Atlanta office.</p>`,
    want: { pay: "$25–$32/hr", workplace: "On-site", type: "Internship" },
  },
  {
    name: "a passing mention of remote isn't the workplace",
    html: `<h1>Product Manager Intern</h1><p>Our remote collaboration tools help teams. Location: New York, NY</p><p>Compensation: $45/hour</p>`,
    want: { pay: "$45/hr", location: "New York, NY", type: "Internship" },
    absent: ["workplace"],
  },
  {
    name: "Workday posted date",
    html: `<h2 data-automation-id="jobPostingHeader">Supply Chain Intern</h2><div data-automation-id="locations">Franklin, TN</div><div data-automation-id="postedOn">Posted 5 Days Ago</div><p>Remote Type: Hybrid</p>`,
    want: { location: "Franklin, TN", posted: "~" + day(-5), workplace: "Hybrid", type: "Internship" },
  },
  {
    name: "reposted and 30+ days are not posting dates",
    html: `<h1>Risk Intern</h1><p>Reposted 2 days ago</p><p>Posted 30+ Days Ago</p>`,
    want: { type: "Internship" },
    absent: ["posted"],
  },
  {
    name: "monthly pay and a deadline",
    html: `<h1>Summer Associate</h1><p>Stipend: $7,000 - $9,500 per month. Applications close on March 1, 2027.</p>`,
    want: { pay: "$7,000–$9,500/mo", deadline: "2027-03-01" },
  },
];

const browser = await chromium.launch();
const page = await browser.newPage();
let fails = 0;
for (const c of CASES) {
  await page.setContent(`<!doctype html><html><head><title>${c.name}</title></head><body>${c.html}</body></html>`);
  await page.addScriptTag({ content: TRACK });
  const got = await page.evaluate(() => window.__jaTrack.jobInfo());
  const bad = Object.entries(c.want).filter(([k, v]) => got[k] !== v).map(([k, v]) => `${k}: want ${JSON.stringify(v)}, got ${JSON.stringify(got[k])}`)
    .concat((c.absent || []).filter((k) => got[k]).map((k) => `${k}: want nothing, got ${JSON.stringify(got[k])}`));
  if (bad.length) { fails++; console.log(`FAIL ${c.name}\n  ${bad.join("\n  ")}`); }
}
await browser.close();
if (fails) { console.log(`${fails} of ${CASES.length} job-info cases fail`); process.exit(1); }
console.log(`all ${CASES.length} job-info cases pass`);
