# CloudMeet Web Versioned Release Design

## Intent

Add a repeatable version allocation and GitHub Release flow for the CloudMeet fork of Jitsi Meet Web in `D:\code\jitsi\cloudmeet-web`, modeled on the existing CloudMeet App Web release loop. The release should deliver the repository's actual deployable Web source package, not a React Native SDK package or a bare webpack build directory.

## Goals

- Keep a validated `major.minor.patch` version ledger, starting at `0.0.0`, and increment the patch component for each new release run.
- Allocate a version once per GitHub Actions run, preserve run/version history for replay idempotency, and serialize allocation runs.
- Commit and push the updated ledger on `main` before building; build from the exact resulting commit SHA.
- Run the repository's canonical Web build/package steps and publish `cloudmeet-web-<version>.tar.bz2` with a SHA-256 sidecar. The package contains a top-level `cloudmeet-web/` directory and is intended for the CloudMeet `cloudmeet-web` Compose service.
- Add regression/contract tests and a repository skill named `cloudmeet-web-help` that defaults to starting and monitoring a release when invoked for a general release request; after verified success, ask whether deployment is needed.
- Keep the React Native SDK's existing npm release workflow independent and unchanged.

## Non-goals and safety boundaries

- No automatic server deployment. The repository contains no authoritative Web deployment procedure or confirmed target, so `cloudmeet-web-help` must not perform remote mutations; it can report the Release and ask the user to use the separately governed deployment workflow.
- No changes to the `release-rnsdk.yml` npm workflow, package publication settings, mobile app workflows, source code behavior, Docker configuration, or project version in `package.json`.
- No local rebuild as part of release; Actions creates the package once and the Release asset is the deployment input.
- No source mutation except the version ledger commit made by the allocation workflow.

## Approaches considered

1. **Actions allocates, builds the canonical Web payload, repackages it under `cloudmeet-web/`, and publishes a checksum-verified Release (recommended).** This mirrors App Web's release guarantees while respecting this repository's build/deploy assets and the CloudMeet service naming; deployment remains outside this skill because the remote update procedure is not documented here.
2. **Publish only `build/` or `libs/`.** Rejected because the Makefile's source package also includes HTML, CSS, fonts, images, sounds, language data, and runtime assets needed by the Web service.
3. **Reuse `release-rnsdk.yml`.** Rejected because it publishes an npm SDK package, has different inputs and credentials, and is unrelated to the Web server archive.

## Proposed files and behavior

- `deploy/version-ledger.cjs`, `deploy/version-ledger.json`, and tests: adapt the existing CloudMeet version allocator pattern, retaining schema checks, safe semver-like numeric parsing, atomic writes, overflow handling, and idempotency for an already recorded GitHub run ID.
- `.github/workflows/release-cloudmeet-web.yml`: manual dispatch on `main`, serialized concurrency, allocate/commit/push the version, capture the resulting commit SHA, checkout that exact SHA, install dependencies using the repository's supported Node/npm versions, run the canonical Web build/package steps, create a deployment archive with a top-level `cloudmeet-web/` directory, validate it, create its SHA-256 sidecar, upload the exact files as an Actions artifact, then publish a version-tagged GitHub Release.
- Release archive: `cloudmeet-web-<version>.tar.bz2`, containing the deployable Web files under `cloudmeet-web/`; checksum asset: `cloudmeet-web-<version>.tar.bz2.sha256`. The archive itself is the deployable artifact; do not nest an unchanged `jitsi-meet.tar.bz2` inside it.
- `skills/cloudmeet-web-help/SKILL.md`: on general invocation/release request, verify workflow availability, dispatch exactly once, monitor the exact run through terminal state, and report version/assets/URLs only after all release jobs succeed. Explicit status-only requests inspect without dispatch. After release success, ask whether the user needs deployment, but do not deploy or claim a deployment method; refer to the separately governed deployment process.
- Contract tests: cover allocator replay and invalid ledger handling, main-only serialization and ordering, allocation commit before build, allocated-SHA checkout, canonical packaging, safe archive contents/checksum/release assets, RN workflow separation, and skill's default-trigger/monitor/no-deploy boundaries.

## Implementation calls

- Use the repository's `.nvmrc` Node version and pinned npm engine policy rather than copying App Web's Node 24 assumption; workflow setup must satisfy both `package.json` engines and the actual supported lockfile behavior.
- Use `npm install`, matching the repository's existing frontend CI job; `.npmrc` enables legacy peer dependencies and the current CI does not use `npm ci`. Run the same canonical Web build/deploy steps used by `make source-package` (build, Make deploy targets excluding `deploy-local`, and source asset assembly) while writing the package root as `cloudmeet-web/`. Do not change the upstream Makefile's existing `jitsi-meet` source-package contract solely for this Release.
- Do not archive `node_modules`, `.env`, build caches, source-control metadata, or unrelated artifacts. The versioned tarball is a direct deployable archive rooted at `cloudmeet-web/`, assembled from the same Web runtime assets and documented license/language/configuration files as the existing Makefile source package. It is not a nested source package and does not alter `make source-package` output.
- Default ledger baseline is `0.0.0`, so the first new CloudMeet Web Release is `0.0.1`; existing project/package version remains unchanged.

## Acceptance criteria

- The same Actions run ID cannot consume a second version on rerun; malformed/unsupported ledger data fails without destructive writes.
- Workflow cannot run allocation from a non-main ref and concurrent release runs cannot race.
- Release packaging uses the repository's canonical Web build/deploy asset steps, creates a top-level `cloudmeet-web/` package, validates the expected archive and excludes environment files, dependency trees, and VCS metadata, then publishes archive plus checksum.
- `cloudmeet-web-help` starts a release by default when invoked generally, monitors to terminal completion, handles explicit status-only requests without dispatch, asks about deployment only after success, and never performs remote deployment.
- Existing `release-rnsdk.yml` remains untouched.
