# Discovery, audience research and editorial queue

This is the autonomous editorial entrance for an ongoing reality-based visual storytelling channel, not a news-only or classroom-explainer mode. The goal is a compelling real-world story with a verifiable premise, meaningful consequences, a distinctive angle and a feasible visual treatment. No search can establish that nobody on the internet has ever covered an idea. Record the limits of actual searches. A gap is a hypothesis, not a guarantee of originality, audience reach or viral performance.

## Timely curiosity default

Every autonomous discovery starts with actual global live research, even if the queue already contains a fresh candidate. Resume active production first. Search the preceding 24 hours, today and tomorrow in Asia/Kolkata, then verified new developments or confirmed scheduled events within seven days. Search official event calendars, launch schedules, public notices, credible local and international reporting, science, technology, infrastructure, nature, business, culture and society. Compare actual event date/time, original report date, update date, local time zone and what is newly happening; a repost of an old incident is not a new event. Verify schedules close to production and before delivery; label uncertainty, postponement or cancellation honestly. For date-only evidence record the precision and use a conservative time boundary for eligibility/expiry, not a fabricated precise event time in narration. A scheduled event is not a completed event. Prioritize the overlooked angle behind the headline, with a truthful surprising hook, visible progression and earned answer that makes viewers want to finish. Do not equate low coverage with demand, invent exclusivity, or optimize for shock.

Store normally 3–5 admissible candidates including useful upcoming dates, reserve one, and leave the others in the persistent queue. Prefer the previous-24-hours/today/tomorrow tier over other seven-day current candidates, then evergreen/seasonal fallback only if actual timely discovery was unsuccessful or explicitly requested. Audience relevance, verified premise and feasible visuals remain admission prerequisites regardless of score. Search variants and actual coverage before ranking. Refresh old records instead of deleting them. Do not queue an unsupported event just to meet a quota.

## Invocation

- A supplied topic or source: honor it. For a configured channel, compare it with the editorial history and warn about duplicates before producing. If the owner wants a distinct follow-up, give it a genuinely different explanatory question and record the relationship. Do not silently change an explicit topic.
- Bare /video-creator, "discover and create", or "next video": use the editorial queue below. Resume an active project before taking a new topic. Before reserving any queued candidate, perform fresh live discovery using the host's actual public search/browser tools, compare credible stories under the current reality-story policy, then add and reserve the best current candidate. Before reserving any existing queued candidate, check that the current angle still satisfies the selection procedure; refresh its evidence and assessment when necessary. Produce the reserved topic using the existing seven-stage workflow.
- "Discover topics" or "plan upcoming videos": research and queue without starting production. "Today’s news": use the same queue and the current-event checks in [Visual News](visual-news.md). Do not treat all discovery as news or automatically render every candidate.

The helper does not search the network itself. The host agent conducts live research using its available search tools, writes evidence and invokes the helper. If searches are blocked, report that fact; never pretend to have seen results or count unavailable searches as absence. No paid APIs, logins, scraping behind access restrictions, automatic scheduling or uploads.

## Select a reality story

When the owner delegates topic selection, compare normally 3–5 genuinely plausible angles from actual research, rather than start with a concept and find reasons to animate it. Prefer experiences people recognize, hidden systems and industries, decisions and incentives, documented unusual events, historical consequences, overlooked infrastructure, money and society, technology and everyday mysteries. Science or nature is welcome when the central story concerns a real situation, discovery, phenomenon or consequence rather than a textbook lesson. Honor explicit educational requests; do not silently swap an explicitly requested subject. These are editorial preferences, not a whitelist of categories or a ban on a native style.

For each plausible angle, answer in the existing candidate fields and comparison notes:

