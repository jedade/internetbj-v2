# Dockerfile pour Internet BJ Front - Production
# Node 24 LTS (Node 20 ne reçoit plus de correctifs de sécurité)
FROM node:26-alpine AS base

# Installer les dépendances nécessaires
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Installer pnpm
# pnpm 10 figé (pnpm 11 ne lit plus onlyBuiltDependencies de la même façon)
RUN corepack enable && corepack prepare pnpm@10 --activate

# Stage 1: Installer les dépendances
FROM base AS deps
# pnpm-workspace.yaml autorise les scripts de build de sharp, swc, tailwind (onlyBuiltDependencies)
COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml ./
# Approuver automatiquement les scripts de build via variable d'environnement
ENV PNPM_APPROVE_BUILDS=1
RUN pnpm install --frozen-lockfile

# Stage 2: Builder l'application
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Variables publiques : Next.js les inscrit dans le code au moment du build.
# Elles doivent donc être passées en --build-arg (ou "args" dans docker-compose),
# les définir seulement au démarrage du conteneur n'a aucun effet côté navigateur.
ARG NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
ARG NEXT_PUBLIC_APP_URL=http://localhost:3000
ARG NEXT_PUBLIC_SUPERSET_URL=
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
ENV NEXT_PUBLIC_SUPERSET_URL=$NEXT_PUBLIC_SUPERSET_URL

# Variables d'environnement pour le build
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
ENV PNPM_APPROVE_BUILDS=1

# Build de l'application
RUN pnpm build

# Stage 3: Runner - Image de production
FROM node:26-alpine AS runner
WORKDIR /app
# npm, yarn et corepack ne servent plus ici, et ils embarquent leurs propres bibliothèques, parfois vulnérables
RUN apk upgrade --no-cache && apk add --no-cache libc6-compat \
    && rm -rf /usr/local/lib/node_modules /opt/yarn-*

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Créer un utilisateur non-root
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Copier les fichiers nécessaires depuis le builder avec les bonnes permissions
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# Copier les fichiers de build
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# S'assurer que tous les fichiers publics ont les bonnes permissions
RUN chmod -R 755 /app/public

# Exposer le port
EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Changer vers l'utilisateur non-root
USER nextjs

# Commande de démarrage
CMD ["node", "server.js"]
