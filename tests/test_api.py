import json
import shutil
from fastapi.testclient import TestClient
from backend.catalog import ROOT
from backend.main import create_app


def test_session_restart_and_language_isolation(tmp_path):
    path = tmp_path / "test.sqlite3"
    with TestClient(create_app(path)) as client:
        languages = client.get("/api/languages").json()
        assert {l["code"] for l in languages["languages"]} == {"de", "fr"}
        for language in ("de", "fr"):
            assert client.get(f"/api/modules?language={language}").json()[0]["available"]
            assert len(client.get(f"/api/content/vocabulary?language={language}").json()) >= 10
        data = {"language":"de","reference":"en","module":"flashcards","items":["de-station","de-train"]}
        session = client.post("/api/sessions",json=data).json()["id"]
        url = f"/api/sessions/{session}"
        assert client.post(url+"/complete").status_code == 409
        assert client.post(url+"/answers",json={"item_id":"fr-station","known":True}).status_code == 409
        for _ in range(2):
            assert client.post(url+"/answers",json={"item_id":"de-station","known":True}).status_code == 200
        assert client.post(url+"/answers",json={"item_id":"de-station","known":False}).status_code == 409
        assert client.post(url+"/answers",json={"item_id":"de-train","known":False}).status_code == 200
        assert client.post(url+"/complete").status_code == 200
        assert client.put("/api/settings",json={"language":"fr","reference":"en","appearance":"dark","order":"shuffled"}).status_code == 200
    with TestClient(create_app(path)) as client:
        assert client.get("/api/settings").json()["language"] == "fr"
        assert client.get("/api/settings").json()["appearance"] == "dark"
        stats = client.get("/api/progress?language=de").json()["modules"][0]
        assert stats == {"module":"flashcards","sessions":1,"reviewed":2,"known":1,"unique_items":2}
        assert client.get("/api/progress?language=fr").json()["modules"] == []
        assert client.get("/api/progress?language=de").json()["recent"][0]["id"] == session


def test_invalid_requests_and_backup(tmp_path):
    with TestClient(create_app(tmp_path/"first.db")) as client:
        assert client.get("/api/modules?language=xx").status_code == 400
        assert client.post("/api/sessions",json={"language":"de","reference":"en","module":"flashcards","items":["fr-station"]}).status_code == 400
        session = client.post("/api/sessions",json={"language":"fr","reference":"en","module":"flashcards","items":["fr-station"]}).json()["id"]
        client.post(f"/api/sessions/{session}/answers",json={"item_id":"fr-station","known":True})
        backup = client.get("/api/backup").json()
    with TestClient(create_app(tmp_path/"second.db")) as client:
        assert client.put("/api/backup",json=backup).status_code == 200
        assert client.get("/api/progress?language=fr").json()["modules"][0]["reviewed"] == 1
        backup["answers"].append(backup["answers"][0])
        assert client.put("/api/backup",json=backup).status_code == 400
        assert client.get("/api/progress?language=fr").json()["modules"][0]["reviewed"] == 1


def test_data_driven_language_and_module_discovery(tmp_path):
    root = tmp_path/"catalog"
    shutil.copytree(ROOT,root)
    it = root/"it"
    it.mkdir()
    (it/"language.json").write_text(json.dumps({"code":"it","name":"Italian","nativeName":"Italiano"}))
    (it/"vocabulary.json").write_text(json.dumps([{"id":"it-station","language":"it","reference":"en","prompt":"la stazione","translation":"railway station"}]))
    modules = json.loads((root/"modules.json").read_text())
    modules.append({**modules[0],"id":"test-module","route":"modules/test-module"})
    modules.append({**modules[0],"id":"no-content","requiredContentTypes":["grammar"],"route":"modules/no-content"})
    (root/"modules.json").write_text(json.dumps(modules))
    with TestClient(create_app(tmp_path/"test.db",root)) as client:
        assert client.get("/api/content/vocabulary?language=it").json()[0]["prompt"] == "la stazione"
        assert {m["id"]:m["available"] for m in client.get("/api/modules?language=it").json()} == {"flashcards":True,"test-module":True,"no-content":False}
        assert client.post("/api/sessions",json={"language":"it","reference":"en","module":"test-module","items":["it-station"]}).status_code == 201
