# How to write a country law pack

A law pack tells DPOKit what one country's data-protection law requires. It is two JSON files in `laws/<cc>/` (lower-case ISO code, e.g. `laws/eg/`).

The pack is only as good as its sourcing. A wrong article number in a compliance tool does real harm, so the rules below are strict.

## Sourcing rules

1. **Official text only.** Read the law from the official gazette, the regulator, or the responsible ministry. An official translation published by one of those bodies counts. A scan of the official gazette hosted by a university or a UN legal database counts as `official_text_third_party_host`.
2. **Law-firm articles, blogs, vendor pages and trackers are never a source.** Use them only to find where the official text lives.
3. **Nothing from memory.** Every article number, deadline and amount must be read from the retrieved text. If you cannot see it in the text, do not write it.
4. **Keep the text you read.** Save it under `.sources/<cc>/` (git-ignored) so a second person can check your article numbers against it. Do not commit law texts.
5. **Write in your own words.** Summarise the obligation; do not copy the statute or anyone's translation.
6. **If the official text cannot be retrieved, there is no pack.** Do not create the folder. Report what you tried.

## `law.json`

```json
{
  "country": "XX",
  "name_ar": "اسم الدولة",
  "name_en": "Country name",
  "instruments": [
    {
      "id": "law-12-2020",
      "type": "law",
      "title_ar": "العنوان الرسمي بالعربية",
      "title_en": "Official title in English",
      "status": "in_force",
      "in_force_since": "2020-10-15",
      "source": {
        "url": "https://official.example/law.pdf",
        "publisher": "Official Gazette",
        "kind": "official_gazette",
        "language": "ar",
        "retrieved": "2026-12-27"
      }
    }
  ],
  "regulator": { "name_ar": "اسم الجهة", "name_en": "Regulator name", "url": "https://regulator.example" },
  "not_covered": ["Free-zone regimes or sector rules this pack leaves out"],
  "notes_en": "Anything a reader must know, e.g. a pending amendment or an unclear in-force date.",
  "notes_ar": "نفس الملاحظة بالعربية."
}
```

- `id`: short and stable, lower-case, e.g. `law-151-2020`, `exec-reg-816-2025`.
- `type`: `law`, `regulation`, `decree`, or `guideline`.
- `status`: `in_force`, `enacted_not_in_force`, or `status_unclear`.
- `in_force_since`: a date read from the text or the gazette, otherwise `null`.
- `source.kind`: `official_gazette`, `regulator`, `ministry`, `official_translation`, or `official_text_third_party_host`.
- Add one instrument per text you actually read (the law, its executive regulations, an amending law).

## `obligations.json`

Every category in `schema/categories.json` needs at least one entry. A category may have several entries when the law sets several distinct duties.

```json
{
  "country": "XX",
  "obligations": [
    {
      "category": "breach_notification",
      "status": "found",
      "summary_ar": "ملخص بكلامنا: مين لازم يعمل إيه وإمتى.",
      "summary_en": "Our own summary: who must do what, and by when.",
      "articles": [{ "instrument": "law-12-2020", "article": "7" }],
      "deadline": "72 hours from becoming aware",
      "threshold": null,
      "applies_to": ["controller", "processor"],
      "review": "unreviewed",
      "verification": "unverified"
    },
    {
      "category": "children_data",
      "status": "not_addressed",
      "reason_ar": "النص لا يتضمن حكماً خاصاً ببيانات الأطفال.",
      "reason_en": "The text has no provision specific to children's data.",
      "review": "unreviewed"
    },
    {
      "category": "penalties",
      "status": "unknown",
      "reason_ar": "صفحات العقوبات في النسخة المسترجعة غير مقروءة.",
      "reason_en": "The penalty pages of the retrieved copy were not legible.",
      "review": "unreviewed"
    }
  ]
}
```

- `status: "found"`: the text states the duty and you cite the article(s).
- `status: "not_addressed"`: you read the whole text and it does not deal with this. Say so in the reason.
- `status: "unknown"`: you could not determine it (illegible page, left to a regulation you could not retrieve). Say why. Never guess.
- `articles[].article`: the number as printed in the text, as a string (`"7"`, `"12 bis"`, `"4(2)"`).
- `deadline` and `threshold`: plain text taken from the article, or `null`.
- `applies_to`: any of `controller`, `processor`, `dpo`, `data_subject`, `regulator`.
- `review`: always `"unreviewed"` unless a lawyer admitted in that country reviewed it.
- `verification`: always `"unverified"` when first written. A second pass that re-reads the cited article sets it to `"verified"`.

Summaries should be short and concrete, written for a DPO, and should not say whether anyone is compliant.

## Check your pack

```
node scripts/validate-laws.mjs --only XX
```

Do not edit `laws/_index.json`; the maintainer flips a country to `covered` once the pack passes.
