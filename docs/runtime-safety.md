# Recording, replay and trust boundaries

## Scope

Ghoststar runs in the Node process that imports it. The recorder executes live functions and permitted requests. Replay constructs separate offline adapters with no production transport, no fallback and no runtime switch to recording. Unmatched operations throw. Replay never executes the original tool or calls global fetch. In the demo, replay runs after server shutdown and targets an inert origin. Tests replace global fetch with a rejecting spy and verify zero calls.

This guarantee covers **only the injected adapters**. It does not isolate arbitrary JavaScript. An agent, custom sandbox, model adapter or imported dependency can open a socket, read files or access environment credentials independently. Use a trusted local harness, remove production credentials and enforce network isolation at the OS or container boundary if a whole-process guarantee is needed. Do not execute untrusted modules. A saved trace is data. Review any generated harness or test as code before executing it.

## Recording contract

- Register exact HTTP method and absolute URL pairs. Assign each route a unique public name. No query strings, URL credentials or fragments. Redirects fail. Requests must be bodyless or application/json. The application is responsible for target authorization. There is no process-wide interception or DNS policy.
- Use small, JSON-compatible request bodies, replies and object arguments. The wrapper buffers cloned JSON. It does not handle unbounded streams, binary data, file uploads, SSE, response headers, cookies, header-based idempotency or byte-exact transport replay. Large or streaming responses can consume memory or block completion. Do not use this recorder for those endpoints.
- The trace includes public version identifiers, operation name, kind, method, schema, arguments, result, coarse error category, invocation and completion sequence, parent ID and elapsed milliseconds. It excludes raw URLs, headers, original stack traces and exception text. A response capture failure masks the result instead of making a completed write look like a failed operation.
- Use opaque version identifiers. Do not place prompt text, keys, user names or account data in them. The recorder captures identifiers, not the full prompt. A caller must supply the schema. Include schema keywords and argument names in the field allowlist if they are safe to retain.
- Object field values are excluded by default. The fields list allows names at all depths. Unknown keys collapse to a redaction marker. Sensitive field patterns and several common secret formats are suppressed even if selected. A redact(path, value) callback can remove additional subtrees. Top-level primitive strings are masked. Application-specific free text can contain personal information even under an allowed field name. Pattern checks are not a privacy guarantee. Prefer synthetic fixtures, opaque values and explicit application-side projections. Inspect before sharing.
- saveTrace uses exclusive file creation and mode 0600 on POSIX. Use a private directory. The data is unencrypted and unsigned. The loader checks structure and ordering, not provenance. Never edit a raw trace into a fixture without reviewing nested fields. Baselines, diagnostic steps, explicit mutation values, generated tests and reports use caller-provided data and do not pass through the recorder's field filter. Use public labels only. The repository ignores runs/, *.trace.json and SQLite files. Delete output directories when no longer needed.

## Replay modes

Root replay consumes top-level calls in invocation order. HTTP boundary replay consumes the HTTP operations, including those nested under tools. It does not rerun the outer tool for you. Bind the same public route names and methods to local URLs. Strict replay compares parsed arguments, refuses redacted arguments and refuses unavailable top-level results. Nested redactions remain markers. Use assertConsumed() to detect a shortened strict run. Completion order and latency are observations. They are not automatically reproduced. Use explicit delays for races. HTTP responses are reconstructed from status and JSON. Stored null represents an empty body.

A sandbox is an explicit trusted implementation of the local business contract. It may accept additional calls or arguments for recorded operation names. In sandbox mode the original tape is a catalog, so assertConsumed() does not require an exact sequence. The sandbox receives a copy of the first matching event, actual arguments and one-based occurrence. For HTTP it returns {status, body}. It owns argument validation, isolation, state initialization, concurrency and transaction semantics. For example, the SQLite demo implements an exact one-order business assertion. No such assertion is inferred from an HTTP result alone.

## Intervention reference

Each change targets a public name and one-based at occurrence, default 1. An unreached occurrence in a sandbox has no effect. Inspect replay.calls to see which targets were reached. Automatic suggestions cover lost write replies and stale second reads. Other interventions require explicit changes. Choose at most eight distinct name/effect/occurrence combinations per paired search.

| Effect | Semantics |
|---|---|
| offline | Fail that invocation before dispatch. Target selected occurrences for intermittent failures. |
| rate / denied | Return 429 / 403 before dispatch or reject a non-HTTP tool. |
| lost | Run the sandbox, then throw TimeoutError. Its contract determines whether the operation actually committed. |
| concurrent | Run the supplied concurrent callback after the local operation and before delivering its response. Requires a sandbox. |
| malformed | Return broken JSON for an HTTP body or throw a tool parsing error. |
| incomplete / drift | Remove a top-level field or rename field to the supplied to name. |
| stale / contradiction | Substitute a supplied JSON value. Choose a previous snapshot or a conflicting assertion explicitly. |
| delay | Wait ms (0–10000) before returning. Overlapping calls can finish out of order. No artificial concurrency is imposed on serial agents. |

Pre-dispatch failures take precedence. For calls that execute, concurrent work precedes response transformations. Other selected transformations run in supplied order until a terminal fault. Use distinct labels for different operations. A successful simulated intervention demonstrates behavior under that contract only.

## Formats

[Runtime source](../src/runtime.ts) defines parallax.runtime.v1 with up to 10,000 events. [Study source](../src/runtime-study.ts) defines parallax.baseline.v1 with versions and rows containing seed, changes, pass flag, failure and steps. Both are portable JSON and reject unknown versions. Neither format contains executable callbacks. Reproducing new branches requires the application and local contract. These files are distinct from signed graph recordings, which retain their existing import path.
