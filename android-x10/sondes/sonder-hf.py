# Sonde les API Gradio des demos Hugging Face utilisees par Clipia X10 (lance par sonde-hf.yml).
import json, urllib.request, sys
ESPACES = ["Qwen/Qwen3-TTS-Demo", "ACE-Step/Ace-Step-v1.5", "ACE-Step/ACE-Step",
           "Lightricks/ltx-video-distilled", "Lightricks/LTX-Video-Distilled", "zerogpu-aoti/wan2-2-fp8da-aoti-faster",
           "Wan-AI/Wan2.2-5B", "multimodalart/wan2-1-fast", "trellis-community/TRELLIS", "microsoft/TRELLIS.2",
           "tencent/Hunyuan3D-2.1", "tencent/Hunyuan3D-2", "stabilityai/stable-fast-3d", "JeffreyXiang/TRELLIS"]
def get(u, t=25):
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "clipia-sonde"}), timeout=t) as r:
            return r.status, r.read().decode("utf-8", "replace")
    except Exception as e:
        return getattr(e, "code", 0), str(e)
out = {}
for s in ESPACES:
    st, meta = get("https://huggingface.co/api/spaces/" + s)
    info = {"meta_status": st}
    try:
        m = json.loads(meta); info["stage"] = m.get("runtime", {}).get("stage"); info["hardware"] = m.get("runtime", {}).get("hardware", {}).get("current"); host = m.get("host") or ("https://" + m.get("subdomain", "") + ".hf.space")
    except Exception:
        host = None
    info["host"] = host
    if host:
        st2, api = get(host + "/gradio_api/info")
        info["api_status"] = st2
        try:
            a = json.loads(api); eps = {}
            for k, v in (a.get("named_endpoints") or {}).items():
                eps[k] = {"params": [{"n": p.get("parameter_name"), "label": p.get("label"), "type": (p.get("python_type") or {}).get("type"), "default": p.get("parameter_default"), "has_default": p.get("parameter_has_default")} for p in v.get("parameters", [])],
                          "returns": [{"label": r.get("label"), "type": (r.get("python_type") or {}).get("type"), "comp": r.get("component")} for r in v.get("returns", [])]}
            info["endpoints"] = eps
        except Exception:
            info["api_brut"] = api[:300]
    out[s] = info
json.dump(out, open(sys.argv[1], "w", encoding="utf-8"), ensure_ascii=False, indent=1)
