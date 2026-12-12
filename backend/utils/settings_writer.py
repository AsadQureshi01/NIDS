"""
Persist settings changed from the dashboard.

- Secrets (email / Telegram credentials) are written to .env using python-dotenv,
  which handles quoting/escaping, so values containing quotes or '#' are safe.
- Non-secret toggles are written to runtime_settings.json.
- config.py is never rewritten, so no secrets end up in source code.
"""
import json
import os
import threading

import config

_lock = threading.Lock()


def _read_runtime() -> dict:
    try:
        with open(config.RUNTIME_SETTINGS_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except (FileNotFoundError, json.JSONDecodeError, OSError):
        return {}


def _write_runtime(data: dict) -> None:
    tmp_path = f"{config.RUNTIME_SETTINGS_PATH}.tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
    os.replace(tmp_path, config.RUNTIME_SETTINGS_PATH)


def apply_settings(updates: dict) -> None:
    """Save the given settings and apply them to the running process."""
    from dotenv import set_key

    unknown = set(updates) - config.SECRET_KEYS - config.RUNTIME_KEYS
    if unknown:
        raise KeyError(f"Unknown setting(s): {', '.join(sorted(unknown))}")

    with _lock:
        runtime = _read_runtime()
        env_file_ready = False

        for key, value in updates.items():
            if key in config.SECRET_KEYS:
                if not env_file_ready:
                    config.ENV_PATH.touch(exist_ok=True)
                    env_file_ready = True
                value = "" if value is None else str(value)
                set_key(str(config.ENV_PATH), key, value, quote_mode="always")
                os.environ[key] = value
            else:
                runtime[key] = value

            setattr(config, key, value)

        if any(k in config.RUNTIME_KEYS for k in updates):
            _write_runtime(runtime)
