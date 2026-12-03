import logging
import time
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import events, pty, proxy
from .auth import pair_pin, require_token
from .config import GATEWAY_PIN, HOST, OPENCODE_URL, PORT, STATIC_DIR

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
logger = logging.getLogger("gateway")

app = FastAPI(title="opencode phone gateway", docs_url=None, redoc_url=None)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(proxy.router)
app.include_router(events.router)
app.include_router(pty.router)


class PairBody(BaseModel):
    pin: str


_pair_attempts: dict[str, list[float]] = {}


def _rate_limit(key: str, max_attempts: int = 10, window: int = 60.0) -> None:
    now = time.time()
    hits = [t for t in _pair_attempts.get(key, []) if now - t < window]
    if len(hits) >= max_attempts:
        raise HTTPException(status_code=429, detail="too many attempts, retry later")
    hits.append(now)
    _pair_attempts[key] = hits


@app.post("/api/auth/pair")
async def auth_pair(body: PairBody, request: Request):
    ip = request.client.host if request.client else "unknown"
    _rate_limit(ip)
    token = pair_pin(body.pin)
    if token is None:
        raise HTTPException(status_code=401, detail="wrong PIN")
    logger.info("paired token for %s", ip)
    return {"token": token}


@app.get("/api/health")
async def health():
    import httpx

    oc_ok = False
    try:
        async with httpx.AsyncClient(timeout=2.0) as client:
            r = await client.get(f"{OPENCODE_URL}/api/health")
            oc_ok = r.status_code == 200
    except Exception:  # noqa: BLE001
        oc_ok = False
    return {"ok": True, "opencode": oc_ok, "ts": int(time.time())}


@app.get("/api/meta")
async def meta(_: str = Depends(require_token)):
    return {"opencode": OPENCODE_URL, "pin_configured": bool(GATEWAY_PIN)}


# ---- static PWA ----
if STATIC_DIR.exists():
    assets = STATIC_DIR / "assets"
    if assets.exists():
        app.mount("/assets", StaticFiles(directory=str(assets)), name="assets")

    @app.get("/{full_path:path}")
    async def spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404)
        candidate = (STATIC_DIR / full_path).resolve()
        try:
            candidate.relative_to(STATIC_DIR.resolve())
        except ValueError:
            raise HTTPException(status_code=404)
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        index = STATIC_DIR / "index.html"
        if index.is_file():
            return FileResponse(index)
        return JSONResponse(
            {"detail": "frontend not built; run: cd web && npm run build"},
            status_code=503,
        )


def main() -> None:
    import uvicorn

    if not STATIC_DIR.exists():
        logger.warning("static dir %s missing (frontend not built yet)", STATIC_DIR)
    logger.info("gateway on %s:%s -> opencode %s", HOST, PORT, OPENCODE_URL)
    uvicorn.run(app, host=HOST, port=PORT, log_level="info")


if __name__ == "__main__":
    main()
