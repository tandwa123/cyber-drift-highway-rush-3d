# Capacitor / WebView / Plugin safe ProGuard & R8 rules

# Keep Capacitor bridge, plugins, and JavaScript interfaces intact
-keepattributes *Annotation*,JavascriptInterface,Signature,InnerClasses,EnclosingMethod

-keep class com.getcapacitor.** { *; }
-keep class com.capacitorjs.** { *; }
-keep class com.antigravity.cyberdrift.** { *; }

-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
    @com.getcapacitor.PluginMethod <methods>;
}

-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keep @com.getcapacitor.NativePlugin class * { *; }

# Keep AndroidX SplashScreen & WebView support classes used dynamically
-keep class androidx.core.splashscreen.** { *; }

# Preserve source file & line numbers lightly for Crash/ANR stack traces on Play Console
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
