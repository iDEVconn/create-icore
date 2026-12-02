# Credentials checklist (review item 21)

## Why

After scaffolding with Supabase/Firebase/etc. the `.env` files hold placeholders in up to five
places and nothing says which value goes where. The owner's goal: the user knows exactly which
value to paste into which file. Entering secrets in the wizard is explicitly not the goal.

## Approaches

1. Checklist in next steps only. 2. **Checklist + `doctor` hints (chosen).** 3. Optional wizard
   input that fills the files (deferred: secret handling, skip and non-interactive rules, Firebase).

## Design

- `lib/credential-hints.ts`: env key → provider + where-to-find text (Supabase, Firebase,
  Cloudinary, R2, D1); one source for the guide and for doctor.
- `docs/SETUP.md` written at scaffold time from the real `.env` files: only keys of chosen
  providers that are empty or placeholders, grouped per file; a monolith lists only
  `apps/monolith/.env`; nothing is written for local-only providers.
- Next steps: "fill in the credentials listed in docs/SETUP.md" + the `doctor` command, shown
  when a chosen provider needs credentials.
- `doctor`: appends `KEY: where to find it` to the env warning, filtered by the blueprint's
  providers (all when the blueprint is old); `eyJ...` and an elided PEM key count as placeholders
  (doctor missed them before).

## Non-goals

Wizard input of secrets, validating values against a provider, optional/OAuth keys.
