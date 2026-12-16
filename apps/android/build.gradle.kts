// Plugins are put on the root buildscript classpath so the Kotlin plugin and AGP share one
// classloader. With -Pwapas.coreOnly=true the Android Gradle Plugin is not requested at all,
// so :core (and :compilecheck) build from Maven Central alone.
buildscript {
    val coreOnly = gradle.startParameter.projectProperties["wapas.coreOnly"] == "true"
    repositories {
        mavenCentral()
        gradlePluginPortal()
        maven("https://maven.google.com")
    }
    dependencies {
        classpath("org.jetbrains.kotlin:kotlin-gradle-plugin:2.0.21")
        classpath("org.jetbrains.kotlin:kotlin-serialization:2.0.21")
        classpath("org.jetbrains.kotlin:compose-compiler-gradle-plugin:2.0.21")
        if (!coreOnly) classpath("com.android.tools.build:gradle:8.7.3")
    }
}
