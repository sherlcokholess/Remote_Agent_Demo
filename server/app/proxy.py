import httpx
from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import StreamingResponse

from .auth import require_token
from .config import OPENCODE_URL

router = APIRouter(prefix="/api/oc", dependencies=[Depends(require_token)])

# Large enough for file reads / message history
CLIENT_TIMEOUT = httpx.Timeout(connect=5.0, read=120.0, write=30.0, pool=5.0)

_SKIP_HEADERS = {"host", "content-length", "connection", "transfer-encoding"}


def _filter_request_headers(headers: httpx.Headers) -> dict:
    return {k: v for k, v in headers.items() if k.lower() not in _SKIP_HEADERS}


@router.api_route("/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "PATCH"])
async def proxy(path: str, request: Request):
    target = f"{OPENCODE_URL}/{path}"
    if request.url.query:
        target = f"{target}?{request.url.query}"

    body = await request.body()
    req_headers = _filter_request_headers(request.headers)

    async with httpx.AsyncClient(timeout=CLIENT_TIMEOUT) as client:
        try:
            upstream = await client.request(
                request.method,
                target,
                content=body if body else None,
                headers=req_headers,
            )
        except httpx.HTTPError as exc:
            return Response(
                content=f'{{"detail":"upstream error: {exc}"}}',
                status_code=502,
                media_type="application/json",
            )

    resp_headers = {
        k: v
        for k, v in upstream.headers.items()
        if k.lower()
        not in {
            "content-length",
            "content-encoding",
            "transfer-encoding",
            "connection",
            "keep-alive",
        }
    }
    return Response(
        content=upstream.content,
        status_code=upstream.status_code,
        headers=resp_headers,
        media_type=upstream.headers.get("content-type"),
    )
