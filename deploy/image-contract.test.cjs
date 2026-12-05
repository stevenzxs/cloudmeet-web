const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')

// The image contract mirrors the central cloudmeet-deploy web image
// (skills/server-build-deploy/docker/web.Dockerfile + build-service.sh):
// pinned Jitsi lifecycle rootfs plus the CloudMeet Web payload.
test('deploy/Dockerfile keeps the central lifecycle image contract', () => {
  const dockerfile = fs.readFileSync('deploy/Dockerfile', 'utf8')
  assert.match(dockerfile, /ARG RUNTIME_BASE=ghcr\.io\/jitsi\/base@sha256:03a73ca2e924e5770b9a0aa3f120c0907eb120142a48ef7f37be9764c6f94575/)
  assert.match(dockerfile, /FROM \$\{RUNTIME_BASE\}/)
  assert.match(dockerfile, /ARG SOURCE_COMMIT/)
  assert.match(dockerfile, /apt-dpkg-wrap apt-get install -y --no-install-recommends nginx curl dnsutils jq socat/)
  assert.match(dockerfile, /COPY rootfs\/ \//)
  assert.match(dockerfile, /COPY payload\/ \/usr\/share\/jitsi-meet\//)
  assert.match(dockerfile, /mv \/usr\/share\/jitsi-meet\/interface_config\.js \/defaults\/interface_config\.js/)
  assert.match(dockerfile, /test -s \/usr\/share\/jitsi-meet\/libs\/app\.bundle\.min\.js/)
  assert.match(dockerfile, /ENV DISABLE_HTTPS=1 ENABLE_LETSENCRYPT=0/)
  assert.match(dockerfile, /EXPOSE 8000 8443/)
  assert.match(dockerfile, /VOLUME \["\/config", "\/usr\/share\/jitsi-meet\/transcripts"\]/)
  assert.match(dockerfile, /USER s6/)
})

test('workflow pins the same lifecycle commit and base image as the central implementation', () => {
  const workflow = fs.readFileSync('.github/workflows/release-cloudmeet-web.yml', 'utf8')
  const dockerfile = fs.readFileSync('deploy/Dockerfile', 'utf8')
  assert.match(workflow, /jitsi\/docker-jitsi-meet[\s\S]*?276801c7fd4233f7288ba95bd132c219852c7ac7/)
  assert.match(dockerfile, /ghcr\.io\/jitsi\/base@sha256:03a73ca2e924e5770b9a0aa3f120c0907eb120142a48ef7f37be9764c6f94575/)
  assert.doesNotMatch(workflow, /docker compose/i)
  assert.doesNotMatch(dockerfile, /docker compose/i)
})
