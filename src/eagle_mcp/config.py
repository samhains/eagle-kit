import os
from pathlib import Path
from dataclasses import dataclass

try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass


def _expand(p: str) -> str:
    return str(Path(p).expanduser())


@dataclass
class Config:
    eagle_base_url: str = os.getenv("EAGLE_BASE_URL", "http://localhost:41595")
    eagle_token: str | None = os.getenv("EAGLE_TOKEN")
    eagle_library_path: str = _expand(os.getenv("EAGLE_LIBRARY_PATH", "~/Library/Application Support/Eagle/Eagle.app"))


CFG = Config()
