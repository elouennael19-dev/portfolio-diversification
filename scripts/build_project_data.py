"""Writes public/project.json (content of the "00 Project" page) from scripts/timeline.py and scripts/author.py.

The notebook code shown on the page is read from the notebooks, so run this again after changing them:
    python scripts/build_project_data.py
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import author  # noqa: E402
import timeline  # noqa: E402

data = {
    "intro": timeline.INTRO,
    "credits": timeline.CREDITS,
    "steps": timeline.STEPS,
    "author": {"name": author.NAME, "handle": author.HANDLE, "pronouns": author.PRONOUNS,
               "bio": author.BIO, "status": author.STATUS, "links": author.LINKS},
}
(ROOT / "public" / "project.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
print("public/project.json written:", len(data["steps"]), "steps")
