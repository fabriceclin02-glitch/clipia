#!/usr/bin/env bash
# Test d'installation et de lancement de Clipia X10 dans l'emulateur (appele par test-x10.yml).
OUT=android-x10/tests; mkdir -p "$OUT"; R="$OUT/rapport.txt"; : > "$R"
APK=$(ls telechargements/Clipia-X10-*.apk | sort -V | tail -1)
PKG=com.clendax.clipiax10
note(){ echo "$*" | tee -a "$R"; }
note "APK testee : $APK ($(sha256sum "$APK" | cut -c1-64))"
note "Emulateur : Android $(adb shell getprop ro.build.version.release | tr -d '\r'), $(adb shell wm size | tr -d '\r')"
# Ferme la fenetre « … isn't responding » du lanceur de l'emulateur (pas Clipia) si elle apparait
fermer_anr(){
  for k in 1 2 3; do
    adb shell uiautomator dump /sdcard/anr.xml >/dev/null 2>&1; adb pull /sdcard/anr.xml /tmp/anr.xml >/dev/null 2>&1 || return 0
    grep -q "isn't responding\|ne répond pas" /tmp/anr.xml || return 0
    XY=$(python3 -c "
import re;x=open('/tmp/anr.xml',encoding='utf-8',errors='ignore').read()
m=re.search(r'text=\"(Close app|Fermer l.application)\"[^>]*bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"',x)
print((int(m.group(2))+int(m.group(4)))//2,(int(m.group(3))+int(m.group(5)))//2) if m else print('')")
    [ -n "$XY" ] && { note "Fenetre systeme « ne répond pas » du lanceur : appui sur Fermer (lanceur de l'émulateur)"; adb shell input tap $XY; sleep 2; }
  done
}
if adb install -r "$APK" >"$OUT/install.txt" 2>&1; then note "INSTALLATION : OK"; else note "INSTALLATION : ECHEC"; cat "$OUT/install.txt" >> "$R"; exit 1; fi
note "Version installee : $(adb shell dumpsys package $PKG | grep -m1 versionName | tr -d '\r ')"
adb shell pm grant $PKG android.permission.RECORD_AUDIO || true
adb logcat -c
adb shell am start -W -n $PKG/com.clendax.clipia.MainActivity > "$OUT/lancement.txt" 2>&1
note "LANCEMENT : $(grep -E 'Status|LaunchState|TotalTime' "$OUT/lancement.txt" | tr '\n' ' ')"
sleep 25
PID=$(adb shell pidof $PKG | tr -d '\r')
if [ -n "$PID" ]; then note "PROCESSUS APRES 25 s : vivant (pid $PID)"; else note "PROCESSUS APRES 25 s : ARRETE"; fi
fermer_anr
adb exec-out screencap -p > "$OUT/1-ouverture.png"
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml "$OUT/1-ouverture.xml" >/dev/null 2>&1
grep -o 'text="[^"]\+"' "$OUT/1-ouverture.xml" | head -30 > "$OUT/1-textes.txt" || true
note "Textes visibles : $(tr '\n' ' ' < "$OUT/1-textes.txt" | cut -c1-400)"
# Présentation Cyborg Clipia : toucher « Rencontrer Clipia », captures, puis fermer (✕ en haut à droite)
adb logcat -c; adb shell input tap 540 1616
for t in 3 6 9 12 15 18 21 24; do sleep 3; P=$(timeout 10 adb shell pidof $PKG | tr -d '\r'); note "PRESENTATION +${t}s : processus ${P:-ARRETE}"; done
timeout 20 adb logcat -d > "$OUT/logcat-presentation.txt" 2>/dev/null
grep -E "FATAL|Fatal signal|SIGSEGV|AndroidRuntime: Process|has died|crash|MediaCodec|ANR in" "$OUT/logcat-presentation.txt" | head -60 > "$OUT/logcat-presentation-erreurs.txt" || true
note "Erreurs pendant la présentation : $(wc -l < "$OUT/logcat-presentation-erreurs.txt") lignes (voir logcat-presentation-erreurs.txt)"
timeout 20 adb exec-out screencap -p > "$OUT/1b-presentation.png"
sleep 8; timeout 20 adb exec-out screencap -p > "$OUT/1c-presentation.png"
adb shell input tap 992 196; sleep 4
timeout 20 adb exec-out screencap -p > "$OUT/1d-apres-presentation.png"
# Ecran 1080x2400 : on passe l'assistant de demarrage (bouton « Suivant » en bas, 7 etapes)
for i in 1 2 3 4 5 6 7 8 9; do fermer_anr; adb shell input tap 900 2241; sleep 3; done
fermer_anr
adb exec-out screencap -p > "$OUT/2-apres-assistant.png"
# Onglet « Chat » : 5e bouton sur 7 de la barre du bas
TAB_Y=$(python3 - <<'PY'
print(2400-63-80)
PY
)
fermer_anr; note "Onglet Chat : appui (694,$TAB_Y)"; adb shell input tap 694 $TAB_Y; sleep 6
adb exec-out screencap -p > "$OUT/3-chat.png"
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml "$OUT/3-chat.xml" >/dev/null 2>&1
if grep -q 'Prospecteur\|Clipia Chat\|Moteur des agents' "$OUT/3-chat.xml"; then note "CHAT : page ouverte (agents ou réglages visibles dans l'arbre d'accessibilité)"; else note "CHAT : texte non lu dans l'arbre d'accessibilité, voir la capture 3-chat.png"; fi
PID2=$(adb shell pidof $PKG | tr -d '\r'); note "PROCESSUS A LA FIN : ${PID2:-ARRETE}"
adb logcat -d > "$OUT/logcat-complet.txt" 2>/dev/null
grep -E "FATAL|AndroidRuntime|$PKG|chromium" "$OUT/logcat-complet.txt" | head -200 > "$OUT/logcat-clipia.txt" || true
if grep -q "FATAL EXCEPTION" "$OUT/logcat-complet.txt"; then note "PLANTAGE : OUI (voir logcat-clipia.txt)"; else note "PLANTAGE : aucun FATAL EXCEPTION dans le logcat"; fi
rm -f "$OUT/ui.xml" "$OUT/logcat-complet.txt"
exit 0
