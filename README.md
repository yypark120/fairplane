# Fairplane

<img src="extension/icons/icon128.png" width="64" alt="">

A Chrome extension that fills job and internship applications from a profile stored in your browser. It attaches the resume that fits each posting, logs what you applied to, warns you before you apply to the same job twice, and learns answers to new questions. It never clicks submit, and it uses no AI.

It works on Greenhouse, Lever, Ashby, Workday, iCIMS, SuccessFactors, Taleo, Oracle, SmartRecruiters, Workable, Jobvite, BambooHR, Breezy, JazzHR, Eightfold, Paylocity, Dayforce, Rippling and Handshake, and on most plain HTML application forms on company career sites.

<img src="docs/screenshots/fill.png" alt="Fairplane's panel on an application form after one click: nine of eleven fields filled, a warning that this job was applied to before, and the two questions that still need an answer">

<table><tr>
<td><img src="docs/screenshots/applications.png" alt="The applications log, listing each job with its company, the resume attached and whether it was submitted"></td>
<td><img src="docs/screenshots/setup.png" alt="The welcome screen of the three-minute setup"></td>
</tr></table>

All screenshots use a made-up profile.

## Install

Get Fairplane from the **[Chrome Web Store](https://chromewebstore.google.com/detail/mgfgglbpkbgagplmdiohnlokabaggpkp)** and click **Add to Chrome**. The store copy updates by itself. Edge and Brave can install from the Chrome Web Store too.

### From GitHub

A new version reaches GitHub a few days before the store finishes reviewing it. To run it sooner, or in a browser that can't use the Chrome Web Store, add it yourself. It takes about two minutes. These steps are for Chrome; Edge, Brave and other Chromium browsers have the same options.

**[Download Fairplane.zip](https://github.com/yypark120/fairplane/releases/latest/download/Fairplane.zip)**

1. **Unzip the download.** On a Mac, double-click `Fairplane.zip`. On Windows, right-click it and choose **Extract All**. You get a folder named `Fairplane`.
2. **Move the `Fairplane` folder somewhere permanent,** such as your Documents folder. Chrome runs the extension from this folder, so if you delete it or empty your Downloads, the extension stops working.
3. **Open the extensions page.** Type `chrome://extensions` in the address bar and press Enter. (In Edge, `edge://extensions`.)
4. **Turn on Developer mode** with the switch at the top right of that page.
5. **Click Load unpacked** at the top left, select the `Fairplane` folder, and click **Select**.
6. **Pin it.** Click the puzzle-piece icon to the right of the address bar, then the pin next to Fairplane.

### Setup

When you install it, a setup screen opens in a new tab. It takes about three minutes:

- **Upload your resume.** The PDF or Word file is read on your computer (PDFs with a bundled copy of pdf.js) and fills in your contact details, education and work history. Check each field and fix anything it got wrong.
- **What a resume doesn't say.** Address, work authorization, sponsorship, availability, and the voluntary self-identification questions (gender, race, veteran and disability status, and others). Each self-ID question defaults to "I don't wish to answer".
- **Your data.** How storage works (see Privacy below).

To see the setup again, click **Setup guide** at the top of the extension's page, or in the toolbar menu.

### Updating

The store copy updates on its own. For a copy from GitHub, download the new `Fairplane.zip`, unzip it, and replace the old `Fairplane` folder with the new one in the same place. Fairplane notices the new files and reloads itself the next time Chrome starts; to apply it right away, open `chrome://extensions` and click the circular reload arrow on the Fairplane card. Your profile and applications log are kept, as long as the folder stays where it was.

A copy from GitHub checks for a new release twice a day. When one is out, the toolbar menu says "Version X is out", and Settings → Version shows it next to your version.

If you know Git, you can clone the repository instead and load its `extension/` folder.

The store copy and a GitHub copy are separate extensions with separate data. To move from one to the other, click **Back up everything** under Settings → Data, then **Restore a backup** in the other copy.

## Using it

- **Fill a form.** On an application, click **Fill form** (bottom right at first) or press **⌥⇧F**. Drag the button or the panel's header to move it: six spots appear, top, middle and bottom on either side, and it drops into the nearest. With the button or header focused, the arrow keys move it between spots. Every page uses the spot you pick. On a page where the button doesn't show, click the toolbar icon. The panel lists what still needs you, required fields first; **⌥⇧N** jumps to the next one. **Check fields** reads every answer back from the page before you submit.
- **Multi-page applications.** On Workday, iCIMS, Taleo and similar sites, each new step is filled when it loads. Repeating sections such as "Add work experience" and "Add education" are filled from the work history in your profile.
- **Next step on Workday.** When a Workday step has nothing required left empty, Fairplane clicks **Save and Continue** and fills the next step, so one click on Fill form takes you to the review page. It stops on any step that still needs you or shows an error. It never clicks **Submit**: you read the review page and send the application yourself. Turn it off with **Go to the next step when nothing required is left** in Settings.
- **Resumes.** Add one resume or several in the **Profile** tab. For each posting, the extension compares the job title and posting text with each resume's text and with the role families it belongs to, and attaches the closest match. "Use for" keywords that appear in a job title win outright, and a **Default resume** covers postings that match nothing. You can switch resumes in the panel at any time.
- **Saved answers.** When you type an answer to a question the extension didn't know, leave **Remember this answer** checked and it fills the same question next time. Answers that name a company are reused only for that company. Edit or delete them in **Saved answers**.
- **Applications log.** Each form you fill is logged with the company, job title, link, date and the resume attached. The job details come from the posting itself: company, role, pay, location, on-site or remote, job type, the date posted and the deadline. When you open a posting on a supported job site, the extension notes those details from the page, and adds them to the application when you fill it, since application forms often leave them out. It also matches a posting to a form on another site at the same company, as with Handshake's **Apply externally**. Dates shown as "N days ago" are marked as approximate. Click an application to see them; any field can be corrected there. Sign-in pages, thank-you screens and test forms that got logged by mistake are left out of the counts, and the summary offers to review or delete them. When you submit, the log keeps the answers you sent and marks the application submitted once the confirmation page appears. Before you fill a job you've already applied to, or another job at the same company, the panel says so. Export the log as CSV or JSON, or import past applications so duplicate checks include them.
- **Stages and results.** When you hear back, set an application to Assessment, Interview, Offer, Rejected or Withdrawn. **Results by resume** then shows, for each resume, how many applications you sent, how many moved forward and how many reached an interview or offer, so you can see which version works best.
- **Backup.** **Back up everything** in Settings saves your profile, resumes, applications, saved answers and settings to one file. **Restore a backup** loads it on another computer or browser, or after reinstalling. The setup screen offers the same restore.
- **Cover letters.** Write a template once in Settings with placeholders such as `{company}` and `{title}`. On a cover-letter field, **Use template** inserts it, or attaches it as a PDF named after you and the company when the field is a file upload.

## Privacy

- Your profile, resumes, applications log, saved answers and settings are stored in Chrome's extension storage on your computer. There is no account, server, analytics or telemetry.
- Nothing you enter leaves your computer. The store copy makes no network requests. A copy from GitHub asks GitHub for the latest release version up to twice a day, and sends nothing else.
- Until you set up a profile, the extension fills nothing: it opens setup instead.
- Web pages can't read the extension's files, and a page's scripts can't start a fill or read your answers. The exception is **Allow scripts on the page to start a fill** in Settings, for browser-automation tools. It's off by default.
- When you install it, the extension can only run on the job sites listed above. The toolbar button and **⌥⇧F** work on any other page you use them on, through Chrome's per-click access.
- To have the button appear by itself on company career pages too, turn on **Also on company career sites** in Settings. Chrome then asks you to allow access to all sites. Turning the setting off gives that access back.
- Back up before uninstalling: removing the extension deletes its storage.

The full policy is in [PRIVACY.md](PRIVACY.md).

## Advanced: profile file and folder resumes

The Profile tab saves a JSON profile in the browser. **Export JSON** shows the full format, including settings the form doesn't cover: the exact wording accepted for each answer, and approved essay answers in `answer_bank` that fill matching prompts. Edit the file and load it back with **Load JSON**.

You can also keep the profile and resumes in the extension folder (the unzipped `Fairplane` folder, or `extension/` in a clone), which suits people who manage several resume versions in files. Copy `profile.example.json` to `profile.json` in that folder, put PDFs in a `resumes` folder inside it, and list them under `resume.variants`. `routing.json` then picks between them by job title and posting wording. Both paths are git-ignored. A profile saved in the browser takes priority over the folder file. When you update, copy `profile.json` and `resumes` into the new folder.

## Files

```
.github/workflows/      ci.yml runs every test on each push; release.yml publishes a release when the version changes
extension/
  manifest.json         MV3 manifest
  place.js              the six spots the on-page button and panel can be dragged to, shared by both
  stub.js               small script on job sites and job-like HTTPS pages: on-page button, loads the engine on demand
  content.js            the engine: field discovery, label matching, repeating sections, panel, launcher
  track.js              company and job detection, confirmation-page check, resume matching, cover-letter PDF writer
  background.js         serves profile, rules and files to the engine; applications log; update check
  apps.html/.css/.js    Applications, Profile, Saved answers, Settings, and the setup screen
  profile.js            resume parsing (PDF and .docx) and the profile form
  roles.json            role families used to match resumes to postings
  fieldmap.json         question rules (label regex → profile answer) and per-site settings
  routing.json          title and wording rules for folder resumes
  profile.example.json  profile template
  popup.html/.js        fallback for pages extensions can't run on
  theme.js, fonts/      theme bootstrap, IBM Plex Sans and Plex Mono, and Fraunces for large numerals (all OFL)
  vendor/pdfjs/         pdf.js 4.10.38 (Apache-2.0), used to read resume PDFs
claude/                 snippets a browser-automation agent can run on a page to fill or verify (needs the automation setting)
docs/screenshots/       README images
store/                  Chrome Web Store listing text, images and publishing steps
PRIVACY.md              privacy policy (also used by the store listing)
test/
  rules_test.mjs        offline checks for question rules and routing
  validate_roles.mjs    checks roles.json
  browser_test.mjs      loads the extension in headless Chromium and fills a mock application and saved job-site forms
  fixtures/             the mock application, forms captured from Greenhouse, Lever and Ashby, and four Workday steps
  screenshots.mjs       regenerates docs/screenshots/ and store/ with a made-up profile
  build_harness.py      builds a stand-alone engine for testing on a page
```

## Contributing

Adding an industry, a job site or a question is mostly a data change. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Design

The icon is a boarding pass: a dark ticket with notches at the tear line, an amber plane and a stub. The Applications page borrows from airport wayfinding. Its headline counts hang in a yellow overhead sign with black pictograms, as Schiphol's signs do, and each application in the list is a one-row boarding pass with the employer's three-letter code (job-site names such as Handshake get no code, and codes that spell something rude are skipped), the role, and a tear-off stub with the date and status. The numbers beside the list sit on one logbook page: ruled entries for the latest applications, a totals line, a remark, applications sent per week, and a status bar whose legend filters the list. Opening an application shows it as a full boarding pass: you to the employer's three-letter code, the job's details in Plex Mono, and a tear-off stub with the status and actions. The toolbar panel is a boarding pass too, with the employer, role, pay and location read from the page, the resume as your seat, and a Dashboard button. The rest is warm paper with a faint grain behind frosted glass, with an amber accent taken from the icon. Text is set in IBM Plex Sans, with Plex Mono for ticket data such as dates and codes, and big numbers in Fraunces. Statuses are colored stamps on the passes and colored dots in the logbook. Applications you started but haven't sent get a blinking "Final call" on the overhead sign, a rosette marks an offer, and an amber chip with a flame counts a streak of weeks with applications sent. The floating Fill form button on application pages is a small ticket: an amber tab with a plane, the keyboard shortcut, and a tear-off stub that hides it. On Auto, the theme follows the page's own background rather than the system setting, because application forms are almost always white. With **Reduce transparency** turned on in the system settings, the glass becomes solid. Text meets WCAG 2.1 AA contrast in both themes, the panel and launcher work from the keyboard, and animation turns off when the system asks for reduced motion.

## License

MIT. IBM Plex and Fraunces are under the SIL Open Font License 1.1. pdf.js is under the Apache License 2.0. The plane in the icon is the "flight" glyph from Google's Material Icons, also Apache License 2.0.
