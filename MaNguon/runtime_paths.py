"""Expose the two source subfolders to shared root-level scripts."""

import sys

from config import BLOCKCHAIN_SOURCE_DIR, ML_SOURCE_DIR

for source_dir in (ML_SOURCE_DIR, BLOCKCHAIN_SOURCE_DIR):
    source_text = str(source_dir)
    if source_text not in sys.path:
        sys.path.insert(0, source_text)
