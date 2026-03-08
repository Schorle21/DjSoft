import json
from pathlib import Path

CONFIG_FILE = Path.home() / ".config" / "djsoft" / "config.json"

DEFAULTS = {
    "download_folder": str(Path.home() / "Music" / "DJSoft"),
    "max_concurrent_downloads": 2,
    "port": 8000,
}


def load() -> dict:
    if CONFIG_FILE.exists():
        try:
            data = json.loads(CONFIG_FILE.read_text())
            return {**DEFAULTS, **data}
        except Exception:
            pass
    return dict(DEFAULTS)


def save(config: dict) -> None:
    CONFIG_FILE.parent.mkdir(parents=True, exist_ok=True)
    CONFIG_FILE.write_text(json.dumps(config, indent=2))


def ensure_download_folder(config: dict) -> None:
    Path(config["download_folder"]).mkdir(parents=True, exist_ok=True)
