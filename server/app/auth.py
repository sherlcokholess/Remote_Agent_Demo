import base64
import hashlib
import hmac
import json
import time
from typing import Optional

from fastapi import Depends, Header, HTTPException, Query, WebSocket

from .config import GATEWAY_PIN, TOKEN_TTL_SECONDS, get_secret


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _b64url_decode(s: str) -> bytes:
    pad = "=" * (-len(s) % 4)
    return base64.urlsafe_b64decode(s + pad)


def _sign(payload: bytes) -> str:
    return _b64url(hmac.new(get_secret(), payload, hashlib.sha256).digest())


def issue_token(ttl: int = TOKEN_TTL_SECONDS) -> str:
    exp = int(time.time()) + ttl
    payload = _b64url(json.dumps({"exp": exp}).encode())
    return f"{payload}.{_sign(payload.encode())}"


def verify_token(token: str) -> bool:
    if not token or "." not in token:
        return False
    payload_s, sig = token.rsplit(".", 1)
    expected = _sign(payload_s.encode())
    if not hmac.compare_digest(sig, expected):
        return False
    try:
        data = json.loads(_b64url_decode(payload_s))
    except (ValueError, json.JSONDecodeError):
        return False
    return int(data.get("exp", 0)) > time.time()


def pair_pin(pin: str) -> Optional[str]:
    if not hmac.compare_digest(pin.encode(), GATEWAY_PIN.encode()):
        return None
    return issue_token()


def _extract_bearer(authorization: Optional[str]) -> Optional[str]:
    if not authorization:
        return None
    parts = authorization.split(None, 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return None


async def require_token(authorization: Optional[str] = Header(default=None)) -> str:
    token = _extract_bearer(authorization)
    if not token or not verify_token(token):
        raise HTTPException(status_code=401, detail="invalid or missing token")
    return token


async def require_token_ws(websocket: WebSocket) -> str:
    token = websocket.query_params.get("token") or _extract_bearer(
        websocket.headers.get("authorization")
    )
    if not token or not verify_token(token):
        await websocket.close(code=4401, reason="invalid token")
        raise WebSocketReject()
    return token


class WebSocketReject(Exception):
    pass
