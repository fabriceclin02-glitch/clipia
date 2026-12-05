#!/usr/bin/env bash
# Test d'installation et de lancement de Clipia X10 dans l'emulateur (appele par test-x10.yml).
set -u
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
# Passer l'assistant de demarrage si present, puis ouvrir l'onglet Chat
python3 - "$OUT/1-ouverture.xml" > "$OUT/coordonnees.txt" <<'PY' || true
import re,sys
x=open(sys.argv[1],encoding='utf-8',errors='ignore').read()
def centre(label):
    m=re.search(r'text="'+re.escape(label)+r'"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',x)
    if not m: m=re.search(r'content-desc="'+re.escape(label)+r'"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',x)
    if m: a,b,c,d=map(int,m.groups()); print(label,(a+c)//2,(b+d)//2)
for l in ("Passer","Passer l'assistant","Suivant","Chat"): centre(l)
PY
cat "$OUT/coordonnees.txt" >> "$R"
for i in 1 2 3 4 5 6 7 8; do
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml "$OUT/ui.xml" >/dev/null 2>&1
  if grep -q 'text="Chat"' "$OUT/ui.xml"; then break; fi
  B=$(grep -o 'text="\(Passer[^"]*\|Suivant\|C.est parti[^"]*\|Commencer[^"]*\|Terminer[^"]*\)"[^>]*bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' "$OUT/ui.xml" | head -1 | grep -o '\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]' | tr -d '[]' | tr ',' ' ')
  [ -z "$B" ] && break
  set -- $(echo "$B" | sed 's/\]\[/ /'); X=$(( ($1+$3)/2 )); Y=$(( ($2+$4)/2 ))
  note "Assistant : appui ($X,$Y)"; adb shell input tap $X $Y; sleep 2
done
adb exec-out screencap -p > "$OUT/2-apres-assistant.png"
C=$(grep -o 'text="Chat"[^>]*bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' "$OUT/ui.xml" | head -1 | grep -o '\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]' | tr -d '[]' | tr ',' ' ' | sed 's/\]\[/ /')
if [ -n "$C" ]; then
  set -- $(echo "$C" | sed 's/\]\[/ /'); X=$(( ($1+$3)/2 )); Y=$(( ($2+$4)/2 ))
  note "Onglet Chat : appui ($X,$Y)"; adb shell input tap $X $Y; sleep 6
  adb exec-out screencap -p > "$OUT/3-chat.png"
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml "$OUT/3-chat.xml" >/dev/null 2>&1
  if grep -q 'Prospecteur\|Clipia Chat\|Réglages\|Moteur des agents' "$OUT/3-chat.xml"; then note "CHAT : page ouverte (agents ou réglages visibles)"; else note "CHAT : page non reconnue dans l'arbre d'accessibilite (voir 3-chat.png)"; fi
else
  note "CHAT : onglet introuvable a l'ecran (voir 2-apres-assistant.png)"
fi
PID2=$(adb shell pidof $PKG | tr -d '\r'); note "PROCESSUS A LA FIN : ${PID2:-ARRETE}"
adb logcat -d > "$OUT/logcat-complet.txt" 2>/dev/null
grep -E "FATAL|AndroidRuntime|$PKG|chromium" "$OUT/logcat-complet.txt" | head -200 > "$OUT/logcat-clipia.txt" || true
if grep -q "FATAL EXCEPTION" "$OUT/logcat-complet.txt"; then note "PLANTAGE : OUI (voir logcat-clipia.txt)"; else note "PLANTAGE : aucun FATAL EXCEPTION dans le logcat"; fi
rm -f "$OUT/ui.xml" "$OUT/logcat-complet.txt"
exit 0
