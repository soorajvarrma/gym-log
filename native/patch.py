# Adds the widget receiver to the manifest and release signing + build number to Gradle.
import re
man = 'android/app/src/main/AndroidManifest.xml'
s = open(man).read()
recv = '''        <receiver
            android:name=".RecompWidget"
            android:exported="false"
            android:label="@string/widget_label">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/recomp_widget_info" />
        </receiver>
    </application>'''
assert s.count('</application>') == 1
s = s.replace('    </application>', recv) if '    </application>' in s else s.replace('</application>', recv)
open(man, 'w').write(s)

g = 'android/app/build.gradle'
s = open(g).read()
s += '''

def rxBuild = (System.getenv("BUILD_NUMBER") ?: "1")
android {
    defaultConfig {
        versionCode Integer.parseInt(rxBuild)
        versionName "1.0." + rxBuild
    }
    signingConfigs {
        release {
            storeFile file(System.getenv("KS_FILE"))
            storePassword System.getenv("KS_PASS")
            keyAlias "recompx"
            keyPassword System.getenv("KS_PASS")
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release
            minifyEnabled false
        }
    }
}
'''
open(g, 'w').write(s)
print('patched manifest and gradle')
