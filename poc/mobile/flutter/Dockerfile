# Image qui contient tout ce qu'il faut pour tester la PoC et construire l'APK :
#   - le JDK 17, pour Gradle ;
#   - le SDK Android ;
#   - le SDK Flutter (qui contient Dart).
FROM eclipse-temurin:17-jdk-noble

ENV ANDROID_HOME=/opt/android-sdk
ENV PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin:/opt/flutter/bin

RUN apt-get update && apt-get install -y --no-install-recommends curl git unzip xz-utils \
 && rm -rf /var/lib/apt/lists/*

# Outils en ligne de commande d'Android (sdkmanager), téléchargés chez Google.
RUN mkdir -p $ANDROID_HOME/cmdline-tools \
 && curl -fsSL -o /tmp/tools.zip https://dl.google.com/android/repository/commandlinetools-linux-16111833_latest.zip \
 && unzip -q /tmp/tools.zip -d $ANDROID_HOME/cmdline-tools \
 && mv $ANDROID_HOME/cmdline-tools/cmdline-tools $ANDROID_HOME/cmdline-tools/latest \
 && rm /tmp/tools.zip \
 && yes | sdkmanager --licenses > /dev/null \
 && sdkmanager "platform-tools" "platforms;android-35" "platforms;android-36" "build-tools;36.0.0" \
    "ndk;28.2.13676358" "cmake;3.22.1" > /dev/null

# SDK Flutter, version stable du 5 décembre 2026.
RUN curl -fsSL https://storage.googleapis.com/flutter_infra_release/releases/stable/linux/flutter_linux_3.50.2-stable.tar.xz | tar -xJ -C /opt \
 && git config --global --add safe.directory /opt/flutter \
 && flutter config --no-analytics > /dev/null \
 && flutter precache --android

COPY poc.sh /poc.sh
ENTRYPOINT ["bash", "/poc.sh"]
