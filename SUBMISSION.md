# Incubyte assessment — submission checklist

Candidate: Mayank Gupta
Project: Gather — Event Ticket Booking System

## Included

- Complete React/TypeScript/Tailwind frontend and Express/Mongoose backend.
- Setup guide, admin setup, API documentation and screenshots in README.md.
- 81 passing service/API tests (mocked persistence); 22 browser checks (API fixtures).
- Actual build/typecheck/coverage evidence and honest MongoDB integration limitation.
- Git history with red/green steps and AI co-author attribution.
- My AI Usage section with a candidate reflection draft based on reported actions.
- Verified Git bundle supplied separately. Deployment is optional and not included.

## Required before uploading

- Add the complete public ChatGPT conversation link or complete permitted export to prompts/. The supplied private conversation URL cannot be used by reviewers. Do not substitute a summary.
- Review the AI usage reflection for accuracy.

## Test limitation

The candidate reported the main flows working locally against Atlas. The build host cannot start MongoDB; 56 integration tests were skipped at suite setup. Concurrency and rollback are implemented and have real integration tests, but no automated live-database pass is claimed. Include this limitation rather than changing test results.

## Fastest submission route

Upload Mayank-Gupta.bundle through the assessment's actual upload form. The PDF supplied here contains only an upload-link placeholder, so retrieve the real form from the assessment email/portal. Alternatively push to your own public GitHub repository and submit its URL. A source ZIP alone is not the requested Git submission format.

If adding the chat link after downloading, extract the source ZIP, open a terminal in its root and run:

```bash
node scripts/finalize-submission.cjs 'https://chatgpt.com/share/YOUR-ACTUAL-SHARE-ID'
```

This writes the provided link, commits only the evidence/checklist changes and produces a verified ../Mayank-Gupta.bundle. It does not export the conversation or verify public accessibility; open the link in a private browser window to check it contains the complete session. Only credentials, personal information and local paths may be redacted according to the assessment.
