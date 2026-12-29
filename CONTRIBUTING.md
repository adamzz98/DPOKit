# Contributing to DPOKit

Thank you for helping. The short version:

- **Found a problem, or something in a report looks wrong?** [Open an issue](https://github.com/adamzz98/DPOKit/issues/new/choose). You do not need to know how to fix it.
- **Want to change something yourself?** Open a pull request. For anything bigger than a small fix, open an issue first so we can agree on it before you spend the time.

Not sure which one? Open an issue. It is never the wrong choice.

## Report a problem (an issue)

Pick the template that fits:

| You found | Use |
|---|---|
| A rule, article number, period or amount that does not match the law | **Correct a rule in a law pack** |
| The scanner missed something, flagged something wrong, crashed or printed a broken report | **Report a bug** |
| An idea: a new country, a service to detect, a framework, a report section | **Suggest an idea** |

What helps most in a bug report:

- the command you ran and what it printed
- your operating system and `node --version`
- the smallest piece of code or schema that shows the problem

**Do not paste secrets or real personal data.** No `.env` contents, no keys, no customer records. A `findings.json` holds file paths and field names from your project: share only the lines that matter, and change names if they are private.

## Propose a change (a pull request)

1. Fork the repository and clone your fork.
2. Make a branch: `git checkout -b my-change`
3. Make the change, with a test where one applies.
4. Run the checks:

   ```
   npm test
   npm run validate
   ```

5. Push the branch and open a pull request against `main`. Say what changed and why.

The same checks run on GitHub for every pull request, on Windows and Linux.

### If you change a law pack

- Follow [docs/law-pack-guide.md](docs/law-pack-guide.md).
- Use only the official text: the official gazette, the regulator or the ministry. A law-firm article or a tracker is not a source.
- Give the article number and the official link for every rule, and write the rule in your own words.
- Leave `review` as `"unreviewed"`, unless you are a lawyer admitted in that country and you reviewed the rule. If you are, say so in the pull request.
- Refresh the tables the checks compare against:

  ```
  npm run coverage:write
  npm run sample:write
  ```

### If you change the scanner or the report

- Every new signature, detector or fix comes with a test in `tests/`.
- No dependencies: plain Node.js 22 or later.
- No network code in `skills/`. A test fails if any is added.
- The scanner never opens real `.env` files and never changes the project it scans.
- The report never says a project is compliant or non-compliant.

## What happens next

The maintainer reads every issue and pull request. This is a volunteer project, so an answer can take a few days. A pull request is merged when the checks pass and the change fits the rules above.

## Licence

By contributing you agree that your contribution is released under the [MIT licence](LICENSE).
