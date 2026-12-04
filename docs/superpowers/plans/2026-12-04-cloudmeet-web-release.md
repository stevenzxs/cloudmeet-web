# CloudMeet Web Versioned Release Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an idempotent version allocation workflow that builds and publishes a checksummed `cloudmeet-web-<version>.tar.bz2` containing a top-level `cloudmeet-web/` deployment directory, plus a skill to trigger and monitor releases.

**Architecture:** Reuse the existing CloudMeet numeric version-ledger pattern in this repository. A serialized main-only GitHub Actions workflow commits the allocation first, builds the exact allocated commit using the existing Web build/deploy steps, assembles a renamed-root deployment archive, and publishes the archive and SHA-256 sidecar. A focused repository skill dispatches and monitors the workflow but does not deploy remotely.

**Tech Stack:** Node.js CommonJS and `node:test`; GitHub Actions; Node/npm per `.nvmrc` and `package.json`; Make; tar/bzip2; Markdown skill.

**Spec:** `docs/superpowers/specs/2026-12-04-cloudmeet-web-release-design.md`

## Global Constraints

- Version ledger starts at `0.0.0`; first release is `0.0.1`.
- Allocation is once per `github.run_id`, with replay idempotency and serialized release runs.
- Commit and push the ledger on `main` before building; build the exact resulting commit SHA.
- Release asset is `cloudmeet-web-<version>.tar.bz2`; its top-level directory is `cloudmeet-web/`; sidecar is `cloudmeet-web-<version>.tar.bz2.sha256`.
- Use canonical Web build/deploy assets; do not alter the existing `make source-package` `jitsi-meet` contract.
- Leave `release-rnsdk.yml`, `package.json` version, Web source behavior, and remote deployment untouched.
- No automatic deployment; the skill asks about deployment only after verified release success.

## Review Focus

- Replayed run ID after a later allocation must return its original version without changing ledger state — cover in allocator idempotency test.
- Unsupported schema, malformed JSON, unsafe versions, and overflow must fail without replacing ledger bytes — cover in allocator tests.
- npm/Node versions and `make` packaging command must work for the repository's git/tarball dependencies — verify in Actions workflow contract and package build job.
- Archive root must be `cloudmeet-web/` (not `jitsi-meet/` and not a nested tarball), and must exclude `.env`, `node_modules`, and `.git` — cover with archive contract tests and workflow validation.
- Skill's general invocation must dispatch once and monitor; explicit status-only must not dispatch; no path may deploy remotely — cover in skill contract test.

---

### Task 1: Version ledger allocator

**Files:**
- Create: `deploy/version-ledger.cjs`
- Create: `deploy/version-ledger.json`
- Create: `deploy/version-ledger.test.cjs`

**Interfaces:**
- Produces: `parseVersion(version: string) -> [major, minor, patch]`, `nextVersion(version: string) -> string`, and `allocate({ ledgerPath, runId, now }) -> { version, ledger }`.
- CLI: `node deploy/version-ledger.cjs --ledger=PATH --run-id=ID --output=PATH`.

- [ ] **Step 1: Write allocator tests** for patch increment/carry, malformed and unsafe versions, overflow, successful allocation metadata, replay idempotency after a later allocation, unsupported schema, and malformed JSON preserving original bytes.
- [ ] **Step 2: Run `node --test deploy/version-ledger.test.cjs`** and confirm the tests fail because the allocator is absent.
- [ ] **Step 3: Implement the allocator** with schema version `1`, `lastVersion`, `lastAllocation`, allocation history entries `{ runId, allocatedAt, version }`, atomic temporary-file rename, safe integer validation, and a `0.0.0` initial ledger.
- [ ] **Step 4: Run `node --test deploy/version-ledger.test.cjs`** and confirm all allocator tests pass.

### Task 2: Serialized Web release workflow and packaging contract

**Files:**
- Create: `.github/workflows/release-cloudmeet-web.yml`
- Create: `deploy/workflow.test.cjs`
- Create: `deploy/package-contract.test.cjs`

