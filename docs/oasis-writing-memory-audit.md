# Personal writing memory audit

This review covers the checked-out prompts, routes, components and database migrations. It does not inspect production learner records.

| Surface | Existing behavior | Reuse and gap |
| --- | --- | --- |
| School reports and AI editing | Shared context loads a teacher's Auth metadata. The school template governs the structure and reporting language. The editor previews changes and saves only on approval. | Keep evidence and approved-format rules. Use accepted edits for narrow style signals while keeping raw instructions and learner facts out of preference memory. |
| ASB reports and conferences | ASB prompts require American English. Teachers can open the existing writing profile within both report dialogs. | Keep the existing school contract and reuse the central profile for compatible preferences. |
| Observation Inbox and parent communication | The preview route has professional, concise, parent-friendly and custom instructions, plus authorization and privacy checks. | Use different audience profiles for professional observations and parent-facing wording. Keep experimental rewrites out of memory. |
| Ask OASIS | Learner lookup, scoped retrieval and a bounded conversation supply evidence to an explanatory and activity-drafting assistant. | Supply compact writing guidance. Apply audience preferences only when drafting text, keeping factual answers and source attribution intact. |
| Settings and school context | Settings covers the class and school setup, and onboarding records the school's country. Approved templates can specify a language variant. | Add a single Settings shortcut and an admin-controlled school spelling default. Use known conventions only where there is a reliable default. |
| Storage and jobs | Auth metadata stores one writing profile per teacher. Report history stores immutable revisions and an optional spelling signal. There is no background writing-memory worker. | Keep backward-compatible reads. Store school-scoped personal preferences and compact signals for new activity. Use deterministic extraction when a report revision saves and aggregate only a small recent sample on review. |

## Implementation order

1. Establish reusable style guidance with a quality floor. Keep verified evidence, teacher-confirmed corrections, safeguarding, school structure and accessibility ahead of personal style.
2. Add account and school controls in the existing Settings flow. Scope personal preferences to the signed-in teacher and school. Use approved template spelling for that workflow, then the admin default, then a reliable school convention and personal spelling when no school convention applies.
3. Record only allowlisted style signals from approved report changes. Require repeated agreement across independent report drafts before proposing changes. Provide approval, dismissal, editing, reset and an opt-out. Never extract a new general preference from a factual edit.
4. Apply the same compact profile to report creation and editing, conferences, observation refinement, parent-facing writing and relevant Ask OASIS drafts. Do not create a separate reflection or documentation workflow just to surface the profile.

Rejections without an explicit reason, general chats, and external document edits do not provide a reliable style signal. The first implementation uses a limited set of interpretable signals and does not scan archived reports or make additional model calls.

The initial release learns from accepted and manual edits to school-format reports. Other writing workflows consume the profile but do not currently submit learning signals. Suggestions require at least three separate draft roots and 80% agreement for a style dimension. Only signals from the last 180 days are considered. Older signals are removed on a subsequent learning event, and resetting or disabling learning clears earlier signals. No lesson notes, report prose, conversation excerpts, or edit instructions are copied into the signal table.
