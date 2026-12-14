# Fairplane privacy policy

Last updated: December 13, 2026

Fairplane is a browser extension that fills job applications from a profile you enter. This policy covers the extension as published on the Chrome Web Store and on GitHub.

## What the extension stores

- Your profile: contact details, education, work history, and answers to common application questions, including the voluntary self-identification questions if you fill them in.
- The resume files you upload.
- A log of the applications you fill: company, job title, link, date, the resume attached, and the answers you sent.
- Details of job postings you open on the supported job sites (pay, location, on-site or remote, job type, date posted, deadline), kept for 45 days so they can be added to an application when you fill it.
- Answers you choose to save for questions the extension didn't know, and your settings.

All of it is kept in Chrome's extension storage on your computer.

## What leaves your computer

Nothing you enter. The copy from the Chrome Web Store makes no network requests. A copy installed from GitHub makes one kind: up to twice a day it asks GitHub's public API (api.github.com) for the latest release version, so it can tell you an update is out. That request carries no profile, resume or application data; GitHub sees it the way it sees any web request, including your IP address. The extension has no server, account, analytics, telemetry or advertising, and the developer receives no data from it. Your information reaches an employer only when you submit an application form yourself, and the extension never clicks submit.

## Access to web pages

The extension reads application pages to find form fields and fill them, and reads job postings on the supported job sites for the details listed above. By default it runs only on the job sites listed in the README, and on any other page only when you click the toolbar button or press the shortcut there. If you turn on **Also on company career sites** in Settings, Chrome asks you to allow access to all HTTPS sites so the Fill form button can appear on company career pages; turning the setting off removes that access. Web pages can't read your stored data. One setting, **Allow scripts on the page to start a fill**, lets browser-automation tools start a fill; it is off by default.

## Sale and sharing

Your data is not sold, transferred to anyone, or used for any purpose other than filling forms you choose to fill.

## Deleting your data

Delete applications and saved answers in Settings, or remove the extension: Chrome deletes its storage when it is uninstalled. Use **Back up everything** in Settings first if you want to keep it.

## Contact

Questions about this policy: open an issue at https://github.com/yypark120/fairplane/issues.
