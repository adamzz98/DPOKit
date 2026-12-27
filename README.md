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
**Covered (18)**

| Country | Instruments | Status | Rules | Double-checked | Not addressed | Unknown | Read on |
|---|---|---|---|---|---|---|---|
| Algeria | Law No. 18-07 of 10 June 2018 on the protection of natural persons in the processing of personal data<br>Law No. 25-11 of 24 July 2025 amending and supplementing Law No. 18-07 of 10 June 2018 on the protection of natural persons in the processing of personal data | in force | 23 | 21 | 0 | 0 | 2026-12-27 |
| Bahrain | Law No. (30) of 2018 issuing the Personal Data Protection Law<br>Decree No. (78) of 2019 naming the administrative body that exercises the duties and powers of the Personal Data Protection Authority<br>Order No. (42) of 2022 of the Minister of Justice, Islamic Affairs and Waqf on the transfer of personal data outside the Kingdom of Bahrain<br>Order No. (43) of 2022 of the Minister of Justice, Islamic Affairs and Waqf setting the requirements for the technical and organisational measures that protect personal data<br>Order No. (44) of 2022 of the Minister of Justice, Islamic Affairs and Waqf on the rules and procedures for notifying the Personal Data Protection Authority and for requesting and deciding prior authorisation of processing<br>Order No. (45) of 2022 of the Minister of Justice, Islamic Affairs and Waqf setting the rules and procedures for processing sensitive personal data<br>Order No. (46) of 2022 of the Minister of Justice, Islamic Affairs and Waqf on data protection guardians<br>Order No. (47) of 2022 of the Minister of Justice, Islamic Affairs and Waqf setting the fees for entry in the Data Protection Guardians Register and for its renewal, and the cases of exemption and refund<br>Order No. (48) of 2022 of the Minister of Justice, Islamic Affairs and Waqf on the rights of the personal data subject<br>Order No. (49) of 2022 of the Minister of Justice, Islamic Affairs and Waqf on the procedures and rules for filing and deciding complaints about breaches of the Personal Data Protection Law<br>Order No. (50) of 2022 of the Minister of Justice, Islamic Affairs and Waqf setting the controls and safeguards for keeping confidential the data on bringing and conducting criminal proceedings and on the judgments given in them<br>Order No. (51) of 2022 of the Minister of Justice, Islamic Affairs and Waqf on the conditions for creating registers of personal data that are open to the public<br>Order No. (80) of 2025 of the Minister of Justice, Islamic Affairs and Waqf adding a new Article (3) bis to Order No. (48) of 2022 on the rights of the personal data subject | in force | 40 | 36 | 0 | 1 | 2026-12-27 |
| Comoros | Law No. 14-029/AU on the protection of personal data (Loi portant protection des données à caractère personnel), adopted by the Assembly of the Union on 26 June 2014<br>Law No. 21-012/AU of 25 June 2021 on cybersecurity and the fight against cybercrime in the Union of the Comoros, promulgated by Decree No. 22-003/PR of 18 January 2022 | status unclear<br>in force | 17 | 17 | 2 | 0 | 2026-12-27 |
| Djibouti | Law No. 019/AN/23/9ème L adopting the Digital Code (Loi n° 019/AN/23/9ème L portant Code Numérique), done at Djibouti on 6 July 2025<br>Digital Code (Code du Numérique) adopted by Law No. 019/AN/23/9ème L, in particular Book One: Protection of personal data (arts. 2-156) | in force<br>status unclear | 25 | 18 | 0 | 1 | 2026-12-27 |
| Egypt | Law No. 151 of 2020 promulgating the Personal Data Protection Law<br>Minister of Communications and Information Technology Decree No. 816 of 2025 issuing the Executive Regulations of the Personal Data Protection Law promulgated by Law No. 151 of 2020 | in force | 29 | 28 | 0 | 0 | 2026-12-27 |
| Jordan | Personal Data Protection Law No. (24) of 2023<br>Data Disclosure Regulation No. (28) of 2025<br>Security, Technical and Organizational Measures Instructions of 2025<br>Instructions on the Register of Data Protection Controllers, Processors and Officers<br>Criteria for Accrediting the Personal Data Protection Officer | in force<br>status unclear | 28 | 25 | 0 | 2 | 2026-12-27 |
| Kuwait | Data Privacy Protection Regulation (version 2.5), attached to Decision No. 26/2024 of the Chairman of the Board of the Communication and Information Technology Regulatory Authority<br>Decision No. 26/2024 of 7 February 2024 issuing the Data Privacy Protection Regulation | in force | 15 | 15 | 1 | 1 | 2026-12-27 |
| Lebanon | Law No. 81 of 10 October 2018 on Electronic Transactions and Personal Data | in force | 15 | 15 | 4 | 0 | 2026-12-27 |
| Mauritania | Law No. 2017-020 of 22 July 2017 on the protection of personal data<br>Decree No. 2022-13 of 18 February 2022 on the composition, organisation and operation of the Personal Data Protection Authority<br>Internal Rules of the Personal Data Protection Authority (23 October 2023)<br>Deliberation No. 004/2025, as amended, setting the conditions and procedural rules for transferring personal data abroad<br>Deliberation No. 005/2025, as amended, on the minimum conditions for using cloud services abroad | in force | 23 | 15 | 4 | 0 | 2026-12-27 |
| Morocco | Law No. 09-08 on the protection of natural persons with regard to the processing of personal data, promulgated by Dahir No. 1-09-15 of 22 Safar 1430 (18 February 2009)<br>Decree No. 2-09-165 of 25 Joumada I 1430 (21 May 2009) implementing Law No. 09-08 on the protection of natural persons with regard to the processing of personal data | in force | 23 | 17 | 4 | 0 | 2026-12-27 |
| Oman | Royal Decree No. 6/2022 promulgating the Personal Data Protection Law<br>Royal Decree No. 68/2026 amending some provisions of the Personal Data Protection Law<br>Ministerial Decision No. 34/2024 issuing the Executive Regulations of the Personal Data Protection Law<br>Ministerial Decision No. 6/2025 amending Ministerial Decision No. 34/2024 issuing the Executive Regulations of the Personal Data Protection Law<br>Ministerial Decision No. 448/2025 setting the fees for the personal data processing permit | in force | 20 | 20 | 0 | 1 | 2026-12-28 |
| Palestine | Decree-Law No. (24) of 2026 on the Protection of Personal Data | in force | 18 | 18 | 1 | 10 | 2026-12-27 |
| Qatar | Law No. (13) of 2016 on Personal Data Privacy Protection<br>Cabinet Decision No. (1) of 2018 extending the period for those subject to Law No. (13) of 2016 on Personal Data Privacy Protection to regularise their position<br>Amiri Decision No. (1) of 2021 establishing the National Cyber Security Agency<br>Personal Data Breach Notifications - Guidelines for Regulated Entities (PDPPL-02050217E, version 2.0, September 2022)<br>Individuals' Rights - Guidelines for Regulated Entities (PDPPL-02050205E, version 2.0, September 2022)<br>Record of Processing Activities - Guidelines for Regulated Entities (PDPPL-02050212E, version 2.0, September 2022)<br>Special Nature Processing - Guidelines for Regulated Entities (PDPPL-02050215E, version 2.0, September 2022) | in force | 21 | 20 | 1 | 2 | 2026-12-27 |
| Saudi Arabia | Personal Data Protection Law (Royal Decree M/19 of 9/2/1443 AH) - text as first published<br>Amendments to the Personal Data Protection Law (Royal Decree M/148 of 5/9/1444 AH)<br>Implementing Regulation of the Personal Data Protection Law (SDAIA President's Decision 1516 of 19/2/1445 AH)<br>Regulation on Personal Data Transfer outside the Kingdom (SDAIA President's Decision 1840 of 27/2/1446 AH)<br>Regulation on Personal Data Transfer outside the Kingdom (SDAIA President's Decision 1517 of 19/2/1445 AH) - 2023 text<br>The Rules Governing the National Register of Controllers Within the Kingdom (SDAIA)<br>Rules for Appointing Personal Data Protection Officer (SDAIA, Version 1.0, August 2024)<br>Council of Ministers Decision 98 of 7/2/1443 AH approving the Personal Data Protection Law | in force<br>status unclear | 20 | 19 | 0 | 1 | 2026-12-27 |
| Somalia | Data Protection Act, Law No. 005 of 2023 | in force | 15 | 0 | 1 | 1 | 2026-12-27 |
| Syria | Personal Data Protection Law No. 12 of 2024<br>Executive Instructions of Personal Data Protection Law No. 12 of 2024 (Council of Ministers Decision No. 29/M.W) | status unclear | 23 | 23 | 0 | 0 | 2026-12-27 |
| Tunisia | Organic Law No. 2004-63 of 27 July 2004 on the protection of personal data<br>Decree No. 2007-3004 of 27 November 2007 setting the conditions and procedures for declaring and authorising the processing of personal data<br>Decree No. 2007-3003 of 27 November 2007 setting the operating rules of the National Authority for the Protection of Personal Data | in force | 34 | 32 | 3 | 0 | 2026-12-27 |
| United Arab Emirates | Federal Decree-Law No. (45) of 2021 on the Protection of Personal Data<br>Federal Decree-Law No. (44) of 2021 Establishing the UAE Data Office | in force | 14 | 14 | 2 | 1 | 2026-12-27 |

- Egypt: the Executive Regulations were read from a stamped gazette scan hosted on a commercial website, and that copy was not compared with the regulator's own. It was not checked whether Law 151 was amended after 2020.
- Kuwait: only the CITRA Data Privacy Protection Regulation, which applies to telecom and internet service providers licensed by CITRA. No comprehensive law for other businesses was found (per secondary sources).
- Somalia: the Act was read in Somali and in English, and the two official versions differ. A second reader checked every rule and every figure, but no rule is counted as double-checked, because the Somali wording could not be confirmed by a reader of Somali.
- United Arab Emirates: the federal Decree-Law only. Its Executive Regulations were not retrieved, so the breach-notification period and the penalties are not in this pack. The DIFC and ADGM free zones are not covered. Press and law-firm reports say a new federal authority replaces the UAE Data Office from 1 January 2027; no official text was found, so the pack still names the UAE Data Office.

**Not covered (official text not retrieved):** none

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
- A second, independent pass re-reads each cited article against the saved text. Rules that passed are marked `verified`; the table above shows how many did in each country. A rule stays unconfirmed after that pass when the printed text is unclear, contradicts itself, or says different things in its two language versions; the rule then states both readings.
- Every rule stays marked `unreviewed` until a lawyer admitted in that country reviews it.
- Where the text does not settle something, the pack says `unknown` and why.

See [docs/law-pack-guide.md](docs/law-pack-guide.md).

## Limits

- It is a static scan of code and config. It does not see the live database, the running site, or settings stored outside the repository.
- Field detection works on names. It can miss personal data in oddly named columns, and a matching name is not proof.
- Organisational duties, such as appointing a DPO, registering with the regulator, or having a breach procedure, do not show in code. The report lists them as questions.
- Laws change. Each pack records the date its text was read.
- In the Arabic report, the short "deadline" and "threshold" lines and the explanations beside article numbers are still in English in this version. The rule itself is in Arabic.
- "Status unclear" in the table means the text was read but it could not be confirmed that the instrument is applied today; the report says so at the top of that country's section.

## Contributing

Corrections to a law pack are the most valuable contribution, especially from lawyers and working DPOs: cite the article and the official source. To add or fix a pack, follow [docs/law-pack-guide.md](docs/law-pack-guide.md) and run `npm run validate` and `npm test`.

## License

MIT
