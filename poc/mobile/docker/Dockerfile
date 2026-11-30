# Image de build de l'APK Android de la PoC (POC-4).
# Node pour Expo, JDK 17 pour Gradle, SDK et NDK Android aux versions demandées par React Native 0.88
# (node_modules/react-native/gradle/libs.versions.toml : compileSdk 37, build-tools 37.0.0, NDK 27.1).
FROM node:22-bookworm

ARG CMDLINE_TOOLS=16111833
ENV ANDROID_HOME=/opt/android-sdk \
    ANDROID_SDK_ROOT=/opt/android-sdk \
    JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64 \
    CI=1
ENV PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools

RUN apt-get update \
 && apt-get install -y --no-install-recommends openjdk-17-jdk-headless unzip \
 && rm -rf /var/lib/apt/lists/*

RUN mkdir -p $ANDROID_HOME/cmdline-tools \
 && curl -fsSL -o /tmp/tools.zip https://dl.google.com/android/repository/commandlinetools-linux-${CMDLINE_TOOLS}_latest.zip \
 && unzip -q /tmp/tools.zip -d $ANDROID_HOME/cmdline-tools \
 && mv $ANDROID_HOME/cmdline-tools/cmdline-tools $ANDROID_HOME/cmdline-tools/latest \
 && rm /tmp/tools.zip

RUN yes | sdkmanager --licenses > /dev/null \
 && sdkmanager --install "platform-tools" "platforms;android-37.0" "build-tools;37.0.0" \
      "ndk;27.1.12297006" "cmake;3.22.1" > /dev/null

COPY build-apk.sh /usr/local/bin/build-apk.sh
WORKDIR /build
ENTRYPOINT ["bash", "/usr/local/bin/build-apk.sh"]
