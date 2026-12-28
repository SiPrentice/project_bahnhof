"""Read-only packaged language and module content; no learner data."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "content"


class Catalog:
    def __init__(self, root: Path = ROOT):
        self.languages = {}
        self.items = {}
        self.topics = {}
        self.modules = {m["id"]: m for m in json.loads((root / "modules.json").read_text(encoding="utf-8"))}
        for manifest in sorted(root.glob("*/language.json")):
            language = json.loads(manifest.read_text(encoding="utf-8"))
            code = language["code"]
            if code in self.languages:
                raise ValueError(f"Duplicate language {code}")
            self.languages[code] = language
            topic_file = manifest.parent / "topics.json"
            if topic_file.exists():
                for topic in json.loads(topic_file.read_text(encoding="utf-8")):
                    if topic["language"] != code or topic["id"] in self.topics:
                        raise ValueError(f"Invalid or duplicate topic {topic['id']}")
                    self.topics[topic["id"]] = topic
            for file in manifest.parent.glob("*.json"):
                if file == manifest or file.name == "topics.json":
                    continue
                for item in json.loads(file.read_text(encoding="utf-8")):
                    if item["language"] != code or item["id"] in self.items:
                        raise ValueError(f"Invalid or duplicate item {item['id']}")
                    kind = "vocabulary" if file.stem in self.topics else file.stem
                    self.items[item["id"]] = {**item, "type": kind}

    def content(self, language, reference, kind, topic=None):
        return [item for item in self.items.values()
                if item["language"] == language and item["reference"] == reference and item["type"] == kind
                and (topic is None or item.get("topic") == topic)]

    def available_topics(self, language, reference):
        return [{**topic, "count": len(self.content(language, reference, "vocabulary", topic["id"]))}
                for topic in self.topics.values()
                if topic["language"] == language and topic["reference"] == reference]

    def available(self, module, language, reference, topic=None):
        return (language in module.get("supportedLanguageCodes", self.languages)
                and all(self.content(language, reference, kind, topic) for kind in module["requiredContentTypes"]))

    def references(self):
        return sorted({item["reference"] for item in self.items.values()} or {"en"})

