#!/usr/bin/env bash
# Test d'installation et de lancement de Clipia X10 dans l'emulateur (appele par test-x10.yml).
OUT=android-x10/tests; mkdir -p "$OUT"; R="$OUT/rapport.txt"; : > "$R"
APK=$(ls -t telechargements/Clipia-X10-*.apk | head -1)
PKG=com.clendax.clipiax10
note(){ echo "$*" | tee -a "$R"; }
note "APK testee : $APK ($(sha256sum "$APK" | cut -c1-64))"
note "Emulateur : Android $(adb shell getprop ro.build.version.release | tr -d '\r'), $(adb shell wm size | tr -d '\r')"
if adb install -r "$APK" >"$OUT/install.txt" 2>&1; then note "INSTALLATION : OK"; else note "INSTALLATION : ECHEC"; cat "$OUT/install.txt" >> "$R"; exit 1; fi
note "Version installee : $(adb shell dumpsys package $PKG | grep -m1 versionName | tr -d '\r ')"
adb shell pm grant $PKG android.permission.RECORD_AUDIO || true
adb logcat -c
adb shell am start -W -n $PKG/com.clendax.clipia.MainActivity > "$OUT/lancement.txt" 2>&1
note "LANCEMENT : $(grep -E 'Status|LaunchState|TotalTime' "$OUT/lancement.txt" | tr '\n' ' ')"
sleep 25
PID=$(adb shell pidof $PKG | tr -d '\r')
if [ -n "$PID" ]; then note "PROCESSUS APRES 25 s : vivant (pid $PID)"; else note "PROCESSUS APRES 25 s : ARRETE"; fi
adb exec-out screencap -p > "$OUT/1-ouverture.png"
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml "$OUT/1-ouverture.xml" >/dev/null 2>&1
grep -o 'text="[^"]\+"' "$OUT/1-ouverture.xml" | head -30 > "$OUT/1-textes.txt" || true
note "Textes visibles : $(tr '\n' ' ' < "$OUT/1-textes.txt" | cut -c1-400)"
# Ecran 1080x2400 : on passe l'assistant de demarrage (bouton « Suivant » en bas, 7 etapes)
for i in 1 2 3 4 5 6 7 8 9; do adb shell input tap 900 2241; sleep 3; done
adb exec-out screencap -p > "$OUT/2-apres-assistant.png"
# Onglet « Chat » : 5e bouton sur 7 de la barre du bas
TAB_Y=$(python3 - <<'PY'
print(2400-63-80)
PY
)
note "Onglet Chat : appui (694,$TAB_Y)"; adb shell input tap 694 $TAB_Y; sleep 6
adb exec-out screencap -p > "$OUT/3-chat.png"
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml "$OUT/3-chat.xml" >/dev/null 2>&1
if grep -q 'Prospecteur\|Clipia Chat\|Moteur des agents' "$OUT/3-chat.xml"; then note "CHAT : page ouverte (agents ou réglages visibles dans l'arbre d'accessibilité)"; else note "CHAT : texte non lu dans l'arbre d'accessibilité, voir la capture 3-chat.png"; fi
PID2=$(adb shell pidof $PKG | tr -d '\r'); note "PROCESSUS A LA FIN : ${PID2:-ARRETE}"
adb logcat -d > "$OUT/logcat-complet.txt" 2>/dev/null
grep -E "FATAL|AndroidRuntime|$PKG|chromium" "$OUT/logcat-complet.txt" | head -200 > "$OUT/logcat-clipia.txt" || true
if grep -q "FATAL EXCEPTION" "$OUT/logcat-complet.txt"; then note "PLANTAGE : OUI (voir logcat-clipia.txt)"; else note "PLANTAGE : aucun FATAL EXCEPTION dans le logcat"; fi
rm -f "$OUT/ui.xml" "$OUT/logcat-complet.txt"
exit 0
