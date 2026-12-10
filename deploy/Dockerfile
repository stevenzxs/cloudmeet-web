# CloudMeet Web image: pinned Jitsi lifecycle rootfs plus CloudMeet Web payload.
# Same deployed layout/runtime contract as the central cloudmeet-deploy web image
# (skills/server-build-deploy/docker/web.Dockerfile), consumed by the
# cloudmeet-web Compose service as IMAGE_WEB.
#
# Build context contract (assembled by .github/workflows/release-cloudmeet-web.yml):
#   rootfs/   lifecycle rootfs from jitsi/docker-jitsi-meet (pinned commit)
#   payload/  CloudMeet Web package produced by deploy/package-web.cjs
ARG RUNTIME_BASE=ghcr.io/jitsi/base@sha256:03a73ca2e924e5770b9a0aa3f120c0907eb120142a48ef7f37be9764c6f94575
FROM ${RUNTIME_BASE}
ARG SOURCE_COMMIT
LABEL org.opencontainers.image.revision=${SOURCE_COMMIT}
USER root
# Distribution nginx, not a published Jitsi application image. Record exact packages.
RUN apt-dpkg-wrap apt-get update && apt-dpkg-wrap apt-get install -y --no-install-recommends nginx curl dnsutils jq socat \
    && mkdir -p /etc/nginx/modules-enabled /storage /usr/share/jitsi-meet \
    && chown s6:s6 /storage && rm -f /etc/nginx/conf.d/default.conf \
    && rm -rf /var/lib/nginx && ln -s /run/web/tmp /var/lib/nginx && apt-cleanup
COPY rootfs/ /
# Re-resolve the prosody upstream per request: static proxy_pass hostnames are
# resolved once at nginx startup and turn into 502s after the prosody container
# is recreated. Rewrite the XMPP BOSH/WebSocket proxy lines to variable form;
# requires NGINX_RESOLVER (Docker DNS) in the runtime environment.
RUN sed -i 's|proxy_pass {{ \$XMPP_BOSH_URL_BASE }}/|set $xmpp_bosh_upstream {{ $XMPP_BOSH_URL_BASE }}; proxy_pass $xmpp_bosh_upstream/|' /defaults/meet.conf \
    && test "$(grep -c 'proxy_pass \$xmpp_bosh_upstream/' /defaults/meet.conf)" -ge 3
COPY payload/ /usr/share/jitsi-meet/
# Static bundles (app.bundle.min.js ~3.6MB) dominate join time on slow links.
# The runtime nginx config is rendered from this template; conf.d is not included.
RUN grep -q '^[[:space:]]*gzip on;$' /defaults/nginx.conf \
    && grep -q '^[[:space:]]*gzip_types ' /defaults/nginx.conf \
    && awk '/^[[:space:]]*gzip on;$/ { print; print "\tgzip_proxied any;"; print "\tgzip_comp_level 5;"; next } \
        /^[[:space:]]*gzip_types / { print "\tgzip_types text/plain text/css application/javascript text/javascript application/json image/svg+xml application/wasm;"; next } \
        /^[[:space:]]*gzip_min_length / { print "\tgzip_min_length 1024;"; next } \
        { print }' /defaults/nginx.conf > /tmp/nginx.conf \
    && mv /tmp/nginx.conf /defaults/nginx.conf
RUN mv /usr/share/jitsi-meet/interface_config.js /defaults/interface_config.js \
    && ln -s /run/web/.well-known /usr/share/jitsi-meet/.well-known \
    && chmod 0755 /etc/s6-overlay/scripts/* && test -s /usr/share/jitsi-meet/libs/app.bundle.min.js
ENV DISABLE_HTTPS=1 ENABLE_LETSENCRYPT=0
EXPOSE 8000 8443
VOLUME ["/config", "/usr/share/jitsi-meet/transcripts"]
USER s6
