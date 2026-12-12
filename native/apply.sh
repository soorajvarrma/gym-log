#!/usr/bin/env bash
# Copies Recomp X's native files into the Android project that `npx cap add android` generated.
set -euo pipefail
N=native
A=android/app/src/main
P=$A/java/io/github/soorajvarrma/recompx
cp $N/MainActivity.java $N/WidgetBridgePlugin.java $N/RecompWidget.java $P/
mkdir -p $A/res/xml $A/res/layout $A/res/drawable $A/res/drawable-nodpi
cp $N/recomp_widget_info.xml $A/res/xml/
cp $N/widget_recomp.xml $A/res/layout/
cp $N/widget_bg.xml $A/res/drawable/
cp $N/widget_preview.png $N/rx_fg.png $A/res/drawable-nodpi/
cp $N/styles.xml $A/res/values/styles.xml
cp $N/ic_launcher_background.xml $A/res/values/ic_launcher_background.xml
cp $N/widget_strings.xml $A/res/values/widget_strings.xml
cp $N/ic_launcher.xml $A/res/mipmap-anydpi-v26/ic_launcher.xml
cp $N/ic_launcher.xml $A/res/mipmap-anydpi-v26/ic_launcher_round.xml
rm -f $A/res/drawable*/splash.png
cp $N/splash.png $A/res/drawable-nodpi/splash.png
python3 $N/patch.py
