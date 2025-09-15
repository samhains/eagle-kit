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
    # No library path required; server talks to Eagle via HTTP API only


CFG = Config()
