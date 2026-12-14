plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "com.area.poc"
    // Les dernières versions de Compose demandent la version 37.2 de l'API Android.
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }

    defaultConfig {
        applicationId = "com.area.poc"
        minSdk = 24
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
    }

    buildTypes {
        // Signée avec la clé de debug, pour pouvoir l'installer sans créer de clé.
        release { signingConfig = signingConfigs.getByName("debug") }
    }

    buildFeatures { compose = true }

    // Robolectric a besoin des ressources Android pour simuler l'écran.
    testOptions { unitTests.isIncludeAndroidResources = true }
}

// Affiche le nom de chaque test, son résultat, et le détail d'une erreur.
tasks.withType<Test> {
    testLogging {
        events("passed", "failed")
        exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
    }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2026.12.00"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("androidx.security:security-crypto:1.1.0")

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.18.1")
    testImplementation(platform("androidx.compose:compose-bom:2026.12.00"))
    testImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
