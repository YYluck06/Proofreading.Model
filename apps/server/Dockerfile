# syntax=docker/dockerfile:1
# Node/Hono server for the screening engine.
#
# The build compiles apps/server together with the Worker's TypeScript engine,
# so the API runs exactly the engine the parity tests cover. The runtime image
# carries only the compiled output, production dependencies and the static UI.

FROM node:22-alpine AS build
WORKDIR /src

COPY apps/server/package.json apps/server/package.json
COPY apps/server/tsconfig.json apps/server/tsconfig.json
COPY apps/server/src apps/server/src
COPY apps/worker/src apps/worker/src

RUN cd apps/server \
 && npm install --no-audit --no-fund \
 && npm run build

FROM node:22-alpine AS runtime
ENV NODE_ENV=production \
    PORT=8787
WORKDIR /app

COPY --from=build /src/apps/server/dist ./dist
COPY --from=build /src/apps/server/node_modules ./node_modules
COPY apps/worker/public ./public

USER node
EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/server/src/index.js"]
