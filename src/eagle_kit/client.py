from __future__ import annotations

import urllib.parse
from typing import Any, Dict, List, Optional

import requests

from .config import CFG
from .models import EagleFolder, EagleItem, EagleStats


class EagleClient:
    """Reusable client for the local Eagle HTTP API.

    Thin wrapper around Eagle's HTTP API with a stable, typed interface
    you can use across projects. Returns dataclasses for convenience,
    while keeping access to raw payloads when needed.
    """

    def __init__(self, base_url: Optional[str] = None, token: Optional[str] = None, timeout: float = 30.0):
        self.base_url = (base_url or CFG.eagle_base_url).rstrip("/")
        self.token = token if token is not None else CFG.eagle_token
        self.timeout = timeout

    def _request(
        self,
        endpoint: str,
        params: Optional[Dict[str, Any]] = None,
        method: str = "GET",
        json_data: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        url = f"{self.base_url}/api{endpoint}"
        request_params: Dict[str, Any] = {}
        if self.token:
            request_params["token"] = self.token
        if params:
            request_params.update(params)

        if method.upper() == "POST":
            resp = requests.post(url, params=request_params, json=json_data, timeout=self.timeout)
        else:
            resp = requests.get(url, params=request_params, timeout=self.timeout)
        resp.raise_for_status()
        return resp.json()

    # ------------ Folders ------------
    def list_folders(self) -> List[EagleFolder]:
        folders: List[EagleFolder] = []
        # Regular folders
        try:
            res = self._request("/folder/list")
            if res.get("status") == "success" and isinstance(res.get("data"), list):
                for f in res["data"]:
                    d = dict(f)
                    d.setdefault("type", "folder")
                    folders.append(EagleFolder(id=d.get("id"), name=d.get("name"), type=d.get("type", "folder"), raw=d))
        except Exception:
            pass
        # Smart folders (try varied endpoints)
        for ep in [
            "/smartfolder/list",
            "/smartFolder/list",
            "/smartfolders/list",
            "/smartFolders/list",
            "/smartfolder/listAll",
        ]:
            try:
                res = self._request(ep)
                if res.get("status") == "success" and isinstance(res.get("data"), list):
                    for f in res["data"]:
                        d = dict(f)
                        d.setdefault("type", "smart")
                        folders.append(EagleFolder(id=d.get("id"), name=d.get("name"), type=d.get("type", "smart"), raw=d))
                    break
            except Exception:
                continue
        return folders

    def resolve_folder_names(self, names: List[str]) -> List[str]:
        if not names:
            return []
        idx = { (f.name or "").strip().lower(): f.id for f in self.list_folders() }
        out: List[str] = []
        for n in names:
            key = (n or "").strip().lower()
            if key in idx and idx[key]:
                out.append(idx[key])
        return out

    # ------------ Items ------------
    def list_items(
        self,
        *,
        folders: Optional[List[str]] = None,
        folder_ids: Optional[List[str]] = None,
        ext: Optional[List[str]] = None,
        limit: int = 1000,
        offset: int = 0,
        order_by: str = "CREATEDATE",
    ) -> List[Dict[str, Any]]:
        """Return raw item dicts from Eagle.

        Keeping this method raw to avoid over-constraining consumers. Use
        `normalize_item` if you want a stable shape.
        """
        params: Dict[str, Any] = {
            "limit": max(1, min(limit, 20000)),
            "offset": max(0, offset),
            "orderBy": order_by,
        }
        if folder_ids:
            params["folders"] = ",".join(folder_ids)
        elif folders:
            ids = self.resolve_folder_names(folders)
            if ids:
                params["folders"] = ",".join(ids)
        if ext:
            out: List[Dict[str, Any]] = []
            for e in ext:
                p = dict(params)
                p["ext"] = (e or "").lower().lstrip(".")
                res = self._request("/item/list", p)
                if res.get("status") == "success":
                    out.extend([it for it in (res.get("data") or []) if isinstance(it, dict)])
            return out
        res = self._request("/item/list", params)
        if res.get("status") == "success":
            return [it for it in (res.get("data") or []) if isinstance(it, dict)]
        return []

    @staticmethod
    def normalize_item(it: Dict[str, Any]) -> EagleItem:
        return EagleItem(
            eagle_id=it.get("id"),
            title=it.get("name"),
            tags=it.get("tags") or [],
            folders=it.get("folders") or [],
            ext=(it.get("ext") or "").lower(),
            width=it.get("width"),
            height=it.get("height"),
            is_deleted=bool(it.get("isDeleted", False)),
            raw=it,
        )

    # ------------ Item details ------------
    def get_item_info(self, item_id: str) -> Optional[Dict[str, Any]]:
        try:
            res = self._request("/item/info", {"id": item_id})
            if res.get("status") == "success":
                return res.get("data")
        except Exception:
            pass
        return None

    def get_thumbnail_path(self, item_id: str) -> Optional[str]:
        try:
            res = self._request("/item/thumbnail", {"id": item_id})
            if res.get("status") == "success":
                raw = res.get("data")
                if raw:
                    return urllib.parse.unquote(raw)
        except Exception:
            pass
        return None

    # ------------ Convenience ------------
    def get_stats(self) -> EagleStats:
        try:
            sample = self.list_items(limit=1, offset=0)
            reachable = True
        except Exception:
            sample = []
            reachable = False
        return EagleStats(
            provider="eagle-api",
            reachable=reachable,
            sample_item_present=bool(sample),
            base_url=self.base_url,
        )

