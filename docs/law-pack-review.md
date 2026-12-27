# Second pass: checking a law pack

A pack is written by one reader and checked by another. This is the checker's guide. Read [law-pack-guide.md](law-pack-guide.md) first for the file formats and sourcing rules.

Wrong article numbers in a compliance tool do real harm. Be strict and take nothing on trust. The author's `notes.md` is a finding aid, not evidence.

Replace `<cc>` with the lower-case country code and `XX` with the upper-case one.

## What to check

For each entry in `skills/dpokit/laws/<cc>/obligations.json` with status `found`:

1. Open the saved official text in `.sources/<cc>/` and find every cited article. Confirm the article exists under that number and says what `summary_en` and `summary_ar` claim: who has the duty, what the duty is, every deadline, amount and threshold, and the `deadline`, `threshold` and `applies_to` fields.
2. Check that `summary_ar` and `summary_en` say the same thing.
3. Decide:
   - Everything matches: set `"verification": "verified"`.
   - The article number is wrong and you find the right one in the text: fix it, then verify.
   - A deadline, amount or claim is not what the text says: correct both summaries to match the text, then verify.
   - You cannot confirm it from the saved text: leave it `unverified`.
   - The text contradicts it and you cannot state the right rule: change the entry to `unknown` with `reason_ar` / `reason_en` and remove its articles.

For entries with status `not_addressed`: search the saved text for the topic. If the text does address it, write the entry properly as `found` with its article and leave it `unverified`, since nobody else has read your reading.

Check `law.json` too: titles, numbers, dates, gazette references, regulator and status. Fix what the text contradicts. Set `in_force_since` only if the text or the gazette states the date; a date computed from a commencement rule needs `"in_force_since_computed": true` beside it. Use `in_force` with `in_force_since: null` when the law was promulgated and the text prints no start date, or when the gazette issue was not seen but an official body (the regulator, the ministry) presents the law as the one it applies; the notes must then say that the date is not printed and what the in-force status rests on. Use `status_unclear` when there is a real doubt that the instrument is applied: no promulgation act could be found, the only copy looks like a draft, or a later event (a change of government, a replacing law) makes its application doubtful. The report prints "in force, start date not printed in the text" for the first case and "current status unclear" for the second.

## Which language governs

The original-language text governs. For most Arab states that is Arabic; a French or English version is usually a translation, and the gazette often says so.

If the pack was written from a translation and the original is saved, check every deadline, amount, threshold and "who must do it" against the original as well. Where the two disagree, follow the original, say in the summary that the translation differs, and do not mark the entry `verified`.

If the pack was written from the original and a translation differs: a difference in a deadline, an amount, who must act, or a condition of the rule leaves the entry `unverified`; a difference of wording that changes none of these can be `verified`, with both wordings stated in the summary.

If only a translation is saved, an entry can be `verified` against it; the report already tells the reader the law was read in translation.

## Tidy the references

- `article` is the short number as printed (`"45 bis 8"`), cited under the instrument whose numbering it belongs to. An article inserted into an older law by an amending law belongs to the older law's instrument.
- Explanations go in the optional `note` (`"inserted by art. 6 of Law 25-11"`), not inside `article`. Lose no information when moving them.
- Impact assessments and prior consultation of the regulator go under `records_of_processing`, as their own entry. Move them there if the author filed them elsewhere.

## Rules

- Use only the saved official text. Never your memory, and never the web for the substance of a rule. You may re-download a source listed in `law.json` if a saved file is unreadable.
- Do not delete entries. Do not change `review`; it stays `unreviewed` until a lawyer reviews the rule.
- Keep summaries short and free of any verdict on anyone's compliance.
- Edit only `skills/dpokit/laws/<cc>/`. Do not edit `skills/dpokit/laws/_index.json`.
- Finish with `node scripts/validate-laws.mjs --only XX` from the repository root. It must pass.

## Report

Say how many entries you verified, corrected, left unverified and downgraded. List every correction: what the pack said, what the text says, and the article. Note any change to `law.json`, and what a lawyer should look at first.
