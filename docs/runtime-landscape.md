# Runtime integration landscape

This is a source review of documented capabilities, not a performance comparison or an exhaustive feature audit.

| Project | Documented overlap | Design implication for Ghoststar |
|---|---|---|
| [LangSmith](https://docs.langchain.com/langsmith/evaluation-types) | Dataset-based offline experiments and evaluation of application runs | Keep version IDs and per-case changes. Leave trace hosting and general observability to dedicated platforms. |
| [AgentVCR](https://github.com/Victorchatter/AgentVCR) | Proxy capture of model and MCP interactions, offline playback and tool matching by argument hash | Recording and replay already exist. Explicit dependency injection gives this SDK a narrower boundary and an obvious place to substitute a local business contract. |
| [Nock](https://github.com/nock/nock#recording) | HTTP mocks, recording, playback and disabling unmatched connections | Deny unknown routes at the injected fetch boundary. This is narrower than a process-wide interceptor. |
| [WireMock](https://wiremock.org/docs/simulating-faults/) | Transport errors, delays and malformed replies | Provide occurrence-targeted faults and search combinations using paired executions. |
| [MCP Inspector](https://github.com/modelcontextprotocol/inspector) and [MCPJam](https://docs.mcpjam.com/inspector/views) | Interactive tool inspection, invocation and output testing | Exercise the actual MCP client during capture, then close it before replay. |
| [AgentRx](https://github.com/microsoft/AgentRx) | Localizing failure steps in agent trajectories | Use interventions and an independent application assertion to check a suspected cause. |
| [Backstop](https://github.com/vaibhav4046/counterfactual) | Offline policy-fault rehearsal and agent recovery evidence | Testing alternative faults against a recorded path is established work. Compare business effects across application versions. |

## What to evaluate

A useful integration test starts with a successful application execution, locates the smallest tested disruption set that changes an independently measured outcome, and runs the same intervention against a proposed fix. A replayed HTTP 201 alone cannot establish whether a second order was created. The SQLite example counts committed rows under an explicit contract and exports the failing intervention as a test. The combination is the engineering goal. No claim of first implementation or unique coverage follows from this review.
