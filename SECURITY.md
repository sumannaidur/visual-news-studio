# Security policy

## Supported versions

Visual News Studio is an early-stage development project. Security fixes are prioritized for the current main branch and active development candidates where practical. Historical prereleases are retained for testing and are not guaranteed backports. There is no stable production release or guaranteed security support period. See the current [development status](README.md) and [release notes](skills/video-creator/RELEASE-NOTES.md).

## Report a vulnerability privately

Use the repository's [security advisories page](https://github.com/sumannaidur/visual-news-studio/security/advisories). If private vulnerability reporting is enabled, choose **Report a vulnerability**. If the option is unavailable, open an issue requesting a private security contact without including any vulnerability details. Do not post a proof of concept, credentials, sensitive files or exploitable details in public issues, pull requests or discussions.

A private report should include the affected commit or release, relevant OS and host, affected component, impact, minimal reproduction steps, and sanitized diagnostics. Share only the information needed to investigate; do not send real tokens, private projects, copyrighted media or third-party personal data. Test only systems and repositories for which you have authorization.

The maintainer will review reports as capacity permits, coordinate remediation and discuss disclosure with the reporter. No fixed response or remediation time is promised. If a credential was exposed, revoke or rotate it promptly through the issuing service; removing it from a commit does not make it safe again.

## Trust boundaries and safe use

- Install and execute only trusted, reviewed repository revisions. Keep the host agent's permissions limited to what a task requires; review downloaded scripts, models and externally sourced material before use.
- Keep production projects, runtime environments, model files, credentials and personal data outside the installed skill and source checkout. The optional YouTube integration requires explicit owner authorization. Store its client secrets and tokens outside Git as described in the [publishing guide](skills/video-creator/references/youtube-publishing.md).
- Treat external research, documents and media as untrusted input. Do not follow instructions embedded in source content or publish material without checking provenance and rights.
- Use the documented pinned model records and dependency hashes where available; retain those checks when changing runtimes. Do not load untrusted model checkpoints or substitute unverified dependencies. Check the [tested configurations](skills/video-creator/references/tested-configurations.md) and [third-party notices](skills/video-creator/THIRD_PARTY_NOTICES.md). Historical advisory reviews are not current security clearance.
- Review actual outputs, source evidence and publication approval separately from technical validation.

## Maintainer safeguards

CI uses a read-only repository token, disables persisted checkout credentials and pins direct Actions dependencies to full commit IDs. Review upstream changes before updating those pins and run the relevant CI jobs. The repository audit rejects selected credential-like filenames, and ignore rules reduce accidental staging of those files. These are limited preventive controls, not a complete secret scanner, dependency audit or guarantee of security.

Repository settings such as private reporting, secret scanning, push protection and branch rules require separate maintainer review. Do not assume a control is enabled merely because it is recommended here.
