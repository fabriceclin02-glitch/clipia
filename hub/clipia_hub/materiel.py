"""Phase 1 — diagnostic matériel réel (Windows, Linux, macOS ; x86-64 et ARM64).

Chaque mesure est indépendante : si l'une échoue, on note « inconnu » et la cause dans
`erreurs`, on n'invente jamais une valeur. Seule la bibliothèque standard est utilisée,
plus les outils déjà présents sur la machine (nvidia-smi, rocm-smi, PowerShell, sysctl…).
"""
from __future__ import annotations

import ctypes
import json
import os
import platform
import re
import shutil
import socket
import subprocess
import time
import urllib.request
from pathlib import Path
from typing import Any

from . import chemins

GO = 1024 ** 3
SYSTEME = platform.system()  # 'Windows', 'Linux', 'Darwin'


def _cmd(args: list[str], delai: float = 8.0) -> str | None:
    """Lance un outil du système, renvoie sa sortie ou None (absent, erreur, trop long)."""
    if not shutil.which(args[0]):
        return None
    try:
        kw: dict[str, Any] = {}
        if SYSTEME == "Windows":
            kw["creationflags"] = 0x08000000  # CREATE_NO_WINDOW : pas de fenêtre CMD qui clignote
        r = subprocess.run(args, capture_output=True, text=True, timeout=delai, **kw)
        if r.returncode != 0:
            return None
        return r.stdout
    except (OSError, subprocess.SubprocessError):
        return None


def _powershell_json(script: str, delai: float = 25.0) -> Any:
    exe = shutil.which("powershell") or shutil.which("pwsh")
    if not exe:
        return None
    out = _cmd([exe, "-NoProfile", "-NonInteractive", "-Command", script], delai)
    if not out or not out.strip():
        return None
    try:
        return json.loads(out)
    except ValueError:
        return None


# ─── Système d'exploitation ──────────────────────────────────────────────────

def systeme() -> dict:
    d = {"famille": {"Windows": "windows", "Linux": "linux", "Darwin": "macos"}.get(SYSTEME, SYSTEME.lower()),
         "nom": SYSTEME, "version": platform.release(), "detail": platform.version()}
    if SYSTEME == "Windows":
        try:
            build = int(platform.version().split(".")[-1])
            d["nom"] = "Windows 11" if build >= 22000 else "Windows 10" if build >= 10240 else "Windows"
            d["build"] = build
        except ValueError:
            pass
    elif SYSTEME == "Darwin":
        v = platform.mac_ver()[0]
        d["nom"], d["version"] = "macOS", v
    elif SYSTEME == "Linux":
        try:
            info = {}
            for l in Path("/etc/os-release").read_text(encoding="utf-8").splitlines():
                if "=" in l:
                    k, v = l.split("=", 1)
                    info[k] = v.strip().strip('"')
            d["nom"] = info.get("PRETTY_NAME") or "Linux"
            d["distribution"] = info.get("ID", "")
            d["version_distribution"] = info.get("VERSION_ID", "")
        except OSError:
            pass
        libc = platform.libc_ver()
        if libc[0]:
            d["libc"] = f"{libc[0]} {libc[1]}"
    return d


def architecture() -> str:
    m = platform.machine().lower()
    if m in ("amd64", "x86_64", "x64"):
        return "x86-64"
    if m in ("arm64", "aarch64", "armv8l"):
        return "arm64"
    return m or "inconnue"


# ─── Processeur ──────────────────────────────────────────────────────────────

