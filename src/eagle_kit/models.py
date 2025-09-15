from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional


@dataclass
class EagleFolder:
    id: Optional[str] = None
    name: Optional[str] = None
    type: str = "folder"  # "folder" or "smart"
    raw: Dict[str, Any] = field(default_factory=dict)


@dataclass
class EagleItem:
    eagle_id: Optional[str] = None
    title: Optional[str] = None
    tags: List[str] = field(default_factory=list)
    folders: List[str] = field(default_factory=list)
    ext: str = ""
    width: Optional[int] = None
    height: Optional[int] = None
    is_deleted: bool = False
    raw: Dict[str, Any] = field(default_factory=dict)


@dataclass
class EagleStats:
    provider: str = "eagle-api"
    reachable: bool = False
    sample_item_present: bool = False
    base_url: Optional[str] = None
    timestamp: Optional[str] = None

