# CloudMeet Web release and image packaging

This directory holds the CloudMeet Web release tooling: version ledger, package
assembler, image Dockerfile, and contract tests. The release workflow is
`.github/workflows/release-cloudmeet-web.yml` (manual dispatch on `main` only).

## Release outputs

Each workflow run allocates the next version from `deploy/version-ledger.json`,
commits/pushes the ledger, builds from that exact commit, and publishes:

- `cloudmeet-web-<version>.tar.bz2` — deployable Web archive, top-level directory
  `cloudmeet-web/`, assembled by `deploy/package-web.cjs`.
- `cloudmeet-web-<version>.tar.bz2.sha256` — SHA-256 sidecar for the archive.
- `ghcr.io/stevenzxs/cloudmeet-web:<version>` and `:v<version>` — multi-platform
  container image (`linux/amd64`, `linux/arm64`). The immutable digest
  (`ghcr.io/stevenzxs/cloudmeet-web@sha256:<digest>`) is recorded in the Release
  notes and the Actions step summary.

The workflow does not deploy to servers.

## Image contract (IMAGE_WEB)

The image matches the central cloudmeet-deploy web image implementation and is
consumed by the `cloudmeet-web` Compose service as `${IMAGE_WEB}`. Pin it by
digest in the deployment environment, e.g.
`IMAGE_WEB=ghcr.io/stevenzxs/cloudmeet-web@sha256:<digest>`.

Layout/runtime behavior (same as the central implementation, not a generic
tarball server):

- Runtime base: `ghcr.io/jitsi/base@sha256:03a73ca2e924e5770b9a0aa3f120c0907eb120142a48ef7f37be9764c6f94575`
  (multi-arch; pinned as the `RUNTIME_BASE` default in `deploy/Dockerfile`).
- Lifecycle rootfs: `web/rootfs` from `jitsi/docker-jitsi-meet` at pinned commit
  `276801c7fd4233f7288ba95bd132c219852c7ac7`, copied to `/` (s6-overlay services,
  nginx defaults, cont-init scripts).
- Payload: the exact released `cloudmeet-web/` package content copied to
  `/usr/share/jitsi-meet/` (the workflow extracts the verified Release tarball, so
  image and archive can never drift). `interface_config.js` is moved to
  `/defaults/`; `.well-known` is symlinked into `/run/web`.
- nginx is the distribution package; `/defaults/nginx.conf` gets the gzip tuning
  from the central recipe. Listens on `8000` (HTTP) and `8443` (HTTPS) inside the
  `meet` network; the gateway proxies to it.
- `VOLUME ["/config", "/usr/share/jitsi-meet/transcripts"]`; the Compose service
  also bind-mounts `./data/jitsi/storage/web:/storage`.
- Runtime configuration comes from container environment (`PUBLIC_URL`,
  `XMPP_BOSH_URL_BASE`, `XMPP_SERVER`, `ENABLE_AUTH`, `AUTH_TYPE`, `JWT_APP_ID`,
  `JWT_APP_SECRET`, ...), never from build args. Defaults: `DISABLE_HTTPS=1`,
  `ENABLE_LETSENCRYPT=0`. Runs as user `s6`.

## Local image build (optional)

CI builds the image from the Release artifact. To reproduce locally from a
checkout with built bundles (`npm install && make compile && make deploy-init
deploy-appbundle deploy-rnnoise-binary deploy-excalidraw deploy-tflite
deploy-meet-models deploy-mediapipe-segmentation deploy-lib-jitsi-meet deploy-olm
deploy-tf-wasm deploy-css deploy-face-landmarks`):

```sh
node deploy/package-web.cjs --source="$PWD" --output="$PWD/.image-stage"
git clone https://github.com/jitsi/docker-jitsi-meet.git .image-stage/lifecycle
git -C .image-stage/lifecycle checkout 276801c7fd4233f7288ba95bd132c219852c7ac7
mkdir .image-stage/context
mv .image-stage/cloudmeet-web .image-stage/context/payload
cp -a .image-stage/lifecycle/web/rootfs .image-stage/context/rootfs
cp deploy/Dockerfile .image-stage/context/Dockerfile
docker buildx build --platform linux/amd64,linux/arm64 \
  --build-arg SOURCE_COMMIT="$(git rev-parse HEAD)" \
  -t ghcr.io/stevenzxs/cloudmeet-web:dev .image-stage/context
```

Add `--push` only with explicit publication approval; never push `dev` tags over
release tags.

## Tests

`node --test deploy/*.test.cjs` covers the version ledger, package contract,
workflow contract, and the image/Dockerfile contract. The release workflow runs
the same suite before packaging.

## Deployment boundary

Deployment is governed by the separate cloudmeet-deploy workflow/skill. This
repository defines no server update procedure; do not SSH or mutate servers from
here. After a release, deploy by pinning `IMAGE_WEB` to the published digest in
the cloudmeet-deploy environment and following that project's procedure.
