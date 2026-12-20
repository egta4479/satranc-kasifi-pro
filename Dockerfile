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
COPY --from=build /srv/kasif ./
RUN mkdir -p school-data && chown node:node school-data
USER node
ENV HOST=0.0.0.0 PORT=8787
EXPOSE 8787
CMD ["node","platform/server.mjs"]
