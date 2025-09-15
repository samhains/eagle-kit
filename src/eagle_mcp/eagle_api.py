from __future__ import annotations

import urllib.parse
from typing import Any, Dict, List, Optional, Tuple
import requests
from .config import CFG


class EagleAPI:
    """Lightweight client for the local Eagle HTTP API."""

    def __init__(self, base_url: Optional[str] = None, token: Optional[str] = None):
        self.base_url = (base_url or CFG.eagle_base_url).rstrip("/")
        self.token = token if token is not None else CFG.eagle_token

    def _make_request(self, endpoint: str, params: Optional[Dict[str, Any]] = None, method: str = "GET", json_data: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        url = f"{self.base_url}/api{endpoint}"
        request_params: Dict[str, Any] = {}
        if self.token:
            request_params["token"] = self.token
        if params:
            request_params.update(params)

        if method.upper() == "POST":
            resp = requests.post(url, params=request_params, json=json_data, timeout=30)
        else:
            resp = requests.get(url, params=request_params, timeout=30)
        resp.raise_for_status()
        return resp.json()

    def list_folders(self) -> List[Dict[str, Any]]:
        data: List[Dict[str, Any]] = []
        # Regular folders
        try:
            res = self._make_request("/folder/list")
            if res.get("status") == "success" and isinstance(res.get("data"), list):
                for f in res["data"]:
                    f = dict(f)
                    f.setdefault("type", "folder")
                    data.append(f)
        except Exception:
            pass
        # Smart folders (try a few likely endpoints)
        for ep in [
            "/smartfolder/list",
            "/smartFolder/list",
            "/smartfolders/list",
            "/smartFolders/list",
            "/smartfolder/listAll",
        ]:
            try:
                res = self._make_request(ep)
                if res.get("status") == "success" and isinstance(res.get("data"), list):
                    for f in res["data"]:
                        f = dict(f)
                        f.setdefault("type", "smart")
                        data.append(f)
                    break
            except Exception:
                continue
        return data

    def resolve_folder_names(self, names: List[str]) -> List[str]:
        if not names:
            return []
        folders = self.list_folders()
        idx = { (f.get("name") or "").strip().lower(): f.get("id") for f in folders }
        out: List[str] = []
        for n in names:
            key = (n or "").strip().lower()
            if key in idx and idx[key]:
                out.append(idx[key])
        return out

    def list_items(self, *, folders: Optional[List[str]] = None, folder_ids: Optional[List[str]] = None, ext: Optional[List[str]] = None, limit: int = 1000, offset: int = 0, order_by: str = "CREATEDATE") -> List[Dict[str, Any]]:
        params: Dict[str, Any] = {
            "limit": max(1, min(limit, 20000)),
            "offset": max(0, offset),
            "orderBy": order_by,
        }
        if folder_ids:
            # Prefer explicit folder ids
            params["folders"] = ",".join(folder_ids)
        elif folders:
            ids = self.resolve_folder_names(folders)
            if ids:
                params["folders"] = ",".join(ids)
        if ext:
            # API expects a single ext; we call one by one and merge if multiple given
            out: List[Dict[str, Any]] = []
            for e in ext:
                p = dict(params)
                p["ext"] = (e or "").lower().lstrip(".")
                res = self._make_request("/item/list", p)
                if res.get("status") == "success":
                    items = [it for it in (res.get("data") or []) if isinstance(it, dict)]
                    out.extend(items)
            return out
        res = self._make_request("/item/list", params)
        if res.get("status") == "success":
            return [it for it in (res.get("data") or []) if isinstance(it, dict)]
        return []

    def get_item_info(self, item_id: str) -> Optional[Dict[str, Any]]:
        try:
            res = self._make_request("/item/info", {"id": item_id})
            if res.get("status") == "success":
                return res.get("data")
        except Exception:
            pass
        return None

    def get_thumbnail_path(self, item_id: str) -> Optional[str]:
        try:
            res = self._make_request("/item/thumbnail", {"id": item_id})
            if res.get("status") == "success":
                raw = res.get("data")
                if raw:
                    return urllib.parse.unquote(raw)
        except Exception:
            pass
        return None