- **Real premise and stakes:** What actually happened, happens in a documented system, or is observable in the world? Who or what is affected and why would the intended viewer care? Verify the surprising premise itself; avoid universal claims from isolated anecdotes, sensational framing, invented hidden motives or a question with a false premise.
- **Curiosity:** What specific unexpected contrast, decision, consequence or evidence opens the question? What can be revealed as the viewer follows the story? A dramatic adjective, abstract definition, list of facts or obscure trivia is not a hook.
- **Evidence and payoff:** What primary evidence and independent corroboration establish the answer, relevant limits and counterexamples? Distinguish a real incident from a general documented practice, a representative illustration from an actual reconstruction, and established causes from unknown or disputed ones. Reject a premise whose promised answer the sources cannot establish; narrow or reframe it truthfully before selection.
- **Visual journey:** What will the audience actually witness? Identify an achievable opening situation, progression through evidence, decisions or state changes, and visible consequence/answer. Identify relevant actual setting, people, objects, documents or geography; do not require characters when the evidence itself is the story. Check the hardest meaningful shot against supported local tools and resources. If the best achievable treatment is a static lecture or disconnected icon montage, find a better angle or treatment before committing.
- **Audience and distinctiveness:** What documented viewer question or observable signal supports relevance, and what fresh useful angle exists relative to real coverage? A familiar subject with a strong specific answer can beat an obscure undercovered topic. Do not treat search absence as demand or novelty as a guarantee of retention.

Reject materially unsupported, misleading, irrelevant or infeasible candidates before scoring. An apparently high weighted score does not override these editorial prerequisites. Record concise comparisons and rejection reasons in the selected candidate's existing assessment reasons/limitations and project research notes; do not add an extra schema or approval step. Prefer a defensible topic with a strong story over the easiest renderer demo. Do not invent suspense, recreate private actions as facts, sensationalize harm, or supply harmful operational details. Use verified dates and attribution for actual events; do not confuse current reporting with event dates.

## Search for the missing explanation

Search real questions, observations, primary records and credible independent accounts. Look for gaps between what an audience experiences or believes and what the verified evidence shows, including meaningful tradeoffs and downstream consequences. Avoid generic viral-topic lists. A novel angle is useful only if the underlying story matters and can be told truthfully.

Check search variants of the proposed *angle*, not just its topic: two or more distinct web and YouTube queries, appropriate audience-language and translated/alternative wording, existing closely related titles and direct links, what they explain, what remains uncovered. Try public Instagram searches when accessible and record actual limitations when not. Use relevant other public sources if available. Do not treat absent search results as proof of uniqueness, low view counts as low competition, or another creator's script as your own. Record dates, language, sampled results, and exact URLs. Compare local channel history first; stable cross-language concept keys and aliases guard against translating the same story into an accidental duplicate. A separate language edition or sequel needs a deliberate distinct editorial decision; never create one automatically.

## Find an audience, then design for it

State the concrete viewer segment, geography/language hypothesis, question or need, why the angle matters to them, and observed signals (e.g., genuine public questions, specific search results, reputable trend evidence or owner-provided analytics). No invented view counts, search volumes, demographics, retention or algorithmic predictions. Choose a supported locale after comparing the evidence and saved/explicit preferences; honor explicit user settings. An audience hypothesis is not permission to infer sensitive characteristics or target vulnerable people. Translate only if useful and verify the language. Choose platform-appropriate format, hook, pacing, cover, captions, title/description, keywords and genuine discussion prompt. YouTube and Instagram discovery behavior differs; design each publication treatment around its intended viewing context. Actual platform delivery is controlled by the platform and viewers, not the skill. No paid promotion, spam, misleading clickbait or guarantees of reach. After publication use owner-provided aggregate analytics to refine future hypotheses; never invent metrics.

## Candidate contract

Write one JSON per candidate (outside the skill). All fields below are required unless specified. Use actual source URLs and timestamps with timezone. Do not copy placeholder examples as evidence.

