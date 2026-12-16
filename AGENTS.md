# UDTL release policy

- Develop on `staging` or a topic branch based on the latest `origin/staging`. Inspect the current checkout and preserve any uncommitted changes. This policy supersedes earlier instructions to ship changes directly.
- Keep production frozen during development. Do not push directly to `main` or `production`, merge a release, run production workflows, change real accounts, or apply a remote migration as part of normal development.
- Use the isolated staging server and test fixtures. Never point a staging page at production Supabase, Telegram or production credentials. Test migrations in disposable databases only.
- Follow RELEASE.md. Only promote an exact tested revision after the owner has explicitly requested its release. If a check fails or the revision changes, stop the promotion and fix it on staging.

## Efficient use of context

- Start with targeted searches and relevant sections, callers and tests. Expand to full files, logs or screenshots whenever the evidence is incomplete or conflicting.
- Use the local `filesystem-context` skill when available for large files, verbose logs, tests and releases. Keep full non-sensitive logs outside the repository. Review concise summaries first, then inspect failures, warnings and unexpected skips in the original output.
- Keep progress updates brief. Report new findings, blockers and decisions. Avoid repeating unchanged output or sending unchanged screenshots.
- Run focused checks while iterating. Group related fixes before starting full CI. Reuse a result only when the revision, working changes, inputs and environment still match and the result is conclusive.
- Quality takes priority over saving tokens. Preserve root-cause analysis, regression coverage, visual checks and all approvals. Follow `RELEASE.md` on every release, including fresh checks after changes, all five CI suites and the release gate for the exact commit, and verification of the deployed version.
