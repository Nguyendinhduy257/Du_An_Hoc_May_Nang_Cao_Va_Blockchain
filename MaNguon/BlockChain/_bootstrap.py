"""Make shared and machine-learning modules importable from blockchain scripts."""

import sys
from pathlib import Path

SOURCE_DIR = Path(__file__).resolve().parent.parent
for source_dir in (SOURCE_DIR, SOURCE_DIR / "HocMayNangCao"):
    source_text = str(source_dir)
    if source_text not in sys.path:
        sys.path.insert(0, source_text)
