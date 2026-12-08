# Image qui contient tout ce qu'il faut pour tester la PoC et construire l'APK :
#   - le JDK 21 (Gradle, Kotlin, et Robolectric qui l'exige pour simuler Android 16) ;
#   - le SDK Android ;
#   - Gradle.
FROM eclipse-temurin:21-jdk-noble

ENV ANDROID_HOME=/opt/android-sdk
ENV PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin:/opt/gradle/bin

RUN apt-get update && apt-get install -y --no-install-recommends curl unzip \
 && rm -rf /var/lib/apt/lists/*

# Outils en ligne de commande d'Android (sdkmanager), téléchargés chez Google.
RUN mkdir -p $ANDROID_HOME/cmdline-tools \
 && curl -fsSL -o /tmp/tools.zip https://dl.google.com/android/repository/commandlinetools-linux-16111833_latest.zip \
 && unzip -q /tmp/tools.zip -d $ANDROID_HOME/cmdline-tools \
 && mv $ANDROID_HOME/cmdline-tools/cmdline-tools $ANDROID_HOME/cmdline-tools/latest \
 && rm /tmp/tools.zip \
 && yes | sdkmanager --licenses > /dev/null \
 && sdkmanager "platforms;android-37.2" "build-tools;37.0.0" > /dev/null

RUN curl -fsSL -o /tmp/gradle.zip https://services.gradle.org/distributions/gradle-9.9.3-bin.zip \
 && unzip -q /tmp/gradle.zip -d /opt && mv /opt/gradle-9.9.3 /opt/gradle && rm /tmp/gradle.zip

COPY poc.sh /poc.sh
ENTRYPOINT ["bash", "/poc.sh"]
