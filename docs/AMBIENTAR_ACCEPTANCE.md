# Acceptance tests, 2026-12-17
| Test | Result | Evidence |
|---|---|---|
| A vertical video | PASS | verify-studio.mjs: 1080x1920 h264+aac 14.2 s, frames inspected |
| B carousel | PASS | 4 slides 1080x1350 |
| C captions | PASS (real local model) | verify-studio.mjs |
| D dashboard to worker and back | PASS local | real worker.mjs over HTTP |
| E worker offline, then recovery | PASS | queued, then done; expired lease re-claimed in verify-postgres.mjs |
| F approved campaign scheduling | PARTIAL, MOCKED | scheduling verified; campaign generation not run |
| G failure and safe retry | PASS (provider MOCKED) | verify-studio, verify-adoption |
| H duplicates | PASS | one job per request; a post cannot be sent twice |
| I mobile create and schedule | PASS, MOCKED Buffer | capture-guide.sh at 390x844, no overflow; no real phone |
| J lead, appointment, follow-up | PASS local | verify-studio inquiry, verify-auth, walkthrough |
| K tenant isolation | PASS local | verify-postgres.mjs |
| L restart persistence | PASS local | verify-regressions.mjs |
| M tutorial accuracy | PASS local | capture-guide.sh completes the tour |
