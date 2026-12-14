# Chrome Web Store listing

Text to paste into the Chrome Web Store developer dashboard. Images are in this folder and are regenerated with `npm run screenshots`.

## Store listing tab

**Name:** Fairplane

**Summary** (from the manifest, 132 characters max): Fills job applications from your own profile, attaches the right resume and tracks what you applied to. Never clicks submit.

**Description:** Don't list the supported job sites by name here: the store rejected 3.1.0 for keyword spam over that list. Link to the README instead.

```
Fairplane fills job and internship applications from a profile stored in your browser.

Set it up once from your resume. On an application page, click Fill form (or press Alt+Shift+F) and it fills your contact details, education, work history, work authorization and the usual screening questions. A panel lists what still needs you, required fields first. Fairplane never clicks submit: you check every answer and send it yourself.

• Attaches the resume that fits each posting, if you keep more than one
• Logs every application with the company, job title, date, resume and the answers you sent
• Saves the pay, location, work model and deadline from the job posting with each application
• Warns you before you apply to the same job twice
• Remembers your answers to new questions and fills them next time
• Fills multi-page applications step by step, including repeating "Add experience" sections
• Inserts a cover letter from your own template
• Tracks each application through assessment, interview and offer, and shows which resume gets the most responses
• Backs up everything to one file, so you can move to another computer

Works with the major job application systems and with most application forms on company career sites. The full list is on the project page.

Private by design: everything stays in your browser. No account, no server, no analytics, and the extension makes no network requests. It uses no AI.

Free and open source (MIT): https://github.com/yypark120/fairplane
```

**Category:** Productivity, or Workflow & Planning if the dashboard offers it.

**Language:** English

**Graphics:**
- Store icon: `extension/icons/icon128.png`
- Screenshots (1280x800, up to 5, light only): `hero.png`, `fill.png`, `setup.png`, `profile.png`, `answers.png`. `hero.png` is the portfolio's composite (the demo form with the check-in panel, tilted behind the applications log) rebuilt from `docs/screenshots/fill.png` and `applications.png` and scaled to 1280x800; `npm run screenshots` doesn't make it, so rebuild it after a visible change to either screen.
- Small promo tile (440x280): `promo-small.png`

**Website / support:** https://github.com/yypark120/fairplane

## Privacy tab

**Single purpose:**

```
Fairplane fills job application forms from a profile the user enters, and keeps a log of the applications filled.
```

**Permission justifications:**

| Permission | Justification |
|---|---|
| storage | Saves the user's profile, resumes, applications log, saved answers and settings on their computer. |
| unlimitedStorage | Resume PDFs and a long applications log can exceed the default storage quota. |
| activeTab | Lets the toolbar button fill the form on the current tab when the user clicks it. |
| scripting | Injects the form-filling script into the current tab when the user clicks the toolbar button or presses the keyboard shortcut. |
| Host permissions | The listed job application systems (Greenhouse, Lever, Workday and others), where the Fill form button appears on application pages. Access to all HTTPS sites is an optional permission, requested only when the user turns on "Also on company career sites" in Settings, because many companies host applications on their own career sites. On these sites Fairplane also reads the open job posting's details (title, pay, location, deadline) into the user's applications log; they are stored on the device and never sent anywhere. On the optional sites the script does nothing until the user clicks Fill form. |

**Remote code:** No, I am not using remote code. (All code ships in the package; pdf.js is bundled.)

**Data usage:** Fairplane sends no data anywhere, but it handles personal information on the device. Tick **Personally identifiable information** (name, address, email, phone), **Web history** (the log keeps each application page's address and date) and **Website content** (posting details read from the page), then tick all three certifications: not sold or transferred to third parties, not used for purposes unrelated to the extension's single purpose, and not used to determine creditworthiness or for lending.

**Privacy policy URL:** https://github.com/yypark120/fairplane/blob/main/PRIVACY.md

## Distribution tab

Visibility: Public. Regions: all.
