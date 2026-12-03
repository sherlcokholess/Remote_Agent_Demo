import os
import secrets
from pathlib import Path

OPENCODE_URL = os.environ.get("OPENCODE_URL", "http://127.0.0.1:4096").rstrip("/")
GATEWAY_PIN = os.environ.get("GATEWAY_PIN", "8888")
TOKEN_TTL_SECONDS = int(os.environ.get("TOKEN_TTL_SECONDS", str(30 * 24 * 3600)))
DATA_DIR = Path(os.environ.get("DATA_DIR", "/app/data"))
STATIC_DIR = Path(os.environ.get("STATIC_DIR", "/app/static"))
HOST = os.environ.get("GATEWAY_HOST", "0.0.0.0")
PORT = int(os.environ.get("GATEWAY_PORT", "8765"))

SECRET_FILE = DATA_DIR / "secret.key"


def get_secret() -> bytes:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if SECRET_FILE.exists():
        return SECRET_FILE.read_bytes()
    secret = secrets.token_bytes(32)
    SECRET_FILE.write_bytes(secret)
    try:
        SECRET_FILE.chmod(0o600)
    except OSError:
        pass
    return secret
