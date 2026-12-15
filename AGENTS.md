# UDTL release policy

- Develop on `staging` or a topic branch based on the latest `origin/staging`. Inspect the current checkout and preserve any uncommitted changes. This policy supersedes earlier instructions to ship changes directly.
- Keep production frozen during development. Do not push directly to `main` or `production`, merge a release, run production workflows, change real accounts, or apply a remote migration as part of normal development.
- Use the isolated staging server and test fixtures. Never point a staging page at production Supabase, Telegram or production credentials. Test migrations in disposable databases only.
- Follow RELEASE.md. Only promote an exact tested revision after the owner has explicitly requested its release. If a check fails or the revision changes, stop the promotion and fix it on staging.