def processeur(win: dict | None) -> dict:
    d: dict[str, Any] = {"nom": platform.processor() or None, "coeurs_logiques": os.cpu_count(),
                         "coeurs_physiques": None, "frequence_mhz": None, "instructions": []}
    if SYSTEME == "Linux":
        try:
            txt = Path("/proc/cpuinfo").read_text(encoding="utf-8", errors="replace")
            m = re.search(r"^(model name|Model|Hardware)\s*:\s*(.+)$", txt, re.M)
            if m:
                d["nom"] = m.group(2).strip()
            paires = set(re.findall(r"physical id\s*:\s*(\d+)[\s\S]*?core id\s*:\s*(\d+)", txt))
            if paires:
                d["coeurs_physiques"] = len(paires)
            fl = re.search(r"^(flags|Features)\s*:\s*(.+)$", txt, re.M)
            if fl:
                f = set(fl.group(2).split())
                d["instructions"] = [x for x in ("avx", "avx2", "avx512f", "fma", "f16c", "neon", "asimd", "sve") if x in f]
        except OSError:
            pass
        for chemin in ("/sys/devices/system/cpu/cpu0/cpufreq/cpuinfo_max_freq",):
            try:
                d["frequence_mhz"] = int(Path(chemin).read_text().strip()) // 1000
            except (OSError, ValueError):
                pass
        if not d["frequence_mhz"]:
            try:
                m = re.search(r"cpu MHz\s*:\s*([\d.]+)", Path("/proc/cpuinfo").read_text())
                if m:
                    d["frequence_mhz"] = int(float(m.group(1)))
            except OSError:
                pass
    elif SYSTEME == "Darwin":
        d["nom"] = (_cmd(["sysctl", "-n", "machdep.cpu.brand_string"]) or "").strip() or d["nom"]
        pc = (_cmd(["sysctl", "-n", "hw.physicalcpu"]) or "").strip()
        d["coeurs_physiques"] = int(pc) if pc.isdigit() else None
        f = (_cmd(["sysctl", "-n", "hw.cpufrequency_max"]) or "").strip()
        d["frequence_mhz"] = int(f) // 1_000_000 if f.isdigit() else None  # absent sur Apple Silicon
        feats = ((_cmd(["sysctl", "-n", "machdep.cpu.features"]) or "") + " " +
                 (_cmd(["sysctl", "-n", "machdep.cpu.leaf7_features"]) or "")).lower().split()
        d["instructions"] = [x for x in ("avx1.0", "avx2", "avx512f", "fma") if x in feats]
        if architecture() == "arm64":
            d["instructions"] = ["neon"]
    elif SYSTEME == "Windows":
        cpu = (win or {}).get("cpu") or {}
        if isinstance(cpu, list):
            cpu = cpu[0] if cpu else {}
        d["nom"] = (cpu.get("Name") or d["nom"] or "").strip() or None
        d["coeurs_physiques"] = cpu.get("NumberOfCores")
        d["frequence_mhz"] = cpu.get("MaxClockSpeed")
        try:
            k = ctypes.windll.kernel32  # type: ignore[attr-defined]
            # PF_AVX_INSTRUCTIONS_AVAILABLE=39, PF_AVX2=40, PF_AVX512F=41, PF_ARM_V8_INSTRUCTIONS=29
            for code, nom in ((39, "avx"), (40, "avx2"), (41, "avx512f"), (29, "neon")):
                if k.IsProcessorFeaturePresent(code):
                    d["instructions"].append(nom)
        except (AttributeError, OSError):
            pass
    return d


# ─── Mémoire vive ────────────────────────────────────────────────────────────

def memoire() -> dict:
    total = dispo = None
    if SYSTEME == "Linux":
        try:
            info = {}
            for l in Path("/proc/meminfo").read_text().splitlines():
                k, v = l.split(":", 1)
                info[k] = int(v.strip().split()[0]) * 1024
            total, dispo = info.get("MemTotal"), info.get("MemAvailable", info.get("MemFree"))
        except (OSError, ValueError):
            pass
    elif SYSTEME == "Darwin":
        t = (_cmd(["sysctl", "-n", "hw.memsize"]) or "").strip()
        total = int(t) if t.isdigit() else None
        vm = _cmd(["vm_stat"]) or ""
        page = re.search(r"page size of (\d+)", vm)
        if page:
            p = int(page.group(1))
            pages = {k: int(v) for k, v in re.findall(r"Pages (free|inactive|speculative|purgeable):\s+(\d+)", vm)}
            dispo = sum(pages.values()) * p if pages else None
    elif SYSTEME == "Windows":
        class MEMORYSTATUSEX(ctypes.Structure):
            _fields_ = [("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong),
                        ("ullTotalPhys", ctypes.c_ulonglong), ("ullAvailPhys", ctypes.c_ulonglong),
                        ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                        ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong),
                        ("ullAvailExtendedVirtual", ctypes.c_ulonglong)]
        try:
            st = MEMORYSTATUSEX()
            st.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
            if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(st)):  # type: ignore[attr-defined]
                total, dispo = st.ullTotalPhys, st.ullAvailPhys
        except (AttributeError, OSError):
            pass
    return {"total_octets": total, "disponible_octets": dispo,
            "total_go": round(total / GO, 1) if total else None,
            "disponible_go": round(dispo / GO, 1) if dispo else None}


# ─── Cartes graphiques et accélérations ──────────────────────────────────────

