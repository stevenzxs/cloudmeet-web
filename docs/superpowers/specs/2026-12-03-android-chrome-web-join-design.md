# Android Chrome Web Join Design

## Intent

Allow Android Chrome invite-link users to join a CloudMeet meeting in the browser. The deployed Jitsi web UI currently displays “Video chat isn't available on mobile” because its effective `interfaceConfig.MOBILE_APP_PROMO` value is `false`.

## Goal and scope

- Enable Jitsi's supported mobile-browser page, including its “join in browser” action.
- Verify the complete flow on the connected Android Chrome device and meeting `207734023` (subject `12`).
- Update only the Jitsi `web` service; preserve the configured public origin, JVB address and all other services.

## Non-goals

- No changes to `app-web`, Android client, API, gateway, Prosody, Jicofo, or JVB.
- No change to `VITE_JITSI_SERVER`, host/port routing, or media/network settings unless testing disproves the identified config cause and a separately approved design is made.
- No full-stack deployment.

## Approaches considered

1. **Set the effective Jitsi web interface configuration to `MOBILE_APP_PROMO = true` (recommended).** This removes the observed mobile rejection and exposes Jitsi's browser-join action while retaining Jitsi's existing browser support checks.
2. **Change Jitsi's mobile deep-linking application code.** This is broader than necessary because the observed branch already supports browser joining when the interface setting is enabled.
3. **Change CloudMeet `app-web` iframe options again.** Rejected: production evidence shows the Jitsi server configuration is authoritative and currently false; the External API override did not override it.

## Design and verification

Use the existing supported Jitsi configuration mechanism, confirmed against the actual deployment inputs, to make the effective `MOBILE_APP_PROMO` value true. Build/publish the `web` service using the repository's single-service workflow, verify source/config/release evidence, and deploy only `web`. Then use Android Chrome to confirm the mobile rejection page is gone, choose “join in browser,” and verify Jitsi reaches `video-conference-joined` and a connected JVB ICE state. If it still fails, stop and report the new evidence rather than changing unrelated services.

## Constraints

- Keep the Jitsi iframe on `https://cloudmeet.stevenzxs.cn`; do not substitute the FRP URL or port for Android browser traffic.
- Preserve existing JVB advertisement (`118.193.36.35`) and UDP media configuration.
- Keep the change limited to the Jitsi `web` configuration/image and its verification evidence.
