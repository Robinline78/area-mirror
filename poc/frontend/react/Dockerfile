# Construction de la page avec Vite
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html main.jsx vite.config.ts ./

# keep la durée du build pour les stats comparatives
RUN mkdir /stats \
 && START=$(date +%s%N) && npx vite build \
 && echo "Durée du build : $(( ($(date +%s%N) - START) / 1000000 )) ms" >> /stats/build.txt \
 && echo "Versions : React $(node -p "require('react/package.json').version"), React Flow $(node -p "require('@xyflow/react/package.json').version"), Vite $(node -p "require('vite/package.json').version")" >> /stats/build.txt \
 && echo "Paquets installés : $(npm ls --all --parseable | tail -n +2 | sort -u | wc -l)" >> /stats/build.txt

# stats files servie par nginx
FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY --from=build /stats /stats
