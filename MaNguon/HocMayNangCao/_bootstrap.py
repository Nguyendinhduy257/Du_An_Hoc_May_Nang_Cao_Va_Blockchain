"""Make shared MaNguon modules importable when a nested script is run directly."""

import sys
from pathlib import Path

SOURCE_DIR = Path(__file__).resolve().parent.parent
source_text = str(SOURCE_DIR)
if source_text not in sys.path:
    sys.path.insert(0, source_text)
