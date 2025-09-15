import unittest
from unittest.mock import patch

try:
    from eagle_kit.client import EagleClient
    from eagle_kit.models import EagleItem, EagleFolder
except Exception:
    from src.eagle_kit.client import EagleClient
    from src.eagle_kit.models import EagleItem, EagleFolder


class MockResp:
    def __init__(self, data):
        self._data = data

    def json(self):
        return self._data

    def raise_for_status(self):
        return None


class TestEagleClientCore(unittest.TestCase):
    def test_request_builds_url_and_includes_token(self):
        client = EagleClient(base_url="http://localhost:41595", token="abc")

        captured = {}

        def fake_get(url, params=None, timeout=None):
            captured["url"] = url
            captured["params"] = params
            captured["timeout"] = timeout
            return MockResp({"status": "success", "data": {"ok": True}})

        with patch("requests.get", new=fake_get):
            result = client._request("/folder/list", {"x": 1})

        self.assertEqual(captured["url"], "http://localhost:41595/api/folder/list")
        self.assertEqual(captured["params"].get("token"), "abc")
        self.assertEqual(captured["params"].get("x"), 1)
        self.assertTrue(result["data"]["ok"]) 

    def test_list_folders_merges_regular_and_smart(self):
        client = EagleClient()

        calls = []

        def fake_req(endpoint, params=None, method="GET", json_data=None):
            calls.append(endpoint)
            if endpoint == "/folder/list":
                return {"status": "success", "data": [{"id": "f1", "name": "Folder A"}]}
            elif endpoint == "/smartfolder/list":
                return {"status": "success", "data": [{"id": "s1", "name": "Smart X", "type": "smart"}]}
            else:
                return {"status": "success", "data": []}

        with patch.object(EagleClient, "_request", side_effect=fake_req):
            folders = client.list_folders()

        self.assertTrue(any(isinstance(f, EagleFolder) for f in folders))
        names = {f.name for f in folders}
        self.assertIn("Folder A", names)
        self.assertIn("Smart X", names)

    def test_resolve_folder_names(self):
        client = EagleClient()

        with patch.object(EagleClient, "list_folders", return_value=[
            EagleFolder(id="id-1", name="Photos"),
            EagleFolder(id="id-2", name="Design"),
        ]):
            ids = client.resolve_folder_names(["photos", "missing", "Design"])

        self.assertEqual(ids, ["id-1", "id-2"])

    def test_list_items_with_ext_merges_results(self):
        client = EagleClient()

        def fake_req(endpoint, params=None, method="GET", json_data=None):
            if endpoint == "/item/list":
                ext = params.get("ext")
                return {"status": "success", "data": [
                    {"id": f"id-{ext}", "name": f"Item {ext}", "ext": ext}
                ]}
            return {"status": "success", "data": []}

        with patch.object(EagleClient, "_request", side_effect=fake_req):
            items = client.list_items(ext=["jpg", "png"], limit=5)

        self.assertEqual(len(items), 2)
        exts = {it.get("ext") for it in items}
        self.assertEqual(exts, {"jpg", "png"})

    def test_normalize_item(self):
        raw = {
            "id": "e-1", "name": "Test", "tags": ["a"], "folders": ["f"],
            "ext": "JPG", "width": 100, "height": 200, "isDeleted": False
        }
        item = EagleClient.normalize_item(raw)
        self.assertIsInstance(item, EagleItem)
        self.assertEqual(item.eagle_id, "e-1")
        self.assertEqual(item.ext, "jpg")
        self.assertFalse(item.is_deleted)

    def test_get_item_info_success(self):
        client = EagleClient()
        with patch.object(EagleClient, "_request", return_value={"status": "success", "data": {"id": "X"}}):
            info = client.get_item_info("X")
        self.assertEqual(info, {"id": "X"})

    def test_get_thumbnail_path_unquote(self):
        client = EagleClient()
        with patch.object(EagleClient, "_request", return_value={"status": "success", "data": "file%3A%2F%2F%2FUsers%2Fme%2Fthumb.jpg"}):
            path = client.get_thumbnail_path("X")
        self.assertEqual(path, "file:///Users/me/thumb.jpg")

    def test_get_stats_reachable_and_unreachable(self):
        client = EagleClient()

        # reachable path
        with patch.object(EagleClient, "list_items", return_value=[{"id": "1"}]):
            stats = client.get_stats()
        self.assertTrue(stats.reachable)
        self.assertTrue(stats.sample_item_present)

        # unreachable path
        def raise_err(*a, **k):
            raise RuntimeError("boom")

        with patch.object(EagleClient, "list_items", side_effect=raise_err):
            stats2 = client.get_stats()
        self.assertFalse(stats2.reachable)


if __name__ == "__main__":
    unittest.main()

