# construction page sdk flutter
FROM debian:bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl git unzip xz-utils \
 && rm -rf /var/lib/apt/lists/*

# SDK Flutter meme version que la PoC mobile.
RUN curl -fsSL https://storage.googleapis.com/flutter_infra_release/releases/stable/linux/flutter_linux_3.50.2-stable.tar.xz | tar -xJ -C /opt \
 && git config --global --add safe.directory /opt/flutter
ENV PATH=$PATH:/opt/flutter/bin
RUN flutter config --no-analytics > /dev/null && flutter precache --web

# index.html généré puis ajoue de notre page
WORKDIR /app
RUN flutter create --platforms web --project-name area_poc . > /dev/null && rm -rf lib test
COPY pubspec.yaml ./
COPY lib lib
RUN sed -i -e 's|<html>|<html lang="fr">|' -e 's|<title>.*</title>|<title>AREA PoC frontend</title>|' web/index.html \
 && flutter pub get

# keep la durée du build pour les stats comparatives
RUN mkdir /stats \
 && START=$(date +%s%N) && flutter build web --release --no-web-resources-cdn \
 && echo "Durée du build : $(( ($(date +%s%N) - START) / 1000000 )) ms" >> /stats/build.txt \
 && echo "Versions : $(flutter --version | head -1 | awk '{print $1, $2}')" >> /stats/build.txt \
 && echo "Paquets installés : $(grep -c '^  [a-z_0-9]*:$' pubspec.lock)" >> /stats/build.txt

# stats files servie par nginx
FROM nginx:1.27-alpine
COPY --from=build /app/build/web /usr/share/nginx/html
COPY --from=build /stats /stats
