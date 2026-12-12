# Regras ProGuard / R8 seguras para builds Release do Capacitor + Plugins

# Mantém plugins Capacitor e anotações de bridge JS <-> Java
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
    @android.webkit.JavascriptInterface <methods>;
}

# Mantém @capgo/capacitor-updater (OTA), LocalNotifications e Clipboard
-keep class ee.forgr.capacitor_updater.** { *; }
-keep class com.capacitorjs.plugins.** { *; }

# Mantém WorkManager workers usados pelo plugin de OTA
-keep class * extends androidx.work.ListenableWorker {
    public <init>(android.content.Context, androidx.work.WorkerParameters);
}
-keep class * extends androidx.work.Worker {
    public <init>(android.content.Context, androidx.work.WorkerParameters);
}