**Interfaces:**
- Consumes: Task 1 CLI and result JSON (`version`, `ledger`).
- Produces: `cloudmeet-web-<version>.tar.bz2` and `cloudmeet-web-<version>.tar.bz2.sha256` as Actions artifact and GitHub Release assets.

- [ ] **Step 1: Write workflow contract tests** asserting manual dispatch, main-only allocation, non-cancelling concurrency group, ledger allocation/commit/push before build, exact allocated-SHA checkout, repository-compatible Node/npm setup, canonical Make build/deploy, versioned release creation, and no SSH/deploy commands.
- [ ] **Step 2: Write archive contract tests** using a temporary fixture to assert the package's root and prohibited entries (`.env`, `node_modules`, `.git`) and checksum formatting.
- [ ] **Step 3: Run `node --test deploy/workflow.test.cjs deploy/package-contract.test.cjs`** and confirm tests fail before workflow/package-contract implementation.
- [ ] **Step 4: Implement workflow**: `workflow_dispatch` on `main`; concurrency group with `cancel-in-progress: false`; allocate and commit/push ledger; expose allocated version and commit SHA; checkout that SHA; install using `npm install` as the existing frontend CI job does and `.nvmrc` Node version; run the production Web build and explicit Make deploy targets excluding `deploy-local`; run Node contract tests; assemble the source-package payload files into a `cloudmeet-web/` top-level directory without wrapping the legacy `jitsi-meet.tar.bz2`; create `cloudmeet-web-<version>.tar.bz2`; validate required files and forbidden paths; create SHA-256 sidecar; upload and publish both Release assets.
- [ ] **Step 5: Run `node --test deploy/workflow.test.cjs deploy/package-contract.test.cjs`** and confirm all release contract tests pass.

### Task 3: `cloudmeet-web-help` skill

**Files:**
- Create: `skills/cloudmeet-web-help/SKILL.md`
- Create: `deploy/cloudmeet-web-release.test.cjs`

**Interfaces:**
- Skill targets repository `stevenzxs/cloudmeet-web`, workflow `.github/workflows/release-cloudmeet-web.yml`, archive `cloudmeet-web-<version>.tar.bz2` and sidecar `.sha256`.

- [ ] **Step 1: Write skill contract tests** for default release dispatch, exact-run monitoring through terminal result, explicit status-only behavior without dispatch, success report followed by deployment offer, no remote deployment, and correct archive naming/root.
- [ ] **Step 2: Run `node --test deploy/cloudmeet-web-release.test.cjs`** and confirm it fails because the skill is absent.
- [ ] **Step 3: Write `SKILL.md`** with release default behavior, workflow MCP calls, failure/retry safety, exact assets, and a hard boundary that it never SSHes or deploys; after success ask whether the user needs deployment through the separately governed deployment workflow.
- [ ] **Step 4: Run `node --test deploy/cloudmeet-web-release.test.cjs`** and confirm the skill contract passes.

### Task 4: Integrate regression discovery and verify

**Files:**
- Modify: the repository's test discovery/CI entrypoint if needed after inspecting current CI test conventions.
- Modify: `docs/superpowers/specs/2026-12-04-cloudmeet-web-release-design.md` only if implementation evidence requires a documented contract correction.

- [ ] **Step 1: Inspect existing CI/test conventions** and add deploy contract tests to an appropriate existing check without changing unrelated test workflows.
- [ ] **Step 2: Run focused tests** with `node --test deploy/*.test.cjs` and confirm all pass.
- [ ] **Step 3: Run the repository-supported validation applicable to Web packaging** (`npm ci` with required npm flags if required, `npm run tsc:web`, and the workflow-equivalent Make build/package steps where feasible); record environmental blockers distinctly from failures.
- [ ] **Step 4: Run `git diff --check` and inspect the complete diff**, confirming `release-rnsdk.yml`, `package.json`, and remote deployment files are untouched.
