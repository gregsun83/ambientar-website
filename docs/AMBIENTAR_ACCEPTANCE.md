# Acceptance tests (section 12)
| Test | Status | Evidence |
|---|---|---|
| A photos to vertical video | NOT RUN | |
| B photos to carousel | NOT RUN | |
| C platform captions | NOT RUN | |
| D dashboard to worker and back | NOT RUN | |
| E worker offline and recovery | NOT RUN | |
| F campaign scheduling | NOT RUN | |
| G failed provider, safe retry | PARTIAL, MOCKED | scripts/verify-adoption.mjs (rejection shown as problem) |
| H duplicate submission | PARTIAL, MOCKED | verify-adoption.mjs (second send refused) |
| I mobile create and schedule | PASSED, MOCKED Buffer | scripts/capture-guide.sh at 390x844 |
| J lead, appointment, follow-up | PARTIAL, local | verify-auth.mjs, verify-persistence.mjs |
| K tenant isolation | PARTIAL, local | verify-auth.mjs, verify-postgres.mjs |
| L restart persistence | PASSED local | verify-regressions.mjs |
| M tutorial accuracy | PASSED for dca1a57 only | capture-guide.sh |
