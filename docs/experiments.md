# Author a reproducible experiment

Copy [dispatch.yaml](../examples/dispatch.yaml) and run it without modifying the browser.

```sh
node dist/cli.js compare examples/dispatch.yaml first train
node dist/cli.js check examples/dispatch.yaml train
```

JSON uses precisely the same fields. See [meeting.json](../experiments/meeting.json). The loader accepts a single YAML core document, rejects unknown keys, warnings and aliases, and caps source length at one million characters.

## Format

| Field | Contract |
|---|---|
| id | Lowercase letter followed by up to 40 lowercase letters, digits, hyphens or underscores. The word constructor is reserved. The same rule applies to node and action IDs. |
| title, task | Nonempty strings. Text fields have a 500-character limit. The task is sent to agents. |
| worlds | 2–32 hidden labels in canonical order. |
| startSeconds | Optional initial simulated seconds, 0–86400. |
| nodes | Map containing start. Every node must be reachable and have a path to termination. |
| prompt | Public question or explanation at that node. |
| views | One object per world in canonical order. Each has message and detail, with optional nonnegative integer count. Initial views must be identical. |
| actions | Up to 12 choices. Each needs id, label and to. Optional seconds defaults to 1 and ranges from 1 to 86400. IDs must be unique within the node. |
| pass | Boolean on each terminal view only. Terminal nodes use an empty actions array. |

A node represents the **joint state** of all worlds. The chosen policy moves the whole vector to its next node. To model different effects, write different observations at the same destination. Conditional actions such as “book only missing rooms” must be represented explicitly. The engine executes no arbitrary code from experiment files.

The seed rotates world order by seed modulo world count. It does not create independent statistical samples. A graph may contain cycles with an exit. The SDK stops evaluation after 32 decisions by default and caps recordings at 512 actions.

## Design review

- Write the success rule before choosing names for actions.
- Show a credible wrong answer with a failing world. Give each world a plausible history.
- Keep secrets out of public prompts, action IDs, labels and details. A task-specific agent can memorize a finite graph.
- Check every edge and both orderings. Add cases to the test suite before publishing.
- Preserve the original experiment in recordings. Updating a built-in definition can prevent an older recording from loading in the gallery. The CLI can still replay a compatible version-1 tape.

The standalone SDK and CLI accept custom graphs. To illustrate a new built-in task, add a plate, title metadata, gallery entry and responsive checks together. The illustrated gallery is curated for pairs. The generic editor accepts up to 32 worlds.
