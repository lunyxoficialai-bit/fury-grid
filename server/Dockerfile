# Build the persistent Colyseus multiplayer server separately from the Vite frontend.
FROM node:22-alpine AS build

WORKDIR /app/server
COPY server/package.json ./package.json
COPY server/tsconfig.json ./tsconfig.json
RUN npm install

# The server imports the shared race protocol and the authoritative vehicle catalog.
WORKDIR /app
COPY src/shared ./src/shared
COPY src/core/vehicleCatalog.ts ./src/core/vehicleCatalog.ts
COPY server/src ./server/src

WORKDIR /app/server
RUN npm run build

FROM node:22-alpine AS runner
ENV NODE_ENV=production
WORKDIR /app/server

COPY server/package.json ./package.json
RUN npm install --omit=dev && npm cache clean --force
COPY --from=build /app/server/dist ./dist

EXPOSE 2567
CMD ["node", "dist/server/src/MultiplayerServer.js"]
