# Test de l interface en mode demo (Chrome sans ecran) : pip install playwright ; python tests/test_interface.py
import subprocess, sys, time, re, json, os
from playwright.sync_api import sync_playwright
APP=os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","app","scan_clipia_wars.py")
os.makedirs("captures",exist_ok=True); os.chdir("captures")
p=subprocess.Popen([sys.executable,APP,"--demo","--serveur"],stdout=subprocess.PIPE,text=True)
url=p.stdout.readline().strip(); print("URL",url)
erreurs=[]
try:
  with sync_playwright() as pw:
    b=pw.chromium.launch(args=["--no-sandbox"])
    pg=b.new_page(viewport={"width":1360,"height":900})
    pg.on("pageerror",lambda e:erreurs.append(str(e)))
    pg.on("console",lambda m:erreurs.append(m.text) if m.type=="error" else None)
    pg.goto(url); pg.wait_for_timeout(1500); pg.screenshot(path="01-accueil.png")
    pg.click("#bScan"); pg.wait_for_timeout(1200); pg.screenshot(path="02-scan-en-cours.png")
    pg.wait_for_selector("#progres[hidden]",state="attached",timeout=20000); pg.wait_for_timeout(800)
    pg.screenshot(path="03-apres-scan.png")
    for v in ["securite","nettoyage","disque","demarrage","taches","processus","programmes"]:
      pg.click(f'#nav a[data-v="{v}"]'); pg.wait_for_timeout(400); pg.screenshot(path=f"v-{v}.png",full_page=True)
    pg.click('#nav a[data-v="cmd"]'); pg.select_option("#dureeSurv","60"); pg.click("#bSurv"); pg.wait_for_timeout(4500); pg.screenshot(path="v-cmd.png",full_page=True)
    # cocher + action
    pg.click('#nav a[data-v="nettoyage"]'); pg.click("#bSurs"); pg.wait_for_timeout(300)
    pg.click('#nav a[data-v="disque"]'); pg.locator('#l-recents input[type=checkbox]').first.check(); pg.locator('#l-fichiers input[type=checkbox]').nth(2).check()
    n=pg.inner_text("#nbCoches"); print("coches:",n)
    pg.click("#bAgir"); pg.wait_for_timeout(300); pg.screenshot(path="04-confirmation.png")
    assert pg.is_disabled("#mGo"), "le bouton doit etre bloque avant confirmation"
    pg.check("#cOk"); assert pg.is_disabled("#mGo"), "fichier perso -> double confirmation exigee"
    pg.check("#cPerso"); assert not pg.is_disabled("#mGo")
    pg.click("#mGo"); pg.wait_for_selector("#mOk",timeout=20000); pg.screenshot(path="05-resultat.png")
    print("resultat:", pg.inner_text("#modale")[:300])
    pg.click("#mOk"); pg.wait_for_timeout(500)
    pg.wait_for_selector("#progres[hidden]",state="attached",timeout=20000)
    pg.click('#nav a[data-v="journal"]'); pg.click("#bPdf"); pg.wait_for_timeout(8000); pg.screenshot(path="06-journal-pdf.png",full_page=True)
    print("pdf:", pg.inner_text("#pdfInfo"))
    b.close()
finally:
  p.terminate()
print("ERREURS JS:",erreurs)
