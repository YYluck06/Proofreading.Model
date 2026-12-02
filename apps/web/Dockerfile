# syntax=docker/dockerfile:1
# Next.js front-end for the screening engine.
#
# The build first compiles the Worker's TypeScript engine into apps/web/engine
# (prebuild), then Next bundles the app against that compiled engine, so the
# browser and the API run exactly the code the parity tests cover.

FROM node:22-alpine AS build
WORKDIR /src

COPY apps/web/package.json apps/web/package.json
COPY apps/web/tsconfig.json apps/web/tsconfig.json
COPY apps/web/tsconfig.engine.json apps/web/tsconfig.engine.json
COPY apps/web/next.config.mjs apps/web/next.config.mjs
COPY apps/web/app apps/web/app
COPY apps/web/components apps/web/components
COPY apps/web/lib apps/web/lib
COPY apps/worker/src apps/worker/src

RUN cd apps/web \
 && npm install --no-audit --no-fund \
 && npm run build

FROM node:22-alpine AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app

COPY --from=build /src/apps/web/.next/standalone ./
COPY --from=build /src/apps/web/.next/static ./.next/static

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/questionnaire').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
