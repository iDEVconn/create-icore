# Quickstart (review item 23)

Goal: a first-time user reaches a running app with four commands, without opening the 17 runbooks.

Decision (owner): a separate file `docs/QUICKSTART.md`, linked from the READMEs.

- Repo `docs/QUICKSTART.md`: the `--local` path (scaffold, `docker compose up -d …`, `yarn dev`,
  register), doctor, and "Next" links; linked from the root README and the create-icore README.
- Generated `docs/QUICKSTART.md` (`lib/quickstart.ts`, written for every scaffold): install step
  only without install, SETUP.md/doctor step only when a provider needs credentials, compose line
  from `localInfraServices`, dev command per package manager, open URL per ui/auth. Linked from the
  generated README's Quick start.
- Non-goals: a tutorial, per-provider setup (SETUP.md), Windows notes.
