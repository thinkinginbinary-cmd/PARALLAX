# PARALLAX 0.4 · Automated agent failure discovery

A dispatch times out. A second courier delivers the parcel. The first agent retries, and the customer gets two deliveries.

[Run the experiment](https://parallax-booking-lab-73.raheel-4364.chatgpt.site/#discovery) in your browser. Change the seed, inspect the decision that separates two timelines, test a correction and save the regression test. No API key required.

In the seed-42 demonstration, neither a timeout nor another courier alone reached the reproduction threshold. Together they produced a duplicate in 14 of 24 fresh pairs for a simulated policy that sometimes retries without verifying. Checking delivery status before retrying passed all 24 disrupted trials.

This update brings repeated trials to existing PARALLAX-100 experiments and introduces a separate tool-calling study with synthetic environments, three scripted baselines and a small local Qwen evaluation. The [methods](https://github.com/thinkinginbinary-cmd/PARALLAX/blob/main/docs/tool-trials.md) explain exactly what was measured, including malformed answers and unsuccessful runs.

[Clone the MIT-licensed project](https://github.com/thinkinginbinary-cmd/PARALLAX) and try your agent. We welcome counterexamples with a clean control, a failure seed and an observable recovery.
