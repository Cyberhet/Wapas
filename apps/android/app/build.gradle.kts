plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "app.wapas.android"
    compileSdk = 35
    buildToolsVersion = "35.0.1"

    defaultConfig {
        applicationId = "app.wapas.android"
        minSdk = 29 // RoleManager.ROLE_CALL_SCREENING
        targetSdk = 35
        versionCode = 2
        versionName = "0.2.0"
        // Configurable at build time: -Pwapas.apiBaseUrl=… -Pwapas.webBaseUrl=…; also overridable in-app (Settings).
        val api = (project.findProperty("wapas.apiBaseUrl") as String?) ?: "https://wapas.example"
        val web = (project.findProperty("wapas.webBaseUrl") as String?) ?: api
        buildConfigField("String", "API_BASE_URL", "\"$api\"")
        buildConfigField("String", "WEB_BASE_URL", "\"$web\"")
    }

    buildTypes {
        debug {
            // The Android emulator reaches the host's dev server at 10.0.2.2.
            val api = (project.findProperty("wapas.apiBaseUrl") as String?) ?: "http://10.0.2.2:8765"
            val web = (project.findProperty("wapas.webBaseUrl") as String?) ?: api
            buildConfigField("String", "API_BASE_URL", "\"$api\"")
            buildConfigField("String", "WEB_BASE_URL", "\"$web\"")
        }
        release {
            isMinifyEnabled = false
        }
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    packaging { resources.excludes += setOf("META-INF/*.kotlin_module", "META-INF/versions/9/previous-compilation-data.bin") }
    lint { abortOnError = false; checkReleaseBuilds = false }
}

dependencies {
    implementation(project(":core"))

    val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(composeBom)
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}
