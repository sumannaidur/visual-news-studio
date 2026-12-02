# Discovery, audience research and editorial queue

This is the autonomous editorial entrance for an ongoing explainer channel, not a news-only mode. The goal is a surprising, undercovered explanation that can be verified and shown visually. No search can establish that nobody on the internet has ever covered an idea. Record the limits of actual searches. A gap is a hypothesis, not a guarantee of originality, audience reach or viral performance.

## Invocation

- A supplied topic or source: honor it. For a configured channel, compare it with the editorial history and warn about duplicates before producing. If the owner wants a distinct follow-up, give it a genuinely different explanatory question and record the relationship. Do not silently change an explicit topic.
- Bare /video-creator, "discover and create", or "next video": use the editorial queue below. Resume an active project before taking a new topic. When the queue is empty or stale, perform live discovery using the host's actual public search/browser tools, then add and reserve the best current candidate. Produce the reserved topic using the existing seven-stage workflow.
- "Discover topics" or "plan upcoming videos": research and queue without starting production. "Today’s news": use the same queue and the current-event checks in [Visual News](visual-news.md). Do not treat all discovery as news or automatically render every candidate.

The helper does not search the network itself. The host agent conducts live research using its available search tools, writes evidence and invokes the helper. If searches are blocked, report that fact; never pretend to have seen results or count unavailable searches as absence. No paid APIs, logins, scraping behind access restrictions, automatic scheduling or uploads.

## Search for the missing explanation

Compare several candidates across evergreen science, technology, history, economics, nature, infrastructure, everyday mechanisms and timely developments, as relevant to channel identity. Avoid generic viral-topic lists. Look for unanswered follow-up questions, surprising mechanisms hidden behind familiar objects, misunderstood findings, gaps between accessible explanations and source documents, and underexplained implications. A novel angle is more useful than obscure trivia. Start from actual questions and primary evidence. Verify with independent credible corroboration; if evidence is weak or contradictory, don't queue an unqualified claim.

Check search variants of the proposed *angle*, not just its topic: two or more distinct web and YouTube queries, appropriate audience-language and translated/alternative wording, existing closely related titles and direct links, what they explain, what remains uncovered. Try public Instagram searches when accessible and record actual limitations when not. Use relevant other public sources if available. Do not treat absent search results as proof of uniqueness, low view counts as low competition, or another creator's script as your own. Record dates, language, sampled results, and exact URLs. Compare local channel history first; stable cross-language concept keys and aliases guard against translating the same story into an accidental duplicate. A separate language edition or sequel needs a deliberate distinct editorial decision; never create one automatically.

## Find an audience, then design for it

State the concrete viewer segment, geography/language hypothesis, question or need, why the angle matters to them, and observed signals (e.g., genuine public questions, specific search results, reputable trend evidence or owner-provided analytics). No invented view counts, search volumes, demographics, retention or algorithmic predictions. Choose a supported locale after comparing the evidence and saved/explicit preferences; honor explicit user settings. An audience hypothesis is not permission to infer sensitive characteristics or target vulnerable people. Translate only if useful and verify the language. Choose platform-appropriate format, hook, pacing, cover, captions, title/description, keywords and genuine discussion prompt. YouTube and Instagram discovery behavior differs; design each publication treatment around its intended viewing context. Actual platform delivery is controlled by the platform and viewers, not the skill. No paid promotion, spam, misleading clickbait or guarantees of reach. After publication use owner-provided aggregate analytics to refine future hypotheses; never invent metrics.

## Candidate contract

Write one JSON per candidate (outside the skill). All fields below are required unless specified. Use actual source URLs and timestamps with timezone. Do not copy placeholder examples as evidence.

- schema: video-creator.discovery-candidate; version: 1
- concept_key: stable lowercase ASCII hyphenated identifier for the exact explanatory question, language-independent; question: actual selected topic text; aliases: equivalent questions in other wording/languages (optional list); angle, category, hook, payoff, visual_plan, limitations: meaningful topic-specific text
- kind: evergreen, current or seasonal; checked_at: timezone-aware ISO timestamp. Current candidates expire after 2 days, other candidates after 14 days; refresh research rather than silently reuse stale topics.
- sources: at least two rows {url,title,finding,publisher,role,accessed_at}; role primary or independent or context; at least one primary and one independent source, distinct publishers. This is admission for discovery, not a substitute for the production claim ledger.
- coverage_checks: at least four rows {platform,query,language,status,checked_at,observation,results}; platform web/youtube/instagram, status checked/unavailable, results is an actual sampled list of {url,title,comparison}, possibly empty for an observed empty result. At least two distinct checked web queries and two checked YouTube queries required. Log blocked access honestly; do not manufacture results.
- audience: {segment,geography,locale,need,rationale,distribution_strategy,signals,platforms}; signals rows {url,observation,accessed_at} from actual observed evidence; platforms map contains youtube and instagram, optionally youtube_shorts or other configured platforms, each {format,positioning,discovery_terms}; locale must be one of the five supported routes.
- assessment: each of curiosity, coverage_gap, evidence, audience_fit, visual_feasibility has {value:0..5 integer,reason:actual editorial justification}. The helper computes a weighted priority (25/25/20/15/15 respectively). This is a transparent heuristic, not predicted performance.

Queue multiple genuine candidates; reserve only one. Exact concept keys, normalized aliases and high lexical overlap reject possible duplicates conservatively. These are not a multilingual semantic search engine: the host must also compare actual meaning and prior records, including follow-ups. No bypass for duplicate keys; update existing candidate with refresh where appropriate.

## Persistent commands

From the skill root, use Python with the standard library only. Default store: per-user config directory video-creator/channel/editorial.sqlite3 (Windows %APPDATA%); it survives skill replacement. An explicit --db before the subcommand can choose another external SQLite file. Never put the store inside the installed skill or commit personal project history to Git. Back it up with the database closed. Configure public account URLs only; no credentials.

    python scripts/discovery.py configure --youtube https://www.youtube.com/@YOURCHANNEL
    python scripts/discovery.py configure --instagram https://www.instagram.com/YOURHANDLE/
    python scripts/discovery.py list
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
