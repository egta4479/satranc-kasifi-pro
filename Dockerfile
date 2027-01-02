FROM node:24-bookworm-slim AS build
WORKDIR /srv/kasif
COPY package*.json .npmrc ./
RUN npm ci --ignore-scripts
COPY app app
COPY lib lib
COPY platform platform
COPY content content
COPY academy-v19 academy-v19
COPY assets-v19 assets-v19
COPY scripts scripts
COPY public public
COPY vendor vendor
RUN npm run okul:build && npm prune --omit=dev --ignore-scripts
FROM node:24-bookworm-slim
WORKDIR /srv/kasif
# Deployment Manager deliberately uses umask 077 for backups and credentials.
# Git updates can therefore leave root-owned source files at mode 0600.
# Normalize only the application image, not host secrets or database volumes.
COPY --from=build --chown=root:node /srv/kasif ./
RUN chgrp node /srv/kasif && chmod -R g+rX,go-w /srv/kasif \
    && mkdir -p school-data && chown node:node school-data && chmod 700 school-data
USER node
# Fail the image build (not the running service) if the runtime cannot read its entrypoint.
RUN test -r platform/server.mjs && node --check platform/server.mjs
ENV HOST=0.0.0.0 PORT=8787
EXPOSE 8787
CMD ["node","platform/server.mjs"]
