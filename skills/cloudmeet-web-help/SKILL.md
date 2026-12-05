---
name: cloudmeet-web-help
description: Use whenever the user invokes this skill or asks to build, release, publish, check, or deploy CloudMeet Web. Unless the user explicitly limits the request to checking status or deploying an already released version, default to starting the release workflow: version allocation → Web package build → GitHub Release + multi-platform GHCR image, monitored to completion before asking whether deployment is needed.
---

# CloudMeet Web Release

## Scope

- Repository: `stevenzxs/cloudmeet-web`.
- Workflow: `.github/workflows/release-cloudmeet-web.yml`.
- Release archive: `cloudmeet-web-<version>.tar.bz2`, with top-level directory `cloudmeet-web/`.
- Checksum asset: `cloudmeet-web-<version>.tar.bz2.sha256`.
- Container image: `ghcr.io/stevenzxs/cloudmeet-web:<version>` and `:v<version>`, built for `linux/amd64` and `linux/arm64` from the pinned Jitsi lifecycle rootfs (`jitsi/docker-jitsi-meet@276801c7fd4233f7288ba95bd132c219852c7ac7`) plus the released Web payload, matching the central cloudmeet-deploy web image layout. The immutable digest (`ghcr.io/stevenzxs/cloudmeet-web@sha256:<digest>`) is published in the Release notes and the Actions step summary; pin `IMAGE_WEB` to that digest at deployment time.
- The workflow allocates a numeric version from `deploy/version-ledger.json`, commits/pushes the ledger, builds from that exact commit, and publishes the versioned deployment archive plus the multi-platform image. It does not deploy to a server.
- The React Native SDK npm workflow (`release-rnsdk.yml`) is a separate product and must not be triggered for a CloudMeet Web release.

## Default release behavior

When invoked by skill name or given a general request to build/release/publish CloudMeet Web, treat that as authorization to run the release workflow. Do not ask whether the user wants you to start a release. The expected sequence is version allocation → Web build/package → Release and image publication → monitor exact run to completion → report successful release → ask whether deployment is needed.

This authorization includes the workflow's documented version-ledger commit/push, GitHub Release creation, and GHCR image publication. It does not include server mutation or deployment.

1. If workflow availability is unknown, call `tools["github-actions"].list_workflows({ owner: "stevenzxs", repo: "cloudmeet-web" })` and confirm `release-cloudmeet-web.yml` is active.
2. Trigger exactly once: `tools["github-actions"].trigger_workflow({ owner: "stevenzxs", repo: "cloudmeet-web", workflow_id: "release-cloudmeet-web.yml", ref: "main" })`.
3. Record the run ID and URL. Monitor that exact run using `tools["github-actions"].get_run({ owner: "stevenzxs", repo: "cloudmeet-web", run_id })` until it reaches a terminal state. A queued/accepted dispatch or successful build job is not release success; the publish-image and publish-release jobs must also succeed.
4. On success, report the version, exact archive and checksum names, image tags (`<version>` and `v<version>`), the immutable image digest, Release URL, and Actions run URL. Only after reporting verified success ask whether the user needs deployment.
5. On failure, report the failed run/job and available error detail. Version allocation may already have committed, so do not claim the version was not consumed and do not automatically dispatch a retry.

## Explicit status-only requests

If the user explicitly asks to inspect a particular run or check status only, do not start a new workflow. Find/list the requested run, inspect that run ID, and report its actual state. If the user says “check latest” and there are multiple plausible repositories or workflows, confirm the target rather than dispatching anything.

## Deployment boundary

This skill does not perform deployment and must not use SSH, SCP, `ssh-mcp-server`, shell remote clients, or deployment scripts. No authoritative Web server update procedure is defined in this repository. After a successful Release, ask whether the user needs deployment and direct any deployment request to the separately governed CloudMeet deployment workflow/skill, which consumes the image by pinning `IMAGE_WEB` to the published digest. Do not infer the Compose project or remote host from the `cloudmeet-web` service name alone.

## Safety

- A general release invocation triggers one release; do not duplicate dispatches while waiting.
- Never deploy automatically after publishing. The question about deployment comes after the Release is confirmed successful.
- Do not substitute the RN SDK npm workflow.
- Never report a version, Release URL, image digest, or deployment readiness unless the workflow/Release evidence confirms it.