- schema: video-creator.discovery-candidate; version: 1
- concept_key: stable lowercase ASCII hyphenated identifier for the exact explanatory question, language-independent; question: actual selected topic text; aliases: equivalent questions in other wording/languages (optional list); angle, category, hook, payoff, visual_plan, limitations: meaningful topic-specific text
- kind: evergreen, current or seasonal; checked_at: timezone-aware ISO timestamp. Current candidates expire after 24 hours or at their scheduled event boundary if sooner; other candidates after 14 days. Current candidates require event_at (timezone-aware ISO date/time boundary), event_status (occurred, ongoing, scheduled), event_date_basis (source and precision), fresh_development (actual new event). For date-only sources use an explicitly noted conservative boundary, never imply exact time. Evergreen/seasonal candidates require fallback_reason. Refresh research rather than silently reuse stale topics.
- sources: at least two rows {url,title,finding,publisher,role,accessed_at}; role primary or independent or context; at least one primary and one independent source, distinct publishers. This is admission for discovery, not a substitute for the production claim ledger.
- coverage_checks: at least four rows {platform,query,language,status,checked_at,observation,results}; platform web/youtube/instagram, status checked/unavailable, results is an actual sampled list of {url,title,comparison}, possibly empty for an observed empty result. At least two distinct checked web queries and two checked YouTube queries required. Log blocked access honestly; do not manufacture results.
- audience: {segment,geography,locale,need,rationale,distribution_strategy,signals,platforms}; signals rows {url,observation,accessed_at} from actual observed evidence; platforms map contains youtube and instagram, optionally youtube_shorts or other configured platforms, each {format,positioning,discovery_terms}; locale must be one of the five supported routes.
- assessment: each of curiosity, timeliness, evidence, coverage_gap, visual_feasibility has {value:0..5 integer,reason:actual editorial justification}. The helper computes a weighted priority (30/25/20/15/10 respectively). The queue ranks eligible current-event tiers before the weighted score; audience relevance remains mandatory editorial evidence. Give each reason the actual basis from the reality-story selection procedure, not generic scores. The helper stamps the existing candidate with editorial_policy=timely-reality-v2 on admission or refresh; this is a ranking policy marker, not proof of editorial quality. This is a transparent heuristic, not predicted performance.

Queue multiple genuine candidates; reserve only one. Existing queued records without the current editorial policy marker are listed as stale/requiring refresh and cannot be newly reserved until the agent reassesses them using fresh evidence. Refresh keeps the original topic identity; if a genuinely different angle is needed, add a distinct candidate after duplicate review. Active, created and published history is preserved; do not delete it or interrupt an active project solely for this policy change. Exact concept keys, normalized aliases and high lexical overlap reject possible duplicates conservatively. These are not a multilingual semantic search engine: the host must also compare actual meaning and prior records, including follow-ups. No bypass for duplicate keys; update existing candidate with refresh where appropriate.

## Persistent commands

From the skill root, use Python with the standard library only. Default store: per-user config directory video-creator/channel/editorial.sqlite3 (Windows %APPDATA%); it survives skill replacement. An explicit --db before the subcommand can choose another external SQLite file. Never put the store inside the installed skill or commit personal project history to Git. Back it up with the database closed. Configure public account URLs only; no credentials.

    python scripts/discovery.py configure --youtube https://www.youtube.com/@YOURCHANNEL
    python scripts/discovery.py configure --instagram https://www.instagram.com/YOURHANDLE/
    python scripts/discovery.py list
    python scripts/discovery.py export
    python scripts/discovery.py add CANDIDATE.json
    python scripts/discovery.py next
    python scripts/discovery.py reserve

The list is grouped into next, active, blocked, created, published, stale and accounts; it can be redirected to an external JSON file. Reserve is atomic, priority-ordered and returns the active topic instead of creating a second project. Initialize the normal production ledger with the exact candidate question as topic, both --production and --subject-neutral, and copy the actual discovery candidate/decision into the project's research outputs. Use the selected audience and appropriate per-scene visual treatments in the creative plan and publishing package.

    python scripts/discovery.py link TOPIC_ID PROJECT
    python scripts/discovery.py block TOPIC_ID "actual unresolved blocker"
    python scripts/discovery.py refresh TOPIC_ID UPDATED-CANDIDATE.json
    python scripts/discovery.py retry TOPIC_ID
    python scripts/discovery.py created TOPIC_ID --publication-manifest publication/first/manifest.json

