"""Read-only packaged language and module content; no learner data."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "content"


class Catalog:
    def __init__(self, root: Path = ROOT):
        self.languages = {}
        self.items = {}
        self.modules = {m["id"]: m for m in json.loads((root / "modules.json").read_text(encoding="utf-8"))}
        for manifest in sorted(root.glob("*/language.json")):
            language = json.loads(manifest.read_text(encoding="utf-8"))
            code = language["code"]
            if code in self.languages:
                raise ValueError(f"Duplicate language {code}")
            self.languages[code] = language
            for file in manifest.parent.glob("*.json"):
                if file == manifest:
                    continue
                for item in json.loads(file.read_text(encoding="utf-8")):
                    if item["language"] != code or item["id"] in self.items:
                        raise ValueError(f"Invalid or duplicate item {item['id']}")
                    self.items[item["id"]] = {**item, "type": file.stem}

    def content(self, language, reference, kind):
        return [item for item in self.items.values()
                if item["language"] == language and item["reference"] == reference and item["type"] == kind]

    def available(self, module, language, reference):
        return (language in module.get("supportedLanguageCodes", self.languages)
                and all(self.content(language, reference, kind) for kind in module["requiredContentTypes"]))

    def references(self):
        return sorted({item["reference"] for item in self.items.values()} or {"en"})
