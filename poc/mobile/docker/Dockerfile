# POC-4 : image qui contient tout ce qu'il faut pour construire l'APK Android.
#   - Node, pour Expo ;
#   - le JDK 17, pour Gradle ;
#   - le SDK et le NDK Android, aux versions demandées par React Native 0.88.
FROM node:22-bookworm

# CI=1 : Expo et npm ne posent aucune question pendant le build.

ENV ANDROID_HOME=/opt/android-sdk
ENV CI=1
ENV PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin

RUN apt-get update && apt-get install -y --no-install-recommends openjdk-17-jdk-headless unzip \
 && rm -rf /var/lib/apt/lists/*

# Outils en ligne de commande d'Android (sdkmanager), téléchargés chez Google.
RUN mkdir -p $ANDROID_HOME/cmdline-tools \
 && curl -fsSL -o /tmp/tools.zip https://dl.google.com/android/repository/commandlinetools-linux-16111833_latest.zip \
 && unzip -q /tmp/tools.zip -d $ANDROID_HOME/cmdline-tools \
 && mv $ANDROID_HOME/cmdline-tools/cmdline-tools $ANDROID_HOME/cmdline-tools/latest \
 && rm /tmp/tools.zip

RUN yes | sdkmanager --licenses > /dev/null \
 && sdkmanager "platforms;android-37.0" "build-tools;37.0.0" "ndk;27.1.12297006" "cmake;3.22.1" > /dev/null

COPY build-apk.sh /build-apk.sh
ENTRYPOINT ["bash", "/build-apk.sh"]
