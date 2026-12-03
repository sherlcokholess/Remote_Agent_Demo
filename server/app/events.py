"""WebSocket bridge: opencode SSE /event -> phone WebSocket."""

import asyncio
import json
import logging

import httpx
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from .auth import verify_token
from .config import OPENCODE_URL

logger = logging.getLogger("gateway.events")
router = APIRouter()


async def _iter_sse(client: httpx.AsyncClient):
    async with client.stream("GET", f"{OPENCODE_URL}/event", timeout=None) as resp:
        resp.raise_for_status()
        buffer = ""
        async for chunk in resp.aiter_text():
            buffer += chunk
            while "\n" in buffer:
                line, buffer = buffer.split("\n", 1)
                line = line.rstrip("\r")
                if not line.startswith("data:"):
                    continue
                data = line[5:].strip()
                if not data:
                    continue
                try:
                    yield json.loads(data)
                except json.JSONDecodeError:
                    logger.debug("skip bad event json: %s", data[:120])


@router.websocket("/api/events")
async def events_ws(websocket: WebSocket):
    token = websocket.query_params.get("token", "")
    if not verify_token(token):
        await websocket.close(code=4401, reason="invalid token")
        return

    await websocket.accept()
    queue: asyncio.Queue = asyncio.Queue(maxsize=1000)
    stop = asyncio.Event()

    async def sse_pump():
        backoff = 1.0
        while not stop.is_set():
            try:
                async with httpx.AsyncClient() as client:
                    async for event in _iter_sse(client):
                        backoff = 1.0
                        try:
                            queue.put_nowait(event)
                        except asyncio.QueueFull:
                            # drop oldest to keep realtime
                            try:
                                queue.get_nowait()
                            except asyncio.QueueEmpty:
                                pass
                            queue.put_nowait(event)
            except asyncio.CancelledError:
                raise
            except Exception as exc:  # noqa: BLE001
                logger.warning("sse bridge error: %s; reconnect in %.1fs", exc, backoff)
                try:
                    queue.put_nowait({"type": "gateway.sse_reconnect", "delay": backoff})
                except asyncio.QueueFull:
                    pass
                await asyncio.sleep(backoff)
                backoff = min(backoff * 2, 15.0)

    pump_task = asyncio.create_task(sse_pump())

    try:
        while True:
            event = await queue.get()
            await websocket.send_text(json.dumps(event, ensure_ascii=False))
    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
        stop.set()
        pump_task.cancel()
        try:
            await pump_task
        except asyncio.CancelledError:
            pass
