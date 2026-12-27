# DPOKit

[العربية](README.ar.md)

An open-source toolkit that shows a data protection officer (DPO) what personal data a software project holds, who receives it, and what the data-protection laws of the covered Arab countries ask for, with the article number next to every rule.

A developer runs it on the code. The DPO reads the report.

> DPOKit is a technical tool, not legal advice. Its rules are written from official legal texts and have **not yet been reviewed by lawyers**. It never says a project is compliant or non-compliant.

## What it does

1. **Understands the project.** Your coding agent reads the code and asks a few questions: what the business does, who it serves, in which countries.
2. **Scans the code.** A deterministic, offline scanner lists database fields that look like personal data, forms that collect it, third-party services that receive it, storage, hosting, consent mechanisms and privacy pages. It reads no secrets and no stored data, and it changes nothing in your project.
3. **Reads what a scanner cannot.** The agent follows the scanner's open points, for example trackers configured in a database instead of in code.
4. **Writes the report.** For each country you operate in: what the law asks for under 14 headings, each rule tied to its article and official source, next to what was found in your project and the questions only the DPO can answer. It ends with a draft record of processing activities.

Run it again later and the report shows what changed since the last scan.

## Coverage

A country is included only when its official legal text was retrieved and read. Countries whose text could not be retrieved are left out instead of being filled in from secondary sources.

<!-- coverage:start -->
**Covered (3)**

| Country | Instruments | Status | Rules | Double-checked | Not addressed | Unknown | Read on |
|---|---|---|---|---|---|---|---|
| Algeria | Law No. 18-07 of 10 June 2018 on the protection of natural persons in the processing of personal data<br>Law No. 25-11 of 24 July 2025 amending and supplementing Law No. 18-07 of 10 June 2018 on the protection of natural persons in the processing of personal data | in force | 23 | 21 | 0 | 0 | 2026-12-27 |
| Kuwait | Data Privacy Protection Regulation (version 2.5), attached to Decision No. 26/2024 of the Chairman of the Board of the Communication and Information Technology Regulatory Authority<br>Decision No. 26/2024 of 7 February 2024 issuing the Data Privacy Protection Regulation | in force | 15 | 15 | 1 | 1 | 2026-12-27 |
| Lebanon | Law No. 81 of 10 October 2018 on Electronic Transactions and Personal Data | in force | 15 | 15 | 4 | 0 | 2026-12-27 |

- Kuwait: only the CITRA Data Privacy Protection Regulation, which applies to telecom and internet service providers licensed by CITRA. No comprehensive law for other businesses was found (per secondary sources).

**Not covered (official text not retrieved):** Bahrain, Comoros, Djibouti, Egypt, Jordan, Mauritania, Morocco, Oman, Palestine, Qatar, Saudi Arabia, Somalia, Syria, Tunisia, United Arab Emirates

**No comprehensive law found (per secondary sources):** Iraq, Libya, Sudan, Yemen
<!-- coverage:end -->

Free-zone regimes (DIFC, ADGM, QFC) are not covered.

## Use it

Requires Node.js 22 or later. No dependencies, no network, no account.

```
git clone <this repository>
cd dpokit
npm run scan -- /path/to/your/project --out /path/to/your/project/.dpokit/findings.json
npm run report -- --findings /path/to/your/project/.dpokit/findings.json --countries EG,SA --lang ar --out /path/to/your/project/.dpokit/report.ar.md
```

As an agent skill, the same steps run inside your coding agent, which also does the reading in step 3. The skill is in [`skills/dpokit`](skills/dpokit/SKILL.md) and follows the Agent Skills format; the repository is also laid out as a Claude Code plugin.

## How the rules are sourced

- Only the official text: from the official gazette, the regulator, or the responsible ministry. Where the official text was read in an official translation, or as a gazette copy hosted by a third party such as a university legal database, the pack and the report say so. Law-firm articles and trackers are used to find a text, never as a source.
- Every rule carries its article number, the official link, and the date the text was read.
- Rules are written in our own words. Law texts are not redistributed.
- A second, independent pass re-reads each cited article against the saved text. Rules that passed are marked `verified`; the table above shows how many did in each country.
- Every rule stays marked `unreviewed` until a lawyer admitted in that country reviews it.
- Where the text does not settle something, the pack says `unknown` and why.

See [docs/law-pack-guide.md](docs/law-pack-guide.md).

## Limits

- It is a static scan of code and config. It does not see the live database, the running site, or settings stored outside the repository.
- Field detection works on names. It can miss personal data in oddly named columns, and a matching name is not proof.
- Organisational duties, such as appointing a DPO, registering with the regulator, or having a breach procedure, do not show in code. The report lists them as questions.
- Laws change. Each pack records the date its text was read.

## Contributing

Corrections to a law pack are the most valuable contribution, especially from lawyers and working DPOs: cite the article and the official source. To add or fix a pack, follow [docs/law-pack-guide.md](docs/law-pack-guide.md) and run `npm run validate` and `npm test`.

## License

MIT
