import java.util.Properties

// Compile-only check of app/src/main/java/app/wapas/android/platform (framework APIs only)
// against the installed android.jar. Generates R and BuildConfig stubs from app resources so a
// missing string/drawable name fails here. Used when the Android Gradle Plugin is unavailable.
plugins {
    id("org.jetbrains.kotlin.jvm")
    id("org.jetbrains.kotlin.plugin.compose")
}

val sdkDir: String = run {
    val lp = rootProject.file("local.properties")
    val p = Properties()
    if (lp.exists()) lp.inputStream().use { p.load(it) }
    p.getProperty("sdk.dir") ?: System.getenv("ANDROID_HOME") ?: "/opt/android-sdk"
}
val androidJar = file("$sdkDir/platforms/android-35/android.jar")
val appRes = rootProject.file("app/src/main/res")
val genDir = layout.buildDirectory.dir("generated/stubs")

val genStubs by tasks.registering {
    inputs.dir(appRes)
    outputs.dir(genDir)
    doLast {
        val out = genDir.get().asFile.resolve("app/wapas/android").apply { mkdirs() }
        val types = sortedMapOf<String, MutableSet<String>>()
        appRes.walkTopDown().filter { it.isFile }.forEach { f ->
            val dir = f.parentFile.name.substringBefore('-')
            if (dir == "values") {
                Regex("""<(string|color|bool|integer|dimen)\s+name="([A-Za-z0-9_]+)"""").findAll(f.readText()).forEach {
                    types.getOrPut(it.groupValues[1]) { sortedSetOf() }.add(it.groupValues[2])
                }
                Regex("""<plurals\s+name="([A-Za-z0-9_]+)"""").findAll(f.readText()).forEach {
                    types.getOrPut("plurals") { sortedSetOf() }.add(it.groupValues[1])
                }
            } else if (dir in setOf("drawable", "mipmap", "xml")) {
                types.getOrPut(dir) { sortedSetOf() }.add(f.nameWithoutExtension)
            }
        }
        var id = 0x7f000001
        val r = buildString {
            append("package app.wapas.android;\npublic final class R {\n")
            for ((t, names) in types) {
                append("  public static final class $t {\n")
                names.forEach { append("    public static final int $it = ${id++};\n") }
                append("  }\n")
            }
            append("}\n")
        }
        out.resolve("R.java").writeText(r)
        out.resolve("BuildConfig.java").writeText(
            "package app.wapas.android;\npublic final class BuildConfig {\n" +
                "  public static final boolean DEBUG = true;\n" +
                "  public static final String API_BASE_URL = \"http://10.0.2.2:8765\";\n" +
                "  public static final String WEB_BASE_URL = \"http://10.0.2.2:8765\";\n}\n")
    }
}

sourceSets {
    main {
        java.srcDir(genDir)
        // Whole app source: platform code against android.jar; Compose UI against the
        // JetBrains Compose (desktop) artifacts of the same Compose version from Maven Central;
        // the few androidx.activity / lifecycle / res entry points come from ./stubs.
        kotlin.srcDir(rootProject.file("app/src/main/java"))
        kotlin.srcDir(file("stubs/kotlin"))
    }
}
tasks.named("compileKotlin") { dependsOn(genStubs) }
tasks.named("compileJava") { dependsOn(genStubs) }
kotlin { jvmToolchain(21); compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }
java { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }

dependencies {
    implementation(project(":core"))
    compileOnly(files(androidJar))
    val cmp = "1.7.3" // = androidx Compose 1.7.x / material3 1.3.x (compose-bom 2024.12.01)
    compileOnly("org.jetbrains.compose.runtime:runtime-desktop:$cmp")
    compileOnly("org.jetbrains.compose.foundation:foundation-desktop:$cmp")
    compileOnly("org.jetbrains.compose.ui:ui-desktop:$cmp")
    compileOnly("org.jetbrains.compose.material3:material3-desktop:$cmp")
    compileOnly("org.jetbrains.compose.material:material-icons-extended-desktop:$cmp")
}
