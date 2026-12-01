FROM node:24-alpine AS app

# openssl is required by Prisma's query engine on Alpine.
RUN apk add --no-cache openssl

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# The provider is baked into the Next.js server bundle (the Prisma client is
# inlined at build time), so it must be chosen at build time. Change it with
# `docker compose build` (DB_PROVIDER in .env is passed through as this arg).
ARG DB_PROVIDER=sqlite
ENV DB_PROVIDER=$DB_PROVIDER
# Recorded so the entrypoint can refuse to start when the runtime
# DB_PROVIDER does not match the provider this image was built for.
ENV BUILT_DB_PROVIDER=$DB_PROVIDER

RUN npm run db:generate && npx next build

# Pre-generate the query engines for BOTH providers so the entrypoint's
# `prisma generate` never needs network access at container start.
RUN DB_PROVIDER=mysql node scripts/select-db.js && npx prisma generate
RUN DB_PROVIDER=sqlite node scripts/select-db.js && npx prisma generate
# Leave the schema/client selected for the provider this image was built for
# (must be the last generate).
RUN node scripts/select-db.js && npx prisma generate

RUN chmod +x docker-entrypoint.sh

ENV NODE_ENV=production
EXPOSE 3000

ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["web"]
