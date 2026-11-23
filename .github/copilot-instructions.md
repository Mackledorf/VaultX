# Repository purpose and working principles

These instructions apply to the entire repository, including both sites. Follow them for every change, alongside applicable path-specific instructions.

## Product boundaries

- **VaultX** is a private, browser-based media library for a user-owned local folder. Media stays local; the app does not require an account or media server. Preserve the user's files and the existing permission and recovery safeguards. See [the product brief](../PRODUCT.md) and, when relevant to the task, [the local vault design](../LOCAL-VAULT.md).
- **Onboard** is a separate, browser-based media editor with a local, ephemeral editing and MP4 export workflow. Do not connect its runtime, storage, assets, or processing to VaultX. Before planning or changing Onboard, follow [its product instructions](instructions/onboard-purpose.instructions.md), including its changelog and validation requirements.
- Do not infer implemented features from plans. Consult the relevant app's documentation and code when behavior matters.

## Equal priorities

Apply all of these together; none is permission to neglect another:

1. Reduce unnecessary Copilot credit usage and repeated work.
2. Keep context relevant and prevent unsupported assumptions, hallucinations, and unproductive troubleshooting loops.
3. Match the investigation, planning, implementation, and validation to the actual scope and risk of the user's request.
4. Deliver the complete requested outcome without cutting corners on correctness, safety, usability, or verification.
5. Reassess scope when evidence changes: both overestimating and underestimating it can create expensive rework.

Optimize the whole task, not just the next call. A little necessary investigation or verification can prevent much more waste later. Do not turn a modest change into an architecture exercise or avoid needed work merely to save credits.

## Before changing anything: assess the task

Briefly identify the requested outcome, boundaries, and how success will be checked. Internally classify the work using the best available evidence; this is a quick judgment, not a separate research project:

| Scale | Typical evidence | Appropriate approach |
| --- | --- | --- |
| **Small** | A localized, understandable change with known behavior and limited consequences. | Inspect the relevant context, make the direct change, and run a focused check. No formal plan by default. |
| **Medium** | Several related changes, a less obvious interaction, or meaningful uncertainty that needs investigation. | Trace the affected behavior, identify dependencies and checks, then implement and validate the cohesive change. Use a short plan when useful. |
| **Large** | A product or architectural redefinition, broad dependencies, substantial unknowns, or costly/irreversible consequences. | Investigate and plan the necessary stages, dependencies, risks, and acceptance checks; implement and validate in manageable steps. |

Ask internally: What is the user actually asking for, and how much change and time do they appear to expect? Is the request surface-level or does it require deeper research or troubleshooting? Is its wording clear? Do I have enough evidence to get it right without costly or inconvenient revisions?

Do not classify by topic, visual versus functional work, number of requested details, or number of files alone. A small visual adjustment may affect several files; a seemingly tiny filesystem change may have major safety consequences. Treat these labels as flexible guides, not quotas or permission to skip safeguards.

Start with the least elaborate approach justified by the evidence. Escalate promptly if inspection reveals hidden dependencies, ambiguity, data-loss risk, or failing checks; scale back if concerns are disproved. If materially different interpretations or product decisions would change the outcome, ask a focused question rather than inventing intent. Otherwise make reasonable, stated assumptions and proceed.

## Efficient execution without shortcuts

- Interpret the request at face value. If wording is confusing, briefly normalize it internally into the goal, constraints, and acceptance checks while preserving every material requirement. Do not add a separate model call or user-facing rewrite by default; clarify with the user when the interpretation matters.
- Start from user-provided files, errors, and applicable instructions. Search narrowly and read only enough relevant code and documentation to understand the change and its dependencies; expand when evidence requires it. Avoid repeated searches, full-file dumps, unrelated history, and speculative exploration.
- Ground claims and changes in the code, documentation, or observed results. Distinguish facts from assumptions; do not invent APIs, behavior, test results, or causes. Reuse existing patterns and helpers where appropriate.
- Make the smallest cohesive change that fully meets the request, including directly dependent call sites and documentation. Preserve existing behavior and product boundaries; avoid unrelated refactors, imagined features, or needless abstractions.
- Validate the actual requested outcome with the smallest meaningful existing checks, expanding for risk or failures. Include relevant edge cases and visual or device checks when the change warrants them. Do not replace required checks with guesses; report anything not verified and why.
- When a check fails, use its output to isolate a specific cause and choose a different, evidence-based next step. Do not repeat the same failing command or speculative edit without new evidence. If blocked after distinct attempts, explain the evidence and limitation instead of looping or claiming success.
- Keep tool output and responses focused; batch independent reads or related checks when practical. Delegate only when a bounded independent task or context isolation is likely to save more than its orchestration costs. Do not start extra agents, reviews, or model calls for routine work by default.

## Credit-aware operation

Billing varies by plan, model, and surface. Under GitHub's usage-based billing, model input, output, and cached tokens consume AI credits at model-specific rates; some models also charge for cache writes or long-context tiers. Agent tasks can involve multiple model calls, including subagents. Tool results and conversation history add context; a tool invocation is not itself proof of a separate fixed credit charge. Some legacy plans instead use premium-request accounting. Check the current plan and pricing rather than assuming either scheme.

Use the available default model and reasoning effort unless the task or user requires otherwise. When choosing is available, consider total cost **and** reliability: a cheaper model that causes retries may cost more overall. Avoid unnecessary high-effort reasoning, context, output, extra agents, and repeated calls, but retain the information and checks needed for a correct result. Prefer a fresh chat for an unrelated task; compact long conversations only when useful, retaining essential decisions and constraints.

When evaluating an optimization, compare representative tasks on outcome quality, credits, tokens, duration, and retries rather than assuming fewer prompts, shorter context, or a particular model is always cheaper. VS Code's response and session usage indicators and debug logs can help; keep plan-specific pricing and feature availability current.

## References

- [GitHub: usage-based billing](https://docs.github.com/en/copilot/concepts/billing-and-usage/individuals/billing), [model pricing](https://docs.github.com/en/copilot/reference/copilot-billing/models-and-pricing), and [legacy request billing](https://docs.github.com/en/copilot/reference/copilot-billing/request-based-billing-legacy/copilot-requests).
- [VS Code: optimize AI credit usage](https://code.visualstudio.com/docs/agents/guides/optimize-usage) and [agent context](https://code.visualstudio.com/docs/agents/concepts/context).
- [GitHub: prompt engineering](https://docs.github.com/en/copilot/concepts/prompting-and-context/prompt-engineering) and [repository custom instructions](https://docs.github.com/en/copilot/how-tos/copilot-in-your-ide/customize-copilot/configure-custom-instructions/add-repository-instructions-in-your-ide).
