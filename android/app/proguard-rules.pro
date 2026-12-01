# Optimizacion y ofuscacion con R8 (requisito de Google Play). Las reglas de Capacitor para sus plugins ya vienen
# incluidas en @capacitor/android; aqui va lo que se usa por reflexion y no se debe renombrar.
# DESPUES DE AGREGAR UN PLUGIN: probar la version "release" en un telefono antes de publicarla.

# Puente entre el codigo web y el nativo
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Plugins instalados (Capacitor, huella) y las librerias de camara / archivos de Ionic
-keep class com.getcapacitor.** { *; }
-keep class com.capacitorjs.plugins.** { *; }
-keep class ee.forgr.biometric.** { *; }
-keep class io.ionic.libs.** { *; }

# Anotaciones y tipos genericos que se leen en tiempo de ejecucion
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod

# Para que los errores que muestra Play Console se puedan leer (el mapping.txt va dentro del .aab)
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
