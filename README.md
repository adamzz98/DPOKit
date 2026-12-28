# DPOKit

[العربية](README.ar.md)

An open-source toolkit that shows a data protection officer (DPO) what personal data a software project holds, who receives it, and what the data-protection laws of the covered Arab countries ask for, with the article number next to every rule.

A developer runs it on the code. The DPO reads the report.

> DPOKit is a technical tool, not legal advice. Its rules are written from official legal texts and have **not yet been reviewed by lawyers**. It never says a project is compliant or non-compliant.

## Who it is for

- **Data protection officers and privacy teams.** A first inventory of a product's personal data and a per-law checklist with article numbers, without reading the code or interviewing every developer. It gives you the questions to ask and a draft record of processing activities to start from.
- **Developers and solo builders,** including people who built a site or an app with an AI coding tool and have no privacy background. Before you launch, see what personal data your project collects, which outside services receive it, and what the law in your users' countries asks for.

It is a strong starting point, not the final answer. The decisions stay with the DPO and, where needed, a lawyer.

## What it does

1. **Understands the project.** Your coding agent reads the code and asks a few questions: what the business does, who it serves, in which countries.
2. **Scans the code.** A deterministic, offline scanner lists database fields that look like personal data, forms that collect it, third-party services that receive it, storage, hosting, consent mechanisms and privacy pages. It reads no secrets and no stored data, and it changes nothing in your project.
3. **Reads what a scanner cannot.** The agent follows the scanner's open points, for example trackers configured in a database instead of in code.
4. **Writes the report.** For each country you operate in: what the law asks for under 14 headings, each rule tied to its article and official source, next to what was found in your project and the questions only the DPO can answer. It ends with a draft record of processing activities.

Run it again later and the report shows what changed since the last scan.

To see the output before installing anything, read the sample report built from a made-up test project: [English](docs/sample/report.en.md), [Arabic](docs/sample/report.ar.md).

## Coverage

A country is included only when its official legal text was retrieved and read. Countries whose text could not be retrieved are left out instead of being filled in from secondary sources.

<!-- coverage:start -->
**Covered (18)**

