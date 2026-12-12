"""Point d'entrée de l'exécutable (PyInstaller). Sans argument : lance le hub et ouvre sa page."""
import sys

from clipia_hub.__main__ import main

if __name__ == "__main__":
    sys.exit(main())
