# CloudMeet Web Image Publishing Plan

## Goal

Add Compose-compatible GHCR image publishing to the existing CloudMeet Web release
workflow while preserving the `cloudmeet-web-<version>.tar.bz2` + `.sha256` Release
assets and the version-ledger allocation flow.

## Contract (from cloudmeet-deploy)

- `deploy/compose.yaml` service `cloudmeet-web` consumes `${IMAGE_WEB}`; central
  `config/.env.example` pins `IMAGE_WEB=ghcr.io/stevenzxs/cloudmeet-web@sha256:...`.
- Central image implementation (`skills/server-build-deploy/docker/web.Dockerfile`
  + `tools/build-service.sh`): runtime base
  `ghcr.io/jitsi/base@sha256:03a73ca2e924e5770b9a0aa3f120c0907eb120142a48ef7f37be9764c6f94575`
  (multi-arch index, verified amd64+arm64), lifecycle rootfs from
  `jitsi/docker-jitsi-meet@276801c7fd4233f7288ba95bd132c219852c7ac7` (`web/rootfs`),
  CloudMeet payload at `/usr/share/jitsi-meet/`, nginx from apt, s6 runtime,
  `EXPOSE 8000 8443`, `USER s6`, `VOLUME ["/config", "/usr/share/jitsi-meet/transcripts"]`.

## Steps

1. `deploy/package-web.cjs`: also stage `css/custom.css` (linked from `head.html`)
   and root `robots.txt` (from `resources/robots.txt`, matching the Makefile
   source-package flattening and the central image layout).
2. `deploy/package-contract.test.cjs`: cover the two new payload entries.
3. `deploy/Dockerfile` (new): central web image recipe; build context = `rootfs/`
   (pinned lifecycle) + `payload/` (assembled package); `ARG RUNTIME_BASE` defaults
   to the pinned base digest.
4. `.github/workflows/release-cloudmeet-web.yml`: new `publish-image` job
   (needs allocate + build-archive): download the release tarball artifact, verify
   sha256, extract payload, checkout pinned lifecycle, assemble context, QEMU +
   buildx, push `ghcr.io/stevenzxs/cloudmeet-web:<version>` + `:v<version>` for
   linux/amd64+linux/arm64, record digest, write step summary. `publish-release`
   needs `publish-image` and adds exact image ref + immutable digest to notes.
5. `deploy/workflow.test.cjs`: assert the publish-image contract.
6. `deploy/image-contract.test.cjs` (new): Dockerfile + pin contract tests.
7. `deploy/README.md` (new): deployment doc (assets, image layout/runtime, local
   build, IMAGE_WEB digest pinning, deployment boundary).
8. `skills/cloudmeet-web-help/SKILL.md`: document image outputs; keep no-deploy
   boundary; sync installed copy at `~/.config/opencode/skills/cloudmeet-web-help/`.
9. Run `node --test deploy/*.test.cjs`; validate workflow YAML.
10. Commit + push only if `origin/main` is unchanged (fast-forward safe).

## Boundaries

- No Actions dispatch, no publish, no deploy, no PR.
- Never reset/discard/force-push; push only on clean fast-forward.
