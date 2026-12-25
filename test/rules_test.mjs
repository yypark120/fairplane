// Offline check of fieldmap.json label rules and routing.json. Run: node test/rules_test.mjs
import fs from "fs";
const dir = new URL("../extension/", import.meta.url);
const fm = JSON.parse(fs.readFileSync(new URL("fieldmap.json", dir)));
const rt = JSON.parse(fs.readFileSync(new URL("routing.json", dir)));
const norm = (s) => s.replace(/\*/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
const rule = (q, kind = "choice") => {
  const n = norm(q);
  if (kind !== "text" && new RegExp(fm.yours, "i").test(n)) return "YOURS";
  if (new RegExp(fm.skip, "i").test(n)) return "SKIP";
  const q1 = n.indexOf("?") > 15 ? n.slice(0, n.indexOf("?") + 1) : null;
  for (const t of q1 && q1.length < n.length ? [q1, n] : [n]) {
    for (const r of fm.rules) {
      if (r.kinds && !r.kinds.includes(kind)) continue;
      if (!new RegExp(r.re, "i").test(t)) continue;
      if (r.not && new RegExp(r.not, "i").test(n)) continue;
      if (r.maxlen && n.length > r.maxlen) continue;
      return r.id;
    }
  }
  return null;
};
// GOOD TEST: the school, sanctions, export-control and full-time-start cases, and the Technical Program Manager route, each failed on a real bug.
const cases = [
  ["Will you now or in the future require company sponsorship for a visa or work authorization to work in the country where this role is based?", "sponsorship"],
  ["Are you legally authorized to work in the United States?", "work_auth"],
  ["Do you have the permanent, legal right to work in the U.S.? (We are only able to evaluate US citizens and green card holders/permanent residents. We do not offer visa sponsorship, CPT, or OPT.)", "work_auth"],
  ["Are you eligible to work in the country where this vacancy is posted?", "work_auth"],
  ["Have you previously worked for Veeam (including as a contractor or intern)?", "prior_emp"],
  ["Do you agree to be a part of the talent community for future career opportunities at Veeam?", "consent"],
  ["To be eligible for this position, your primary residence must be located in the United States. Please indicate the state in which you currently reside.", "res_state"],
  ["This role is based out of our Alpharetta, GA office. Are you willing and able to work in the office 3 days per week?", "onsite"],
  ["Are you Hispanic/Latino?", "hispanic"], ["Please identify your race", "race"], ["Veteran Status", "veteran"],
  ["Disability Status", "disability"], ["Gender", "gender"], ["Are you transgender?", "transgender"],
  ["How did you hear about this job?", "heard"], ["Are you willing to relocate?", "relocate"], ["Are you currently and actively enrolled in an undergraduate or graduate degree program?", "enrolled"], ["Have you applied for a job with us before?", "prior_emp"],
  ["Are you able to work from our Boulder, CO, office location? If not, unfortunately you are ineligible for our program.", "onsite"],
  ["Start date month", "edu_start_mo"], ["End date year", "edu_end_yr"], ["What is your graduation date?", "grad_date"],
  // Roblox (Greenhouse): full-time availability means after graduation, not the internship term. Was answered "Summer 2027".
  ["When will you be available to work as a full-time, permanent employee? Full-time means working 40 hours a week.", "fulltime_start"],
  ["When are you available to start full-time employment after graduation?", "fulltime_start"],
  ["Are you available to work full-time (40 hours per week) during the internship?", null],
  ["What is your earliest available start date?", "start_date"], ["When would you be available if an offer was accepted?", "start_date"], ["GPA", "gpa"], ["School", "school"], ["Degree", "degree"],
  ["Discipline", "discipline"], ["Still Student?", "enrolled"],
  ["I would like to receive SMS text messages about my application", "sms"],
  ["Desired salary", "SKIP"], ["Password", "SKIP"], ["Cover Letter", "SKIP"],
  ["Do you have any relatives currently employed by the company?", "relatives"],
  ["Are you legally authorized to work in the US now and in the future for any employer without visa sponsorship?", "work_auth"],
  ["Are you currently in student (F-1) or Trainee (J1) status and/or have work authorization under CPT, OPT or STEM OPT?", "student_visa"],
  ["Are you currently subject to a non-compete, non-solicitation, employment agreement or any other obligation with another employer?", "noncompete"],
  ["Do you want to opt in to text messages about your application?", "sms"],
  ["What's your citizenship / employment eligibility?", "citizen"],
  ["What year are you in school?", "year_school"],
  ["This internship requires in-person attendance at our San Francisco office at least three days per week. Are you able to meet this requirement?", "onsite"],
  ["Are you a previous Employee of PayPal or any of its subsidiaries?", "prior_emp"], ["Phone Device Type", "phone_type"],
  ["Do you or your spouse have, or plan to have, a role on a board, advisory group, management team, or any business interest in a company that competes?", "relatives"],
  ["Are you a citizen of, or located in, any sanctioned country (Cuba, Iran, North Korea, Syria)?", "sanctions"],
  // Marvell (Workday): an export-control preamble that asks whether you are a US citizen/national/LPR. Was answered No as "sanctions".
  ["The following questions are for the sole purpose of ensuring compliance with U.S. rules concerning the export of controlled or protected technologies or information, including but not limited to U.S. State Department regulations (collectively, \u201cExport Control Laws\u201d). Your answers to these questions will not automatically disqualify you. ARE YOU ONE OF THE FOLLOWING: Citizen or National of the United States. U.S. Lawful Permanent Resident. Person granted Refugee status in the United States. Person granted Asylee status in the United States.", "citizen"],
  ["Are you a citizen of any of the following countries? Cuba, Iran, North Korea, Syria", "sanctions"],
  ["Are you a U.S. person as defined under U.S. export control regulations?", "citizen"],
];
const textCases = [["First Name", "first_name"], ["Legal Name", "legal_name"], ["Name", "full_name"], ["Preferred First Name", "pref_name"],
  ["Personal Details Full Name", "full_name"],
  ["Where are you currently a student? (no abbreviations please!)", "school"],
  ["Email", "email"], ["Phone", "phone"], ["LinkedIn Profile", "linkedin"], ["Address Line 1", "addr1"], ["City", "city"],
  ["Postal Code", "zip"], ["Phone Extension", null], ["In the last 5 years, have you been an employee of a U.S. federal, state, or local government?", null], ["Country Phone Code", null], ["Current location", "location"], ["If yes, please describe the nature of the activity", "if_yes_followup"]];
let fail = 0;
// Bug-fix pass 3.6.4 (forms from 2026-12-16 to 12-19).
cases.push(
  ["What is your military status?", "veteran"], // "milITARy" was read as an ITAR export-control question
  ["At the time of application, are you 18+ years of age?", "over18"],
  ["How did you first hear about this role?", "heard"],
  ["Please review and acknowledge Roblox's Candidate Arbitration Agreement", null], // legal agreement: left to the applicant
  ["To ensure we can focus fully on our conversation, we use BrightHire to record and transcribe interviews. Do you consent?", "consent"],
);
// Terms and "no AI was used" statements are never answered (KKR and Vanguard, 2026-12-24 and 12-25). AI notices still are.
cases.push(
  ["I confirm that my application materials and interview responses reflect my own work and were not generated, edited, or supplemented by AI tools (e.g., ChatGPT, Gemini, Claude, etc.).", "YOURS"],
  ["Did you complete this application without the use of artificial intelligence?", "YOURS"],
  ["Please confirm you have read and accept our Terms of Use", "YOURS"],
  ["I acknowledge that AI may be used to review my application", "consent"],
  ["Are you subject to a non-compete or any other terms and conditions that would restrict your employment?", "noncompete"],
);
const checkCases = [["Yes, I have read and consent to the terms and conditions*", "YOURS"], ["I agree to the Privacy Policy and Terms of Service", "YOURS"], ["I certify that the information in this application is accurate and complete", "consent"], ["I agree to receive marketing communications from Akamai", "sms"], ["I agree to the privacy policy", "consent"]];
for (const [q, want] of checkCases) { const got = rule(q, "check"); if (got !== want) { fail++; console.log("FAIL(check)", want, "got", got, "|", q); } }
textCases.push(
  ["If located in the US, in what city and state do you reside?", "location"],
  ["Who is your current or previous employer?", "cur_employer"],
  ["What is your current or previous job title?", "cur_title"],
);
for (const [q, want] of cases) { const got = rule(q); if (got !== want) { fail++; console.log("FAIL", want, "got", got, "|", q); } }
for (const [q, want] of textCases) { const got = rule(q, "text"); if (got !== want) { fail++; console.log("FAIL(text)", want, "got", got, "|", q); } }
const route = (title) => { const hit = rt.title_rules.filter((r) => new RegExp(r.re, "i").test(norm(title))); const ex = [...new Set(hit.filter((r) => r.exclusive).map((r) => r.variant))]; return ex.length === 1 ? ex : [...new Set(hit.map((r) => r.variant))]; };
const titles = [["Associate Product Manager Intern", ["product"]], ["Business Analyst Intern", ["consulting_ba"]], ["Data Analytics Intern", ["data_analytics"]],
  ["Technology Risk Intern", ["consulting_ba"]], ["Business Analytics Intern", ["data_analytics"]], ["Technical Program Manager Intern", ["product"]],
  ["Product Analyst Intern", ["product", "data_analytics"]], ["Data & AI Consultant Intern", ["ai"]],
  ["Strategic Sourcing Intern", ["sourcing"]], ["Procurement Analyst Intern", ["sourcing"]], ["Supply Chain Analytics Intern", ["sourcing"]],
  ["Strategy & Operations Intern", ["bizops"]], ["BizOps Intern", ["bizops"]], ["Revenue Operations Analyst Intern", ["bizops"]],
  ["Fraud Analytics Intern", ["fraud_ts"]], ["Trust & Safety Analyst Intern", ["fraud_ts"]], ["Risk Operations Intern", ["fraud_ts"]],
  ["People Analytics Intern", ["people_analytics"]], ["HR Analytics Intern", ["people_analytics"]], ["Workforce Insights Intern", ["people_analytics"]],
  ["Business Operations Analyst Intern", ["consulting_ba"]], ["AI Strategy Intern", ["ai"]], ["Machine Learning Intern", ["ai"]], ["Generative AI Product Intern", ["ai"]], ["AI/ML Analyst Intern", ["ai"]], ["Retail Analytics Intern", ["data_analytics"]], ["Email Marketing Intern", []], ["IT Audit Intern", ["consulting_ba"]]];
for (const [t, want] of titles) { const got = route(t); if (got.sort().join() !== want.sort().join()) { fail++; console.log("FAIL route", t, got); } }
console.log(fail ? `${fail} failures` : `all ${cases.length + textCases.length + titles.length} cases pass`);
process.exit(fail ? 1 : 0);
