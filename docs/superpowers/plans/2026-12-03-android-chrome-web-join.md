# Android Chrome Web Join Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow Android Chrome users to join CloudMeet meetings in the browser instead of seeing Jitsi's mobile-app-only rejection page.

**Architecture:** Set Jitsi's `interfaceConfig.MOBILE_APP_PROMO` default to true in the pinned Jitsi web source. Build and publish only the `web` target with the existing single-target workflow, then update only the `web` Compose service and verify the mobile browser-join flow on Android.

**Tech Stack:** Jitsi Meet JavaScript, GitHub Actions single-target patch workflow, Docker image archive, Docker Compose, Android Chrome remote debugging/ADB.

**Spec:** `docs/superpowers/specs/2026-12-03-android-chrome-web-join-design.md`

## Global Constraints

- Only update Jitsi `web`; do not update `app-web`, API, gateway, Prosody, Jicofo, JVB, or clients.
- Keep public browser origin `https://cloudmeet.stevenzxs.cn` and JVB advertisement `118.193.36.35` unchanged.
- Keep `VITE_JITSI_SERVER` and media/network configuration unchanged.
- Confirm actual Android Chrome reaches the Jitsi browser-join flow and joins meeting `207734023` (subject `12`).
- Never claim mobile acceptance based only on a desktop browser or HTTP status.

## Review Focus

- Mobile gate remains false due to the server's effective interface config — test the served `/interface_config.js` value.
- Existing mobile deep-link/browser choice could be lost — test that Android Chrome displays a browser-join action.
- Mobile joins signaling but not media — verify XMPP joined and JVB ICE connected on Android, not just desktop.
- Accidental full-stack redeployment — verify Compose recreates only `web` and other service container IDs remain unchanged.
- Stale browser cache masks the new config — fetch the served interface config without cache after deployment and reload the Android tab.

---

### Task 1: Enable Jitsi browser joining on mobile

**Files:**
- Modify: `interface_config.js` (`MOBILE_APP_PROMO` default)
- Test: add a focused Node test under `tests/` if the repository's existing test harness supports a fast source-configuration assertion; otherwise use the exact built/served config check below as the acceptance test.

**Interfaces:**
- Consumes: Jitsi `interfaceConfig.MOBILE_APP_PROMO` read by `react/features/deep-linking/functions.web.ts`.
- Produces: mobile browsers enter `DeepLinkingMobilePage` and can select “join in browser”; unsupported browser messaging remains controlled by Jitsi's existing support check.

- [ ] **Step 1: Add/run the focused failing config test** asserting the source default is true.
- [ ] **Step 2: Confirm it fails** against the current `false` value.
- [ ] **Step 3: Change only `MOBILE_APP_PROMO` in `interface_config.js` to `true`.**
- [ ] **Step 4: Run the focused test and relevant repository lint/check.**
- [ ] **Step 5: Inspect the diff** to ensure no unrelated Jitsi configuration changed.

### Task 2: Build and publish only `web`

**Files:**
- Workflow: `.github/workflows/build-single.yml` in `stevenzxs/cloudemeet-deploy`.
- Target source: `stevenzxs/jitsi-meet` `main`, whose current SHA must include Task 1.

**Interfaces:**
- Consumes: the approved base revision `82`, TLS mode `caddy-public-acme`, origin `https://cloudmeet.stevenzxs.cn`, architecture `amd64`.
- Produces: a successful `web` patch release, source commit evidence, archive SHA-256 and image ID.

- [ ] **Step 1: Commit and push the focused Jitsi config change** to the source `main` required by the workflow, without staging design/plan docs unless separately appropriate.
- [ ] **Step 2: Trigger `build-single.yml`** with target `web`, base revision `82`, TLS/origin above, `amd64`, and image publication enabled.
- [ ] **Step 3: Verify workflow success, source SHA, release manifest, archive checksum, and `linux/amd64` image metadata.** Do not deploy if any evidence disagrees.

### Task 3: Deploy only Jitsi `web`

**Files:**
- Remote: `/home/cloudmeet/.env` (`IMAGE_WEB` only).
- Remote backup: timestamped `.env` copy before modification.

**Interfaces:**
- Consumes: verified `web` release image and checksum from Task 2.
- Produces: running `web` container using the exact verified image; other service identities unchanged.

- [ ] **Step 1: Verify target host identity, Compose project and service** using read-only server inspection.
- [ ] **Step 2: Back up `.env`, update only `IMAGE_WEB`, and load the verified image archive** if the private registry cannot be pulled by the host.
- [ ] **Step 3: Run `docker compose up -d --no-deps web`** and confirm only the `web` container was recreated.
- [ ] **Step 4: Fetch served `/interface_config.js` and assert `MOBILE_APP_PROMO: true`.**

### Task 4: Android Chrome end-to-end acceptance

**Files:**
- No product code changes unless a new root cause is evidenced and separately designed.

**Interfaces:**
- Consumes: deployed web configuration from Task 3 and the connected Android device.
- Produces: verified mobile browser join, or a precise failing phase with evidence.

- [ ] **Step 1: Open the invite in Android Chrome with remote debugging attached** and bypass stale cache/reload.
- [ ] **Step 2: Confirm Jitsi shows the mobile page's “join in browser” action**, select it, and verify the rejection screen no longer appears.
- [ ] **Step 3: Verify Android Jitsi logs include XMPP connection, MUC entry, `video-conference-joined`, and `ICE connected JVB`.**
- [ ] **Step 4: Report any remaining failure by the last successful stage; do not change signaling/media configuration speculatively.**