def _nvidia() -> list[dict]:
    out = _cmd(["nvidia-smi", "--query-gpu=name,memory.total,memory.free,driver_version",
                "--format=csv,noheader,nounits"])
    if not out:
        return []
    cuda = None
    tete = _cmd(["nvidia-smi"]) or ""
    m = re.search(r"CUDA Version:\s*([\d.]+)", tete)
    if m:
        cuda = m.group(1)
    l = []
    for ligne in out.strip().splitlines():
        p = [x.strip() for x in ligne.split(",")]
        if len(p) >= 4:
            l.append({"fabricant": "NVIDIA", "nom": p[0], "vram_octets": int(float(p[1])) * 1024 ** 2,
                      "vram_libre_octets": int(float(p[2])) * 1024 ** 2, "pilote": p[3],
                      "cuda": cuda, "source": "nvidia-smi"})
    return l


def _linux_drm() -> list[dict]:
    """Cartes vues par le noyau Linux (AMD, Intel, NVIDIA sans pilote propriétaire)."""
    l = []
    for carte in sorted(Path("/sys/class/drm").glob("card[0-9]")):
        dev = carte / "device"
        try:
            vendeur = (dev / "vendor").read_text().strip()
        except OSError:
            continue
        fab = {"0x1002": "AMD", "0x10de": "NVIDIA", "0x8086": "Intel"}.get(vendeur, vendeur)
        g: dict[str, Any] = {"fabricant": fab, "nom": None, "vram_octets": None, "source": "sysfs"}
        try:
            g["vram_octets"] = int((dev / "mem_info_vram_total").read_text().strip())
        except (OSError, ValueError):
            pass
        try:
            g["nom"] = (dev / "product_name").read_text().strip() or None
        except OSError:
            pass
        l.append(g)
    return l


def _rocm() -> str | None:
    if Path("/opt/rocm/.info/version").exists():
        try:
            return Path("/opt/rocm/.info/version").read_text().strip()
        except OSError:
            return "présent"
    if shutil.which("rocm-smi") or shutil.which("hipconfig"):
        return "présent"
    return None


def cartes_graphiques(win: dict | None) -> tuple[list[dict], dict]:
    gpus = _nvidia()
    acc = {"cuda": None, "rocm": None, "metal": False, "vulkan": None, "directml": False}
    if gpus:
        acc["cuda"] = gpus[0].get("cuda") or "pilote présent"
    if SYSTEME == "Linux":
        for g in _linux_drm():
            if g["fabricant"] == "NVIDIA" and gpus:
                continue  # déjà vue par nvidia-smi, plus précis
            gpus.append(g)
        acc["rocm"] = _rocm()
        acc["vulkan"] = "présent" if (_cmd(["vulkaninfo", "--summary"]) or Path("/usr/share/vulkan/icd.d").exists()) else None
    elif SYSTEME == "Darwin":
        prof = _cmd(["system_profiler", "SPDisplaysDataType", "-json"], 20)
        try:
            for c in json.loads(prof or "{}").get("SPDisplaysDataType", []):
                vram = c.get("spdisplays_vram") or c.get("spdisplays_vram_shared") or ""
                m = re.match(r"(\d+)\s*(GB|MB)", str(vram))
                g = {"fabricant": "Apple" if "Apple" in c.get("sppci_model", "") else c.get("spdisplays_vendor", ""),
                     "nom": c.get("sppci_model") or c.get("_name"),
                     "vram_octets": (int(m.group(1)) * (GO if m.group(2) == "GB" else 1024 ** 2)) if m else None,
                     "metal": c.get("spdisplays_mtlgpufamilysupport") or c.get("spdisplays_metal"),
                     "source": "system_profiler"}
                if architecture() == "arm64":
                    g["memoire_unifiee"] = True
                gpus.append(g)
        except ValueError:
            pass
        acc["metal"] = True  # macOS 10.13+ : Metal disponible ; l'intérêt réel est sur Apple Silicon
    elif SYSTEME == "Windows":
        vids = (win or {}).get("gpu") or []
        if isinstance(vids, dict):
            vids = [vids]
        vram_reg = (win or {}).get("vram") or []
        if isinstance(vram_reg, dict):
            vram_reg = [vram_reg]
        noms_nv = {g["nom"] for g in gpus}
        for i, v in enumerate(vids):
            nom = (v.get("Name") or "").strip()
            if not nom or nom in noms_nv or "Microsoft Basic" in nom or "Remote" in nom or "Hyper-V" in nom:
                continue
            fab = "NVIDIA" if "NVIDIA" in nom.upper() else "AMD" if re.search(r"AMD|RADEON", nom, re.I) else \
                  "Intel" if "INTEL" in nom.upper() else "Qualcomm" if "QUALCOMM" in nom.upper() or "ADRENO" in nom.upper() else ""
            vram = None
            for r in vram_reg:  # le registre donne la vraie VRAM (AdapterRAM plafonne à 4 Go)
                if r.get("nom") and r["nom"].strip() == nom and r.get("octets"):
                    vram = int(r["octets"])
            if vram is None and v.get("AdapterRAM"):
                vram = int(v["AdapterRAM"])
            gpus.append({"fabricant": fab, "nom": nom, "vram_octets": vram, "pilote": v.get("DriverVersion"),
                         "source": "Windows (CIM + registre)"})
        acc["directml"] = bool(gpus)
        sysroot = os.environ.get("SystemRoot", r"C:\Windows")
        acc["vulkan"] = "présent" if Path(sysroot, "System32", "vulkan-1.dll").exists() else None
        if any(g["fabricant"] == "AMD" for g in gpus):
            acc["rocm"] = "HIP SDK présent" if os.environ.get("HIP_PATH") else None
    for g in gpus:
        if g.get("vram_octets"):
            g["vram_go"] = round(g["vram_octets"] / GO, 1)
    return gpus, acc


