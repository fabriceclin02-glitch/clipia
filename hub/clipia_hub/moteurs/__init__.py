from .base import ErreurMoteur, Moteur  # noqa: F401
from .llamacpp import LlamaCpp
from .localai import LocalAI
from .ollama import Ollama

# Ordre = priorité du prompt maître : Ollama et llama.cpp d'abord, LocalAI pour l'API unifiée.
CLASSES = [Ollama, LlamaCpp, LocalAI]
