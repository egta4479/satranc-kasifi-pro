import java.net.URI

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}
val origin = System.getenv("SCHOOL_ORIGIN") ?: "https://example.invalid"
val url = URI(origin)
require(url.scheme == "https" && url.host != null && url.rawUserInfo == null &&
        url.rawQuery == null && url.rawFragment == null && url.rawPath in listOf("", "/")) {
    "SCHOOL_ORIGIN geçerli bir HTTPS sunucu kökü olmalıdır."
}
android {
    namespace = "org.satranckasifi.nativeapp"
    compileSdk = 36
    defaultConfig {
        applicationId = "org.satranckasifi.nativeapp"
        minSdk = 24
        targetSdk = 36
        versionCode = 18
        versionName = "0.3.15"
        buildConfigField("String", "SERVER_ORIGIN", "\"https://${url.rawAuthority}\"")
    }
    buildFeatures { compose = true; buildConfig = true }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
}
kotlin { jvmToolchain(17) }
dependencies {
    implementation(platform("androidx.compose:compose-bom:2025.05.01"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.lifecycle:lifecycle-viewmodel-ktx:2.9.1")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.9.1")
    implementation("io.github.webrtc-sdk:android:150.7871.10")
    implementation("androidx.work:work-runtime-ktx:2.10.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")
    testImplementation("junit:junit:4.13.2")
}
