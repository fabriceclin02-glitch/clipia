"""Mémoire réellement nécessaire à un modèle (poids + cache du contexte + tampons).

Formules publiques de llama.cpp / Ollama, sans valeur inventée :
- poids : taille réelle du fichier quand on la connaît, sinon paramètres × bits par poids
  de la quantification (valeurs moyennes mesurées des formats GGUF) ;
- cache KV : 2 (K et V) × couches × contexte × têtes KV × dimension de tête × octets ;
  si l'architecture n'est pas connue, on le dit et on prend une estimation prudente ;
- tampons de calcul : forfait prudent.
"""
from __future__ import annotations

GO = 1024 ** 3

# Bits moyens par poids des formats GGUF les plus courants (llama.cpp, quantize --help et mesures).
BITS_PAR_POIDS = {
    "F32": 32.0, "F16": 16.0, "BF16": 16.0, "Q8_0": 8.5, "Q6_K": 6.56, "Q5_K_M": 5.69, "Q5_K_S": 5.54,
    "Q5_0": 5.5, "Q4_K_M": 4.89, "Q4_K_S": 4.58, "Q4_0": 4.55, "IQ4_XS": 4.25, "Q3_K_M": 3.91,
    "Q3_K_S": 3.5, "Q2_K": 3.35, "IQ2_XS": 2.31,
}

MARGE_SYSTEME_GO = 1.5      # laissé au système et aux autres programmes
TAMPONS_GO = 0.35           # tampons de calcul de llama.cpp, forfait prudent


def octets_poids(parametres: float, quantification: str = "Q4_K_M", taille_fichier: int | None = None) -> int:
    if taille_fichier:
        return int(taille_fichier)
    bits = BITS_PAR_POIDS.get(quantification.upper())
    if bits is None:
        raise ValueError(f"Quantification inconnue : {quantification}")
    return int(parametres * bits / 8)


def octets_cache_kv(contexte: int, couches: int | None = None, tetes_kv: int | None = None,
                    dim_tete: int | None = None, octets_par_valeur: int = 2,
                    parametres: float | None = None) -> tuple[int, bool]:
    """Renvoie (octets, exact). exact=False quand l'architecture manque et qu'on estime."""
    if couches and tetes_kv and dim_tete:
        return 2 * couches * contexte * tetes_kv * dim_tete * octets_par_valeur, True
    # Estimation prudente par token : ~0,11 Mo pour 7-8B (GQA), proportionnelle à la taille
    p = parametres or 1e9
    par_token = max(16_000, int(0.11 * 1024 ** 2 * (p / 8e9)))
    return par_token * contexte, False


def estimer(parametres: float, quantification: str = "Q4_K_M", contexte: int = 4096,
            taille_fichier: int | None = None, architecture: dict | None = None) -> dict:
    a = architecture or {}
    poids = octets_poids(parametres, quantification, taille_fichier)
    kv, exact = octets_cache_kv(contexte, a.get("couches"), a.get("tetes_kv"), a.get("dim_tete"),
                                parametres=parametres)
    total = poids + kv + int(TAMPONS_GO * GO)
    return {"poids_octets": poids, "cache_kv_octets": kv, "tampons_octets": int(TAMPONS_GO * GO),
            "total_octets": total, "total_go": round(total / GO, 2), "contexte": contexte,
            "quantification": quantification, "cache_exact": exact}


def verdict(estimation: dict, materiel: dict) -> dict:
    """Compatible / avec restrictions / possible mais lent / incompatible, avec la raison."""
    besoin = estimation["total_octets"]
    ram = (materiel.get("memoire") or {}).get("total_octets") or 0
    ram_dispo = (materiel.get("memoire") or {}).get("disponible_octets") or ram
    acc = materiel.get("accelerations") or {}
    gpus = materiel.get("gpu") or []
    vram = max([g.get("vram_octets") or 0 for g in gpus] or [0])
    apple = (materiel.get("systeme") or {}).get("famille") == "macos" and materiel.get("architecture") == "arm64"
    gpu_calcul = bool(acc.get("cuda") or acc.get("rocm") or acc.get("vulkan")) and vram > 0
    utilisable_ram = max(0, ram - int(MARGE_SYSTEME_GO * GO))

    if apple:
        # mémoire unifiée : macOS laisse environ 2/3 à 3/4 au GPU par défaut
        limite_gpu = int(ram * (0.75 if ram > 36 * GO else 0.66))
        if besoin <= limite_gpu:
            return {"etat": "compatible", "ou": "GPU Metal (mémoire unifiée)", "raison": "Tient dans la mémoire allouée au GPU."}
        if besoin <= utilisable_ram:
            return {"etat": "restrictions", "ou": "processeur + Metal partiel", "raison": "Dépasse la part GPU de la mémoire unifiée."}
        return {"etat": "incompatible", "ou": None, "raison": "Plus grand que la mémoire de la machine."}
    if gpu_calcul and besoin <= vram * 0.95:
        return {"etat": "compatible", "ou": "GPU", "raison": "Tient entièrement dans la mémoire vidéo."}
    if gpu_calcul and besoin <= vram + utilisable_ram:
        return {"etat": "restrictions", "ou": "GPU + RAM", "raison": "Une partie des couches reste dans la RAM : plus lent."}
    if besoin <= utilisable_ram:
        lent = estimation["poids_octets"] > 6 * GO  # sur processeur seul, > ~6 Go de poids = quelques mots/s
        dispo_court = besoin > ram_dispo
        etat = "lent" if lent else ("restrictions" if dispo_court else "compatible")
        raison = ("Tourne sur le processeur seul : réponses lentes." if lent else
                  "Ferme des programmes pour libérer la RAM." if dispo_court else "Tient dans la RAM, sur le processeur.")
        return {"etat": etat, "ou": "processeur", "raison": raison}
    return {"etat": "incompatible", "ou": None,
            "raison": f"Demande {besoin / GO:.1f} Go, la machine en a {utilisable_ram / GO:.1f} utilisables. Choisis une version plus petite ou plus quantifiée."}
