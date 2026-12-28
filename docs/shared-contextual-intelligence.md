# Shared contextual intelligence

| Workflow | Context before this change | Current integration |
| --- | --- | --- |
| Ask OASIS and Weekly Briefing | Confirmed observations from a recent sample and the first objectives from the active framework. | Shared retrieval selects relevant evidence, recorded judgements, suggested next steps, curriculum and current classroom priorities. Briefing confines its observation sample to seven days. |
| School report drafts | Separate queries for confirmed observations, private notes, reviewed uploads, the active framework and the last PTC draft. | Shared context ranks evidence against the approved report sections. A teacher can refine one section of a saved draft, with that section guiding retrieval. |
| ASB Report Helper | Its own evidence queries, calibration notes, PTC exclusion checks and an ASB writing contract. | Shared context supplies the evidence and background. The ASB format, inquiry units and checks for reused examples still govern the output. |
| Learner Insight and PTC Notes | Independently scoped evidence and private calibration retrieval with workflow-specific synthesis rules. | These routes continue using their current retrieval. |
| Planning ideas and Today’s Focus | Planning ideas receive a selected curriculum objective and progression target. Today’s Focus uses classroom coverage, recent evidence and saved weekly priorities. | These workflows continue using their current inputs. Ask OASIS can use the same saved planning priorities in its answers. |
| Observation and teacher-note analysis, dictation, and document import | Primarily the material being processed, plus an applicable framework or a specific trusted focus reference. | These workflows still operate on the specific submission. Confirmed observations and reviewed uploads can become sources in later requests. |

The shared server layer uses the signed-in session and the current school and class. It checks a selected learner against the active roster and applies database row-level security alongside explicit scope filters. Private notes, prior drafts and reviewed uploads are loaded only for a specific learner’s reporting request. Stored names are replaced with initials, and the privacy check excludes source passages that still contain sensitive details.

Recent records form a bounded candidate set. Specific chat questions and single-section refinements also search for older observations with matching terms. The final selection favors relevant records, reserves room for different report sections, and applies per-category and overall prompt limits. Serialized UTF-8 bytes provide a conservative token ceiling. Observations, recorded judgements, dated baseline assessments, proposed next steps, private calibration and historical writing are sent as separate fields.

The approved school format takes priority over a teacher’s saved writing preference. A preference belongs to the signed-in teacher and can be changed from school report drafts. Finalized material is available when a reviewed import is marked final. OASIS treats existing generated reports as draft history and uses confirmed evidence to support new report claims.