| Country | Instruments | Status | Rules | Double-checked | Matched, text unclear | Not addressed | Unknown | Read on |
|---|---|---|---|---|---|---|---|---|
| Algeria | Law No. 18-07 of 10 June 2018 on the protection of natural persons in the processing of personal data<br>Law No. 25-11 of 24 July 2025 amending and supplementing Law No. 18-07 of 10 June 2018 on the protection of natural persons in the processing of personal data | in force | 29 | 9 | 10 | 0 | 0 | 2026-12-27 |
| Bahrain | Law No. (30) of 2018 issuing the Personal Data Protection Law<br>Decree No. (78) of 2019 naming the administrative body that exercises the duties and powers of the Personal Data Protection Authority<br>Order No. (42) of 2022 of the Minister of Justice, Islamic Affairs and Waqf on the transfer of personal data outside the Kingdom of Bahrain<br>Order No. (43) of 2022 of the Minister of Justice, Islamic Affairs and Waqf setting the requirements for the technical and organisational measures that protect personal data<br>Order No. (44) of 2022 of the Minister of Justice, Islamic Affairs and Waqf on the rules and procedures for notifying the Personal Data Protection Authority and for requesting and deciding prior authorisation of processing<br>Order No. (45) of 2022 of the Minister of Justice, Islamic Affairs and Waqf setting the rules and procedures for processing sensitive personal data<br>Order No. (46) of 2022 of the Minister of Justice, Islamic Affairs and Waqf on data protection guardians<br>Order No. (47) of 2022 of the Minister of Justice, Islamic Affairs and Waqf setting the fees for entry in the Data Protection Guardians Register and for its renewal, and the cases of exemption and refund<br>Order No. (48) of 2022 of the Minister of Justice, Islamic Affairs and Waqf on the rights of the personal data subject<br>Order No. (49) of 2022 of the Minister of Justice, Islamic Affairs and Waqf on the procedures and rules for filing and deciding complaints about breaches of the Personal Data Protection Law<br>Order No. (50) of 2022 of the Minister of Justice, Islamic Affairs and Waqf setting the controls and safeguards for keeping confidential the data on bringing and conducting criminal proceedings and on the judgments given in them<br>Order No. (51) of 2022 of the Minister of Justice, Islamic Affairs and Waqf on the conditions for creating registers of personal data that are open to the public<br>Order No. (80) of 2025 of the Minister of Justice, Islamic Affairs and Waqf adding a new Article (3) bis to Order No. (48) of 2022 on the rights of the personal data subject | in force | 44 | 27 | 8 | 0 | 1 | 2026-12-27 |
| Comoros | Law No. 14-029/AU on the protection of personal data (Loi portant protection des données à caractère personnel), adopted by the Assembly of the Union on 26 June 2014<br>Law No. 21-012/AU of 25 June 2021 on cybersecurity and the fight against cybercrime in the Union of the Comoros, promulgated by Decree No. 22-003/PR of 18 January 2022 | status unclear<br>in force | 19 | 3 | 8 | 2 | 0 | 2026-12-27 |
| Djibouti | Law No. 019/AN/23/9ème L adopting the Digital Code (Loi n° 019/AN/23/9ème L portant Code Numérique), done at Djibouti on 6 July 2025<br>Digital Code (Code du Numérique) adopted by Law No. 019/AN/23/9ème L, in particular Book One: Protection of personal data (arts. 2-156) | in force<br>status unclear | 38 | 15 | 8 | 0 | 1 | 2026-12-27 |
| Egypt | Law No. 151 of 2020 promulgating the Personal Data Protection Law<br>Minister of Communications and Information Technology Decree No. 816 of 2025 issuing the Executive Regulations of the Personal Data Protection Law promulgated by Law No. 151 of 2020 | in force | 35 | 15 | 10 | 0 | 0 | 2026-12-27 |
| Jordan | Personal Data Protection Law No. (24) of 2023<br>Data Disclosure Regulation No. (28) of 2025<br>Security, Technical and Organizational Measures Instructions of 2025<br>Instructions on the Register of Data Protection Controllers, Processors and Officers<br>Criteria for Accrediting the Personal Data Protection Officer | in force<br>status unclear | 33 | 17 | 9 | 0 | 2 | 2026-12-27 |
| Kuwait | Data Privacy Protection Regulation (version 2.5), attached to Decision No. 26/2024 of the Chairman of the Board of the Communication and Information Technology Regulatory Authority<br>Decision No. 26/2024 of 7 February 2024 issuing the Data Privacy Protection Regulation | in force | 17 | 5 | 9 | 1 | 1 | 2026-12-27 |
| Lebanon | Law No. 81 of 10 October 2018 on Electronic Transactions and Personal Data | in force | 18 | 7 | 6 | 4 | 0 | 2026-12-27 |
| Mauritania | Law No. 2017-020 of 22 July 2017 on the protection of personal data<br>Decree No. 2022-13 of 18 February 2022 on the composition, organisation and operation of the Personal Data Protection Authority<br>Internal Rules of the Personal Data Protection Authority (23 October 2023)<br>Deliberation No. 004/2025, as amended, setting the conditions and procedural rules for transferring personal data abroad<br>Deliberation No. 005/2025, as amended, on the minimum conditions for using cloud services abroad | in force | 28 | 7 | 8 | 4 | 0 | 2026-12-27 |
| Morocco | Law No. 09-08 on the protection of natural persons with regard to the processing of personal data, promulgated by Dahir No. 1-09-15 of 22 Safar 1430 (18 February 2009)<br>Decree No. 2-09-165 of 25 Joumada I 1430 (21 May 2009) implementing Law No. 09-08 on the protection of natural persons with regard to the processing of personal data | in force | 28 | 12 | 3 | 4 | 0 | 2026-12-27 |
| Oman | Royal Decree No. 6/2022 promulgating the Personal Data Protection Law<br>Royal Decree No. 68/2026 amending some provisions of the Personal Data Protection Law<br>Ministerial Decision No. 34/2024 issuing the Executive Regulations of the Personal Data Protection Law<br>Ministerial Decision No. 6/2025 amending Ministerial Decision No. 34/2024 issuing the Executive Regulations of the Personal Data Protection Law<br>Ministerial Decision No. 448/2025 setting the fees for the personal data processing permit | in force | 23 | 6 | 11 | 0 | 1 | 2026-12-28 |
| Palestine | Decree-Law No. (24) of 2026 on the Protection of Personal Data | in force | 21 | 8 | 8 | 1 | 10 | 2026-12-27 |
| Qatar | Law No. (13) of 2016 on Personal Data Privacy Protection<br>Cabinet Decision No. (1) of 2018 extending the period for those subject to Law No. (13) of 2016 on Personal Data Privacy Protection to regularise their position<br>Amiri Decision No. (1) of 2021 establishing the National Cyber Security Agency<br>Personal Data Breach Notifications - Guidelines for Regulated Entities (PDPPL-02050217E, version 2.0, September 2022)<br>Individuals' Rights - Guidelines for Regulated Entities (PDPPL-02050205E, version 2.0, September 2022)<br>Record of Processing Activities - Guidelines for Regulated Entities (PDPPL-02050212E, version 2.0, September 2022)<br>Special Nature Processing - Guidelines for Regulated Entities (PDPPL-02050215E, version 2.0, September 2022) | in force | 25 | 9 | 7 | 1 | 2 | 2026-12-27 |
| Saudi Arabia | Personal Data Protection Law (Royal Decree M/19 of 9/2/1443 AH) - text as first published<br>Amendments to the Personal Data Protection Law (Royal Decree M/148 of 5/9/1444 AH)<br>Implementing Regulation of the Personal Data Protection Law (SDAIA President's Decision 1516 of 19/2/1445 AH)<br>Regulation on Personal Data Transfer outside the Kingdom (SDAIA President's Decision 1840 of 27/2/1446 AH)<br>Regulation on Personal Data Transfer outside the Kingdom (SDAIA President's Decision 1517 of 19/2/1445 AH) - 2023 text<br>The Rules Governing the National Register of Controllers Within the Kingdom (SDAIA)<br>Rules for Appointing Personal Data Protection Officer (SDAIA, Version 1.0, August 2024)<br>Council of Ministers Decision 98 of 7/2/1443 AH approving the Personal Data Protection Law | in force<br>status unclear | 31 | 19 | 5 | 0 | 1 | 2026-12-27 |
| Somalia | Data Protection Act, Law No. 005 of 2023 | in force | 18 | 0 | 0 | 1 | 1 | 2026-12-27 |
| Syria | Personal Data Protection Law No. 12 of 2024<br>Executive Instructions of Personal Data Protection Law No. 12 of 2024 (Council of Ministers Decision No. 29/M.W) | status unclear | 27 | 7 | 7 | 0 | 0 | 2026-12-27 |
| Tunisia | Organic Law No. 2004-63 of 27 July 2004 on the protection of personal data<br>Decree No. 2007-3004 of 27 November 2007 setting the conditions and procedures for declaring and authorising the processing of personal data<br>Decree No. 2007-3003 of 27 November 2007 setting the operating rules of the National Authority for the Protection of Personal Data | in force | 38 | 19 | 8 | 3 | 0 | 2026-12-27 |
| United Arab Emirates | Federal Decree-Law No. (45) of 2021 on the Protection of Personal Data<br>Federal Decree-Law No. (44) of 2021 Establishing the UAE Data Office | in force | 18 | 7 | 4 | 2 | 1 | 2026-12-27 |

**Totals:** 18 countries, 65 official texts, 490 rules. Of these, 192 were double-checked against the text, 129 match the text but the text itself leaves a point open, and 169 are not yet confirmed. None has been reviewed by a lawyer.

- Algeria: The Arabic and French editions differ in places, among them arts. 3, 4, 6, 7, 12, 19, 34, 36, 37, 43, 55 and 66; the pack states both wordings for most of them, not all. The 2025 rules on the impact study, five-day breach notice, prior consultation and automated decisions sit in a Title on criminal-justice processing, and the text does not say whether they bind other controllers. Law 25-11 has no entry-into-force or transition clause. Implementing regulations and the authority's decisions were not retrieved.
- Bahrain: The breach rule (Order 43/2022 art. 4) is worded as a duty to have procedures for notifying the Authority within 72 hours and sets no period for telling data subjects. No Board decision naming which controllers must appoint a data protection guardian was found.
- Comoros: No promulgation act or gazette reference was found for the 2014 personal data law, so whether and since when it applies is not established; nothing was found showing that its regulator (the CNIL) has been set up, and declarations, authorisations and administrative sanctions all depend on it. The 2021 text is a cybersecurity and cybercrime law, used here only for its personal-data offences, provider retention duties and incident reporting to ANADEN. Neither text contains a duty to notify a personal data breach.
- Djibouti: The Digital Code is a PDF attached to the law that adopts it; no entry-into-force date is printed in it, and its status is given as unclear. Only Book One (personal data) and the operator, direct-marketing and personal-data offence articles of Books Five and Six are covered.
- Egypt: the Executive Regulations were read from a stamped gazette scan hosted on a commercial website, and that copy was not compared with the regulator's own. It was not checked whether Law 151 was amended after 2020.
- Jordan: the regulation on data subject rights and consent procedures (law arts. 4(D), 24(B)) and the licences and permits regulation (art. 24(A)) were not retrieved, so the periods for answering data-subject requests and who needs a licence are not known. The DPO accreditation criteria carry no date and their status is unclear.
- Kuwait: only the CITRA Data Privacy Protection Regulation, which applies to all service providers licensed by CITRA (public telecom services, telecom networks or internet service; its definition also names providers of information or content delivered over the telecom network). Whether it reaches anyone else is left as a question for a lawyer. No comprehensive law for other businesses was retrieved.
- Lebanon: Text read in a re-keyed database copy, not the printed Official Gazette; no number was checked against the gazette. No implementing decree (arts. 94, 134) and no Ministry of Economy and Trade declaration form or procedure was found. The Law creates no data-protection authority; fines are in Lebanese pounds as printed in 2018.
- Mauritania: Rules follow the French official gazette. The Arabic copies differ in places (law art. 16; internal rules arts. 31 and 34). Four penalty articles (85, 90, 92, 94) print fines whose words and figures disagree. The law and Deliberation 004/2025 state different steps for transfers to non-listed States; both are given. The authority's forms, simplified-declaration standards and exemption list were not retrieved.
- Oman: The 2024 Executive Regulations were not updated after the Law was amended in September 2026; where the two differ (consent exceptions, marketing consent, erasure, auditors, transfers) the pack shows both wordings and does not say which applies. Since 2026 the Law defines the controller as a legal person.
- Palestine: Decree-Law 24/2026 only. Much of the working detail (breach-reporting periods, conditions for transfers abroad, DPO risk and volume thresholds, who must register, impact-assessment cases, controls for sensitive and children's data, the amount of the Authority's fine) is left to Council of Ministers regulations and Authority instructions that were not retrieved and may not yet exist. The text prints no in-force date: it takes effect 30 days after publication (art. 35), and gives 12 months from publication to comply, extendable (art. 32).
- Qatar: Law 13 of 2016 and four regulator guidelines. The 72-hour breach deadline and the 30-day response time come from the guidelines, not from the Law, which prints no time limits. The ministerial decisions the Law calls for (rights procedures, special-nature permit, privacy policies) were not found. The Qatar Financial Centre regime is not covered.
- Saudi Arabia: SDAIA's DPO appointment rules are not confirmed as finally issued, and entries resting on them are marked. The in-force date (14 September 2023) and the end of the one-year adjustment period are computed, not printed. Where the Law and the Implementing Regulation word a duty differently (breach notice, marketing consent, destruction on request, impact assessment), both are stated and the difference is on the lawyer list.
- Somalia: the Act was read in Somali and in English, and the two official versions differ. A second and a third reader checked every rule and every figure, but no rule is counted as double-checked, because the Somali wording could not be confirmed by a reader of Somali. An implementing 'General Regulation' (Ministerial Decree No. 193, named in the regulator's draft guidelines) was not retrieved, so the answers on registration (including of processors), fees, data protection officers and impact assessments may be incomplete.
- Syria: Electronic-form personal data only. Whether the Law and its Executive Instructions are applied today could not be confirmed. The Instructions differ from the Law on consent, breach notice to the data subject, transfers abroad, sharing with third parties and licence sanctions; both are stated side by side. Many duties depend on licences, forms and standards of the Authority that were not retrieved.
- Tunisia: Written from the Arabic original of the Official Journal; the French edition is an information translation and differs in places (arts. 22, 29, 30, 34, 42, 47, 60, 62, 71 and 96), where the pack follows the Arabic. The INPDP's decisions of 2017-2019 on countries with adequate protection, health data and video-surveillance were not read and are not covered. The law and Decree 2007-3004 differ on whether health data needs an authorisation; both are stated. Sanctions are criminal (prison and fines).
- United Arab Emirates: the federal Decree-Law only. Its Executive Regulations were not retrieved, so the breach-notification period is not in this pack; the Cabinet decision that sets violations and administrative penalties (art. 26) was not retrieved either, so no penalty is stated. The compliance period in art. 29 runs from the issue of those Regulations. The DIFC and ADGM free zones are not covered. Press and law-firm reports say a new federal authority replaces the UAE Data Office from 1 January 2027; no official text was found, so the pack still names the UAE Data Office.

**Not covered (official text not retrieved):** none

**No comprehensive law found (per secondary sources):** Iraq, Libya, Sudan, Yemen
<!-- coverage:end -->

Free-zone regimes (DIFC, ADGM, QFC) are not covered.

## Use it

Requires Node.js 22 or later. No dependencies, no network, no account. Tested on Windows and Linux.

```
git clone <this repository>
cd dpokit
npm run scan -- /path/to/your/project --out /path/to/your/project/.dpokit/findings.json
npm run report -- --findings /path/to/your/project/.dpokit/findings.json --countries EG,SA --lang ar --out /path/to/your/project/.dpokit/report.ar.md
```

As an agent skill, the same steps run inside your coding agent, which also does the reading in step 3. The skill is in [`skills/dpokit`](skills/dpokit/SKILL.md) and follows the Agent Skills format; the repository is also laid out as a Claude Code plugin.

The scanner and the report builder send nothing anywhere. When you use the skill, your coding agent reads the code as it does for any other task, under that agent's own data handling.

## How the rules are sourced

- Only the official text: from the official gazette, the regulator, or the responsible ministry. Where the official text was read in an official translation, or as a gazette copy hosted by a third party such as a university legal database, the pack and the report say so. Law-firm articles and trackers are used to find a text, never as a source.
- Every rule carries its article number, the official link, and the date the text was read.
- Rules are written in our own words. Law texts are not redistributed.
- A second, independent pass re-reads each cited article against the saved text. Rules that passed are marked `verified`; the table above shows how many did in each country. A rule stays unconfirmed after that pass when the printed text is unclear, contradicts itself, or says different things in its two language versions. Since the third read, a rule is also left unconfirmed when the printed text does not settle who must act, a condition, a period or an amount, even where the rule's wording matches the text. Rules of that last kind are counted in the table under "Matched, text unclear", and the report tells the reader to read the article itself.
- A third read then went through each law whole, from the text toward the pack, looking for duties the pack had left out and for rules stated more widely or more narrowly than the text prints. A rule it added or changed is marked `verified` only if a further check against the text confirmed it. It also left, for each country, a short list of questions that only a lawyer there can settle; the report prints them. This is a careful reading, not a review by a lawyer. See [docs/law-pack-third-read.md](docs/law-pack-third-read.md).
- A further independent check then compared, sentence by sentence, every rule the third read had left unchanged with the saved text, in all 18 countries. It found no wrong figure, period or amount. It restored conditions and exceptions that summaries had dropped, fixed places where the Arabic and English summaries said different things, and moved the rules whose printed text is itself unclear to "Matched, text unclear".
- Every rule stays marked `unreviewed` until a lawyer admitted in that country reviews it.
- Where the text does not settle something, the pack says `unknown` and why.

See [docs/law-pack-guide.md](docs/law-pack-guide.md).

## Limits

- It is a static scan of code and config. It does not see the live database, the running site, or settings stored outside the repository.
- Field detection works on names. It can miss personal data in oddly named columns, and a matching name is not proof.
- Third-party services are found from dependency lists (Node, Python, PHP, Ruby), known web addresses in the code and variable names in env templates. A service reached another way is missed, and a hand-written cookie banner may not be recognised as a consent mechanism.
- Organisational duties, such as appointing a DPO, registering with the regulator, or having a breach procedure, do not show in code. The report lists them as questions.
- Laws change. Each pack records the date its text was read.
- It was tested against odd and oversized files, but it is not hardened against files crafted to slow it down. A scan that seems stuck can be stopped safely: it writes nothing into the project.
- In the Arabic report, the short "deadline" and "threshold" lines and the explanations beside article numbers are still in English in this version. The rule itself is in Arabic.
- "Status unclear" in the table means the text was read but it could not be confirmed that the instrument is applied today; the report says so at the top of that country's section.

## Contributing

Corrections to a law pack are the most valuable contribution, especially from lawyers and working DPOs: cite the article and the official source. To add or fix a pack, follow [docs/law-pack-guide.md](docs/law-pack-guide.md) and run `npm run validate` and `npm test`.

## License

MIT