Link requires a real project ledger and matching pinned topic. Created requires all seven stages complete, passing canonical QA and current output hashes. A blocked or partial render is not a completed video. Retry linked work rather than discard it. The generated publication package remains separately reviewed; human approval is not granted by the queue. For an explicit topic, write an identity JSON with concept_key, question and optional aliases. Run check before initializing; if no duplicate, track the actual project after initialization. It uses the same created gate without inventing discovery evidence. If check finds an already queued candidate, reserve that candidate only if it is the selected next topic, or ask the owner about the existing record; do not duplicate it. Never claim an incomplete test was created.

    python scripts/discovery.py check IDENTITY.json
    python scripts/discovery.py track IDENTITY.json PROJECT

    python scripts/discovery.py import-history HISTORY.json --confirm-owner-report
    python scripts/discovery.py published TOPIC_ID youtube ACTUAL_VIDEO_URL --confirm-owner-report
    python scripts/discovery.py published TOPIC_ID instagram ACTUAL_REEL_URL --confirm-owner-report

History JSON contains concept_key, question, optional aliases. Import only genuinely completed owner-confirmed prior work; this is recorded as owner-declared, not canonical QA verified. Published records require an actual post URL and explicit owner report; the helper does not verify it online or upload anything. Record each platform separately. Do not invent existing channel history or classify a video as posted based on a local file. If channel inventory is unavailable, state that historical deduplication is incomplete. Keep the queue and historical records; never erase prior topics during an update. An event log retains changes and decisions.

After the actual render, follow [audience and publishing](audience-publishing.md) for the branded derivative and platform-specific metadata. Report the selected topic, evidence gap, intended audience, actual project status and next queued topics. Do not promise background activity; invoke discovery again when requested.

With enabled branding, record created only after the complete publication manifest and its files verify; unbranded projects need no manifest. Discovery scores are hypotheses: reserve 5/5 for unusually strong documented evidence. Do not relabel press releases about their own institution's study or unverified aggregations as independent corroboration just to satisfy admission.

## Excel-readable topic tracker

The authoritative SQLite memory remains at `%APPDATA%/video-creator/channel/editorial.sqlite3` on Windows. After queue discovery, refresh, reservation, production completion and owner-confirmed publication, run `python scripts/discovery.py export` to regenerate `%APPDATA%/video-creator/channel/topics.csv` (UTF-8 BOM, open in Excel). Use `--output PATH.csv` for a different external destination. This is an export, not a second editable database. It lists current ranked topics first, all other history including stale topics, question, category, event date/status, hook, payoff, score, source URLs, expiry, project and actual published URLs. Keep the full evidence in SQLite. If Excel locks the destination, close it or export elsewhere and report the failure; never lose the authoritative queue. No spreadsheet dependency, scheduling or uploads.


Use `python scripts/discovery.py project-status PROJECT` to locate the queue record linked to the exact project ID and resolved folder before marking production created. A same-question record linked to another project is reported separately and must not be silently reassigned or credited with the new video.

## TP2-E.4–E.5 independent production reservations

Default `next`/`reserve` still resumes active work; the response includes all active reservations in deterministic order. For an explicitly separate production, use `reserve --independent --topic-id TOPIC_ID` (or omit the ID to select the highest ranked fresh queued candidate). `next --independent` is read-only. Explicit `track` can associate another distinct project even when older work is active. SQLite removes the obsolete global one-active index while retaining concept and project path uniqueness; command transactions serialize reservations. Project IDs are also checked against existing associations, including copied ledgers; retry revalidates the exact linked question and identity. Existing duplicates are not bypassed, and no active project is silently abandoned or completed. No concurrent rendering is required.
