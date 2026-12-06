# Rinemi — Public Release Security Review

Audit date: 2026-10-06  
Audit evidence baseline: `2e54187c745d2639b329c5335a164145e420d8ab`  
Current `main`: the latest documentation-reconciliation commit on `main`; exact-SHA runtime evidence must be re-recorded for the promotion candidate.  
R12 PR: #468 — merged at `fa37b536a50cf120b8f20062adcab57fc50d4bf2`  
Status: **NOT COMPLETE**

## Current production evidence — 2026-12-07

The current production baseline is `main` at `caad5f98e8e0475a6e9bf4fb8ce242b9e05904ee`.

- GitHub Pages deployment run #1753 (`47697285849`) completed successfully for that exact SHA.
- The deployed homepage, React entry, service worker, resource manifest, React JS/CSS, and pinned Supabase runtime returned HTTP 200. The deployment workflow compared staged and live SHA-256 values for each checked asset; all matched.
- The live offline/core-product smoke passed and captured the desktop/mobile Learning Card back.
- The automatic live security audit then ran against the deployed origin. It confirmed HSTS, the restrictive CSP meta policy, blocked inline script and handler injection, inert reflected/stored mnemonic XSS payloads, private source maps (HTTP 404), and denial of the unauthenticated Supabase learner-state read (HTTP 401).
- The same audit still reports three real response-header blockers: no HTTP `Content-Security-Policy` header, no `X-Content-Type-Options: nosniff`, and no HTTP `X-Frame-Options` or CSP `frame-ancestors` policy. A CSP meta element cannot provide `frame-ancestors`.

GitHub's Pages maintainers have stated that custom response headers are not supported by Pages; see [GitHub Community discussion #54257](https://github.com/orgs/community/discussions/54257). A repository `_headers` file therefore cannot be treated as an applied control on this host. The current GitHub Pages origin does not expose a server/CDN configuration layer for these headers.

A same-origin JavaScript frame guard is being added as defense in depth: it hides the application and displays a warning when the page is embedded. This is **not** equivalent to a response header and does not clear the clickjacking blocker; client-side code can be disabled or restricted by hostile iframe sandboxing. The HTTP header findings remain open.

**Required to clear the remaining header blockers:** choose a header-capable hosting origin or place a controlled proxy/CDN in front of a custom domain, then configure and verify the headers on live responses. This changes hosting/origin and may affect the service-worker scope, Supabase redirect allowlist, and OAuth callback URLs; it is not being changed implicitly in this repository-only task.

R12 repository hardening is landed on `main`. This document records only verified repository/production evidence; it does not treat an old PR or prior release candidate as current-main verification.

## Verified findings and fixes

### 1. Unsafe DOM / XSS sinks — LANDED
R12 removes the audited browser-runtime HTML-construction sinks from the security-sensitive paths and isolates the legacy compatibility loader. The remaining `document.write` path is limited to a fixed same-origin script list in `legacy-loader.js`; it does not consume user/provider-controlled data.

`scripts/test-r12-security.mjs` includes source-level sink scanning and JavaScript syntax parsing.

### 2. CSP / remote runtime — LANDED
`index.html` carries the restrictive CSP meta policy and no longer contains the inline theme/legacy bootstrap code. Theme bootstrap and legacy loading are same-origin external scripts. The Supabase browser runtime is vendored/pinned rather than loaded from a remote JavaScript CDN.

Live response-header evidence is still **not verified for current main**.

### 3. Supabase RLS / non-owner access — VERIFIED
Production project: Supabase ref `vbrtzkejodkddfdbolbo`.

Production inspection confirmed RLS on `public.user_learning_state`, owner-scoped SELECT/INSERT/UPDATE/DELETE policies using `auth.uid() = user_id`, and no `anon` table grants. Prior live non-owner verification observed zero visible owner rows and rejected a non-owner INSERT; UPDATE/DELETE against the owner row affected no rows and the transaction was rolled back.

### 4. Backup integrity / payload limits — LANDED
Portable backup integrity is version 2 with SHA-256 over the complete backup envelope. Version-1 backups remain migratable only after their legacy integrity check; migrated backups receive the v2 checksum. Restore validates integrity before applying data.

Imported backup files are capped at 5 MiB before JSON parsing, with sync/restore payload limits enforced by the R12 boundary.

### 5. Dependency / third-party runtime supply chain — LANDED
`@supabase/supabase-js@2.117.2` is pinned and vendored by `scripts/vendor-supabase.mjs`. R12 also adds source, staged-artifact, dependency-audit, source-map, and remote-runtime checks.

## Current production blocker

### Supabase leaked-password protection — VERIFIED OPEN
The production Supabase Security Advisor was re-checked on 2026-10-06 and still reports `auth_leaked_password_protection` as disabled.

Supabase's current documentation states that leaked-password protection is available on the Pro plan and above; the Free plan does not include it. The available connected Supabase tooling does not expose an Auth-settings mutation for enabling it, so there is no safe repository-side fix for this finding.

**Status:** unresolved and release-blocking. The production Auth setting must be enabled operationally, after which the Security Advisor must be re-run.

## Current-main verification gaps

The audit evidence baseline is `2e54187c745d2639b329c5335a164145e420d8ab`; the documentation reconciliation subsequently advanced `main` to the current documentation head recorded above. The audit baseline commit had no workflow runs attached through the current GitHub workflow-run query, so the earlier R12 PR CI evidence remains historical and is not promoted to a current-main claim.

Still required before R12 sign-off:

1. Run the R12 security/source/dependency/build/staged-artifact gates against the current `main`.
2. Verify the current deployed Pages candidate, including artifact hashes and HTTP response headers/CSP.
3. Re-run the production Security Advisor after leaked-password protection is enabled.
4. Record same-SHA deployment/live smoke evidence for the promotion candidate.

## Scope boundary

No R12 change redesigns persistence, the learner model, FSRS scheduling, adaptive planning, evaluation/grading, Vocabulary, Grammar, or unrelated UX architecture.

## Sign-off rule

R12 may be marked complete only after current-main repository security gates pass, the promotion candidate is hash-verified in the deployed environment, relevant live security headers are verified, and the remaining production Security Advisor finding is cleared.


## Agent-safe disposition

R12 repository implementation is **DONE / LANDED** through PR #468 (`fa37b536a50cf120b8f20062adcab57fc50d4bf2`). **Do not restart R12 implementation or repeat the full repository audit** unless a concrete regression or new security finding is demonstrated on current `main`.

Remaining R12 work is acceptance evidence only: current-main security gates, same-SHA deployment/artifact/header/live-smoke verification, and operational clearance of `auth_leaked_password_protection`. The leaked-password finding is external Supabase configuration/plan work, not missing repository implementation.