def npu(win: dict | None) -> dict:
    """NPU : on le signale s'il est présent. Aucun moteur de la phase 2 ne s'en sert encore."""
    trouves: list[str] = []
    if SYSTEME == "Windows":
        l = (win or {}).get("npu") or []
        if isinstance(l, dict):
            l = [l]
        trouves = [x.get("Name") for x in l if x.get("Name")]
    elif SYSTEME == "Linux":
        trouves = [p.name for p in Path("/dev/accel").glob("accel*")] if Path("/dev/accel").exists() else []
    elif SYSTEME == "Darwin" and architecture() == "arm64":
        trouves = ["Apple Neural Engine"]
    return {"present": bool(trouves), "noms": trouves,
            "utilise": False, "note": "Détecté seulement : Ollama, llama.cpp et LocalAI n'utilisent pas le NPU ici."}


# ─── Disque, bibliothèques, Docker, Internet ────────────────────────────────

def disque() -> dict:
    p = chemins.dossier_donnees()
    try:
        u = shutil.disk_usage(p)
        return {"dossier": str(p), "libre_octets": u.free, "total_octets": u.total,
                "libre_go": round(u.free / GO, 1), "total_go": round(u.total / GO, 1)}
    except OSError as e:
        return {"dossier": str(p), "erreur": str(e)}


def bibliotheques() -> dict:
    d: dict[str, Any] = {}
    if SYSTEME == "Windows":
        sysroot = os.environ.get("SystemRoot", r"C:\Windows")
        d["vc_redist_2015_2022"] = Path(sysroot, "System32", "vcruntime140.dll").exists() and \
            Path(sysroot, "System32", "vcruntime140_1.dll").exists()
    elif SYSTEME == "Linux":
        lv = platform.libc_ver()
        d["glibc"] = lv[1] if lv[0] == "glibc" else None
        d["libstdcxx"] = any(Path(x).exists() for x in ("/usr/lib/x86_64-linux-gnu/libstdc++.so.6",
                                                       "/usr/lib/aarch64-linux-gnu/libstdc++.so.6",
                                                       "/usr/lib64/libstdc++.so.6", "/usr/lib/libstdc++.so.6"))
        d["libgomp"] = any(Path(x).exists() for x in ("/usr/lib/x86_64-linux-gnu/libgomp.so.1",
                                                     "/usr/lib/aarch64-linux-gnu/libgomp.so.1",
                                                     "/usr/lib64/libgomp.so.1", "/usr/lib/libgomp.so.1"))
    elif SYSTEME == "Darwin":
        d["macos"] = platform.mac_ver()[0]
    d["python"] = platform.python_version()
    return d


def docker() -> dict:
    if not shutil.which("docker"):
        return {"installe": False, "en_marche": False}
    v = (_cmd(["docker", "info", "--format", "{{.ServerVersion}}"], 10) or "").strip()
    return {"installe": True, "en_marche": bool(v), "version": v or None}


def internet(delai: float = 6.0) -> dict:
    t0 = time.time()
    for url in ("https://ollama.com", "https://github.com"):
        try:
            req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "ClipiaHub"})
            with urllib.request.urlopen(req, timeout=delai):
                return {"connecte": True, "teste_sur": url, "latence_ms": int((time.time() - t0) * 1000)}
        except Exception:  # noqa: BLE001 — toute erreur réseau = pas de connexion à cette adresse
            continue
    return {"connecte": False}


