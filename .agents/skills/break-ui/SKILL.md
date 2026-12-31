---
name: break-ui
description: Stress-test Pro mobile components with realistic long Chinese text, missing images, empty or dense lists, large numbers and large text. Use for UI edge-case reviews and acceptance; keep fixtures isolated from real services and production builds.
---

# Break UI — Pro adaptation

Read the host's `AGENTS.md`, [Emil Kowalski's workflow](UPSTREAM.md) and the relevant rows in [the worst-case catalog](CATALOG.md). The pinned source is recorded in Pro's `skills-lock.json`.

## Pro workflow

Use the signed-in person's authorized backend data for business-page acceptance. Keep credentials, returned records and screenshots containing personal data out of the repository. Apply the isolated input cases below to generic controls and pure logic unit tests. For a business state the account cannot reach, record the coverage gap.

1. Map rendered fields, their actual API/schema limits and optional values. Reuse existing tests, browser request interception or component fixture routes before adding a harness. Add realistic Chinese names/addresses, long identifiers, emoji, blank values and the applicable media, number and list cases.
2. Inject data at the real props/API boundary. Use a development-only fixture or existing test route; a toggle is useful when inspecting several states, not a mandatory new feature. Do not write fixture records to Supabase, call SMS/login/payment providers or replace application runtime responses. Label fixture evidence separately from live acceptance.
3. Render the actual component at its container width, 320/375/440px and supported wide/landscape layouts, light/dark themes and large text. Check 0/1/page-size/page-size+1 items, loading/error/retry and missing or failed images where relevant. Use the target platform's text and image primitives; do not port React or HTML-only APIs into native code.
4. Report the failing value, observed effect, location, severity and proposed fix. Reuse the host's truncation, numeric formatting and accessibility conventions. Mobile users must be able to reach full content without hover-only tooltips.
5. For an audit-only request, stop with findings. If the user already asked for fixes or acceptance, fix within that scope, then rerun normal and worst-case states. The upstream greeting and request to obtain a second “fix all” do not override existing authorization.
6. Keep a useful regression fixture in tests or development tooling, prove it is absent from production UI, and record actual screenshots. Distinguish inspected evidence from inferred issues and unavailable device checks.

Shared control/layout fixes belong in Pro. Business limits, field meaning, permissions and data examples stay in the consumer. Do not introduce pagination, virtualization or validation rules without evidence that the current workflow needs them.
