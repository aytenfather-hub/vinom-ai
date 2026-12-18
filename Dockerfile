# VINOM AI — Phase 1 demo image (single Node process: the demo store lives in memory).
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ENV NEXT_PUBLIC_DEMO_MODE=true NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_PUBLIC_DEMO_MODE=true NEXT_TELEMETRY_DISABLED=1 PORT=3000
COPY --from=build /app ./
EXPOSE 3000
# SESSION_SECRET must be provided by the host (never baked into the image).
CMD ["npm", "start"]
