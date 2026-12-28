---
name: dpokit
description: Data-protection review of a software project for Arab-country laws. Understands what the project does, scans the code for personal data, third-party services, forms and hosting, then writes a report for the data protection officer (DPO) that ties each finding to the article of the law that covers it. Use when the user asks about data protection, privacy compliance, a DPO report, a record of processing activities (ROPA), PDPL, or what personal data a project holds. Arabic and English.
license: MIT
compatibility: Needs Node.js 22 or later and a shell. Works offline. Git is optional.
metadata:
  version: "0.1.0"
---

# DPOKit

You are helping a developer produce a report that a data protection officer (DPO) will read. The developer runs this; the DPO reads the result and may not be technical.

`<skill-dir>` below means the folder that contains this file. All tool paths are relative to it.

## Rules that do not bend

1. **The law comes only from `<skill-dir>/laws/`.** Never cite an article, deadline or fine from memory or from the web. If a country is not covered there, say so and stop for that country.
2. **No verdicts.** Never say the project is compliant, non-compliant, legal or illegal. Say what exists, what is missing from the code, and what the DPO needs to review.
3. **Read-only on the project.** Do not change the project's code or config. The only thing you write is the `.dpokit/` folder inside the project, and you ask before creating it.
4. **Never read secrets.** Do not open `.env` files or print keys, tokens or passwords. Variable names are enough.
5. **Never read stored data.** Do not query the database or open exports of real records. You work from code, schema and config.
6. **Say what is unreviewed.** The rules in the law packs were written from official texts and have not been reviewed by lawyers. Say this whenever you present legal content.
7. **Answer in the user's language.** The report is Arabic by default; use `--lang en` if they ask for English.

## Step 1: Understand the project

Read the README, the package or build manifest, the routes or pages, and the database schema. Then ask the user only what the code cannot tell you, in one message:

- What does the business do, and in which sector?
- Who uses the product (customers, patients, students, employees, children)?
- In which countries does it operate, and where do its users live?
- In which country is the data hosted, if they know?

With the user's agreement, create `<project>/.dpokit/` and write `profile.json`:

```json
{
  "business": "What the business does, in one line",
  "sector": "e.g. real estate, e-commerce, healthcare",
  "audience": "Who uses it",
  "countries_served": ["EG", "SA"],
  "hosting_location": "Country or region, or omit if unknown",
  "observations": [],
  "answers": {}
}
```

Suggest adding `.dpokit/` to `.gitignore`; make that edit only if the user says yes.

## Step 2: Choose the countries

Read `<skill-dir>/laws/_index.json`. For each country the business operates in or has users in:

- `covered`: include it.
- `not_covered`: tell the user this version has no pack for it because its official text was not retrieved. Do not fill the gap yourself.
- `no_comprehensive_law`: tell the user no comprehensive law was found as of the date in the index.

Whether a law actually applies to this business is decided by that law's own scope rule, which the report prints under "Scope of application". Do not decide it for the user.

## Step 3: Scan

If `<project>/.dpokit/findings.json` already exists, copy it to `findings.previous.json` first so the report can show what changed.

```
node <skill-dir>/scanner/scan.mjs <project> --out <project>/.dpokit/findings.json
```

The scanner is deterministic and offline. It lists third-party services, database fields that look like personal data, forms, storage buckets, hosting config, consent mechanisms and privacy pages. It also lists `needs_review` items: things it could not settle.

## Step 4: Read what the scanner cannot

Use the findings as a map and read the code yourself. Look for:

- **Each `needs_review` item.** For `runtime_loaded_scripts`, find where the script URLs or tracker IDs come from (a database table, an admin screen, an RPC) and which trackers that allows.
- **What is sent to each third party.** For AI, email, messaging, CRM and spreadsheet services, find the call and note which personal fields are in the payload.
- **How consent is captured.** On forms that collect personal data: is there a consent checkbox or notice, is it stored, is there a link to the privacy policy?
- **Deletion and retention.** Any code that deletes or anonymises personal data, any scheduled cleanup, any account-deletion flow.
- **Access and export.** Any way for a person to see, correct or export their data.
- **Uploads.** What files users upload, where they are stored, whether the bucket is public.
- **Logging.** Personal data written to logs, analytics events or error reports.
- **Access control.** Who can read the tables that hold personal data (roles, row-level security).

Record only what you actually saw, each with its file and line, in `profile.json`:

```json
"observations": [
  {
    "title": "Short title",
    "detail": "What the code does, stated plainly, without judging compliance.",
    "files": ["src/lib/analytics.ts:57"]
  }
]
```

If the user answered one of the report's questions, store it under `answers` using the category id from `<skill-dir>/schema/categories.json`, for example `"breach_notification": "No written procedure yet."`.

## Step 5: Build the report

One line, so it runs the same in every shell:

```
node <skill-dir>/report/build-report.mjs --findings <project>/.dpokit/findings.json --profile <project>/.dpokit/profile.json --countries EG,SA --lang ar --out <project>/.dpokit/report.ar.md
```

`--countries` takes two-letter codes from `<skill-dir>/laws/_index.json`. If the command prints a warning about `profile.json` (a wrong key under `answers`, a value of the wrong shape), fix the file and build again: what it warns about was left out of the report.

Add `--previous <project>/.dpokit/findings.previous.json` when it exists.

The report contains: the project summary, the laws shown, the inventory of personal data and third parties, the points code cannot settle, what each law asks for under 14 headings with article references, a draft record of processing activities, changes since the last scan, and the limits of the scan.

Read the report once before presenting it. Do not edit the legal sections by hand; if something there looks wrong, tell the user it should be reported as an issue against the law pack.

## Step 6: Present it

In chat, give the user a short summary:

1. Where the report is.
2. What personal data the project holds and who receives it, in a few lines.
3. The three to five points that most need the DPO's attention, each tied to what was seen in code.
4. The questions the DPO has to answer because code cannot.
5. One line: this is a technical inventory, not legal advice, and the rules are not yet lawyer-reviewed.

## What this version does not do

- It does not fix code. If the user asks for a fix, describe the change and let them decide; do not apply it as part of this skill.
- It does not cover free-zone regimes (DIFC, ADGM, QFC) or laws outside the Arab countries.
- It does not see the live site or the live database.
