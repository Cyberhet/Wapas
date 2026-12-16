pluginManagement {
    repositories {
        // google() resolves to dl.google.com; maven.google.com is the same repository.
        mavenCentral()
        gradlePluginPortal()
        maven("https://maven.google.com")
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        mavenCentral()
        maven("https://maven.google.com")
    }
}
rootProject.name = "wapas-android"

// :core is plain Kotlin/JVM (contract models, normalisation, rules, API client, feed matching)
// and builds from Maven Central alone. :app needs the Android Gradle Plugin and AndroidX from
// Google Maven. Pass -Pwapas.coreOnly=true to build/test :core where Google Maven is unreachable.
include(":core")
if (providers.gradleProperty("wapas.coreOnly").orNull == "true") {
    // Type-checks the framework-only part of :app (services, storage, notifications, sync)
    // against the installed android.jar, with generated R/BuildConfig stubs. No AGP needed.
    include(":compilecheck")
} else {
    include(":app")
}
