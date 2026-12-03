# Owner-approved YouTube publishing

Separate from production; Instagram remains manual. Never invoke upload from ordinary /video-creator generation. Human review of the exact rendered video, factual freshness, rights, platform eligibility, metadata, audience classification and synthetic-media disclosure is required. Ask for explicit owner approval of the prepared digest, destination channel, privacy and schedule before any upload. Do not infer these flags or approve on the owner's behalf. No automatic upload or background scheduler.

## Setup

Use the owner's Google Cloud desktop OAuth client for YouTube Data API v3. Store client_secrets.json in %APPDATA%/video-creator/publishing/youtube (outside installed skill and Git). Do not expose credentials or token.json in logs, chat, project bundles or commits. The local token file is protected by user directory permissions (on Windows confirm current-user-only ACL; on Unix writes use mode 0600). Install optional packages into a dedicated local environment using scripts/youtube-requirements.txt; no production rendering dependency. Example from skill root:

```powershell
$pub = "$env:APPDATA\video-creator\publishing\youtube"
python -m venv "$pub\venv"
& "$pub\venv\Scripts\python.exe" -m pip install -r scripts/youtube-requirements.txt
& "$pub\venv\Scripts\python.exe" scripts/youtube_publisher.py authorize
```

Consent happens in the local browser, using the intended channel account. The scope youtube.force-ssl covers upload, verification and optional timed captions; it is broad, so explain that scope and protect the credential. The skill only calls documented endpoints used here. The authorize command reports channel ID and title, never tokens. Refresh locally as needed (testing-mode consent may expire). No passwords, API keys or app secrets in prompts.

## Prepare and approve

Run prepare with real project path, current publication manifest, channel ID returned by authorize, platform, privacy and owner-supplied made-for-kids and synthetic-media choices. Example placeholders only:

```powershell
& "$pub\venv\Scripts\python.exe" scripts/youtube_publisher.py prepare --project "PROJECT_PATH" --manifest publication/v2/manifest.json --platform youtube_shorts --channel "CHANNEL_ID" --privacy private --made-for-kids no --synthetic-media yes
```

For native scheduling add --publish-at "YYYY-MM-DDTHH:MM:SS+05:30" (actual future time, private until publication). For immediate public or unlisted upload choose the explicit privacy value and omit publish-at. Private is default and recommended for first live test. Review prepared metadata including source links, audio credits and disclosures. The exact package and upload parameters determine approval digest. Owner must approve the exact digest and actual video; an agent may not fabricate approval. Repeat same arguments with upload instead of prepare and --approve "APPROVED_DIGEST". If any artifact or setting changes, prepare and obtain approval again. No upload when only asked to prepare.

The upload uses resumable chunks, bounded SDK retries within the same request, durable SQLite reservation before transfer, and refuses duplicate channel/project or identical media. If interrupted with unknown result, do not retry a new upload: inspect YouTube Studio, then reconcile the actual video ID after owner confirmation. Cross-process resumable-session continuation is not implemented; ambiguous failures require manual reconciliation. The tool deliberately has no automatic deletion or reset command. YouTube accepts schedule server-side, so laptop need not stay on after confirmed scheduling. A returned ID alone is not publication.

## Verification and recovery

Run list to see upload records. Run status --channel CHANNEL_ID --project-id PROJECT_ID to verify remote privacy, processing status, schedule and URL. If unknown upload outcome but video exists, run reconcile with same channel/project ID, --video-id VIDEO_ID --confirm-owner-match after matching actual media and title in Studio. A title match alone does not prove media identity. Only verified public and processed videos update existing completed topic history and CSV; scheduled/private/unlisted states remain in uploads.sqlite3, not marked published. No local scheduler or ongoing polling; invoke status again after schedule time. Platform processing, quota, account restrictions and visibility changes remain possible.

Optional separate owner-approved captions command with channel, project ID, project path, current manifest, platform and --confirm-owner uploads exactly one pinned SRT, checks existing named track first and never alters video status. For a public launch requiring a separate caption track, upload privately first, add captions, then schedule manually in Studio; automated rescheduling of an existing private upload is not implemented. Burned-in captions remain present as rendered. Thumbnail uploads, comments and Instagram API are out of scope. Verify current YouTube rules, title/description limits and restrictions before upload.

Official references: https://developers.google.com/youtube/data/guides/uploading_a_video , https://developers.google.com/youtube/data/reference/rest/v3/videos/insert , https://developers.google.com/youtube/data/reference/rest/v3/videos , https://developers.google.com/youtube/data/reference/rest/v3/captions/insert . Mock tests do not prove account authorization or live publishing.