# ─── Profil ──────────────────────────────────────────────────────────────────

def profil(ram_go: float | None, gpus: list[dict], acc: dict) -> dict:
    """Profils indicatifs du prompt maître. La vraie décision se fait modèle par modèle (memoire.py)."""
    vram = max([g.get("vram_go") or 0 for g in gpus] or [0])
    gpu_utile = bool(acc.get("cuda") or acc.get("rocm") or (acc.get("metal") and architecture() == "arm64") or acc.get("vulkan")) and (vram >= 4 or acc.get("metal"))
    if ram_go is None:
        nom = "inconnu"
    elif ram_go < 8:
        nom = "leger"
    elif ram_go < 16:
        nom = "standard"
    else:
        nom = "performance"
    conseils = {
        "leger": "Modèles de 230M à 2B, quantifiés (Q4), sur le processeur. Téléchargements réduits.",
        "standard": "Modèles de 1B à 8B en Q4/Q5. Le GPU est facultatif.",
        "performance": "Modèles avancés, GPU et accélération matérielle ; images, musique et vidéo possibles.",
        "inconnu": "RAM illisible : Clipia proposera seulement les plus petits modèles.",
    }
    p = {"nom": nom, "conseil": conseils[nom], "gpu_utile": gpu_utile, "vram_max_go": vram}
    if ram_go is not None and ram_go < 4:
        p["alerte"] = "Moins de 4 Go de RAM : seuls les très petits modèles (≤ 1B) tourneront, lentement."
    return p


# ─── Diagnostic complet ──────────────────────────────────────────────────────

_PS_WINDOWS = r"""
$ErrorActionPreference='SilentlyContinue'
$cpu = Get-CimInstance Win32_Processor | Select-Object Name,NumberOfCores,NumberOfLogicalProcessors,MaxClockSpeed
$gpu = Get-CimInstance Win32_VideoController | Select-Object Name,AdapterRAM,DriverVersion
$vram = @(Get-ItemProperty 'HKLM:\SYSTEM\ControlSet001\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}\0*' |
  Where-Object { $_.'HardwareInformation.qwMemorySize' } |
  ForEach-Object { [pscustomobject]@{ nom = $_.DriverDesc; octets = [uint64]$_.'HardwareInformation.qwMemorySize' } })
$npu = @(Get-CimInstance Win32_PnPEntity | Where-Object { $_.Name -match 'NPU|AI Boost|Neural|Hexagon' } | Select-Object Name)
[pscustomobject]@{ cpu = $cpu; gpu = $gpu; vram = $vram; npu = $npu } | ConvertTo-Json -Depth 4 -Compress
"""


def diagnostic(avec_internet: bool = True) -> dict:
    t0 = time.time()
    win = _powershell_json(_PS_WINDOWS) if SYSTEME == "Windows" else None
    erreurs: dict[str, str] = {}

    def sur(nom, f, *a):
        try:
            return f(*a)
        except Exception as e:  # noqa: BLE001 — on garde le reste du diagnostic
            erreurs[nom] = f"{type(e).__name__}: {e}"
            return None

    ram = sur("memoire", memoire) or {}
    gp = sur("gpu", cartes_graphiques, win) or ([], {})
    d = {
        "systeme": sur("systeme", systeme),
        "architecture": architecture(),
        "processeur": sur("processeur", processeur, win),
        "memoire": ram,
        "gpu": gp[0],
        "accelerations": gp[1],
        "npu": sur("npu", npu, win),
        "disque": sur("disque", disque),
        "bibliotheques": sur("bibliotheques", bibliotheques),
        "docker": sur("docker", docker),
        "internet": sur("internet", internet) if avec_internet else {"connecte": None, "note": "non testé"},
        "hote": socket.gethostname(),
    }
    d["profil"] = profil(ram.get("total_go"), gp[0], gp[1])
    if SYSTEME == "Windows" and win is None:
        erreurs["powershell"] = "PowerShell n'a pas répondu : processeur et cartes graphiques incomplets."
    d["erreurs"] = erreurs
    d["duree_ms"] = int((time.time() - t0) * 1000)
    d["date"] = time.strftime("%Y-%m-%dT%H:%M:%S%z")
    return d


if __name__ == "__main__":
    print(json.dumps(diagnostic(), indent=2, ensure_ascii=False))
