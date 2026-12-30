# Contributing to Ghoststar

Start with a small counterexample. What two histories could produce the same observation? Which decision would be wrong in one history, and how could an agent tell?

1. Fork the repository, create a branch, install Node 22+ and run `npm ci`.
2. Run `npm test`. For browser work run `npx playwright install chromium` and `npm run browser`. Set CHROME to use an existing compatible Chromium executable.
3. Add a regression test before changing behavior. Include both world orders and the cheapest failing action sequence.
4. Format changed TypeScript and JavaScript with the local Prettier version. Keep serialized action IDs stable. Explain any incompatible recording change.
5. Open a pull request with the observed failure, the fix, test output and remaining limitations. Include keyboard and narrow-screen evidence for visual changes.

Use fictional fixtures. Keep real customer data, provider secrets, local logs and private recordings out of commits, screenshots and issues. Never run untrusted agent modules. Hosted tests must be free of provider calls.

For UI work keep the two initial drawings identical. Use paper, graphite, stone, burnt orange for warnings and muted green for verified outcomes. Preserve text alternatives and reduced motion. Update the experiment index, plate mapping and browser checks when adding a built-in case.

Use the [experiment proposal](.github/ISSUE_TEMPLATE/experiment.md) and copy [the YAML example](examples/dispatch.yaml) for a standalone graph. Keep new families outside the frozen 100. Describe the observable evidence, budgets, negative controls and recovery in your pull request.
