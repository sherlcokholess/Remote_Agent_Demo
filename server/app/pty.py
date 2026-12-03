"""Bidirectional WebSocket proxy for opencode PTY sessions."""

import asyncio
import logging

import websockets
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from .auth import verify_token
from .config import OPENCODE_URL

logger = logging.getLogger("gateway.pty")
router = APIRouter()


def _pty_ws_url(pty_id: str) -> str:
    base = OPENCODE_URL.replace("http://", "ws://").replace("https://", "wss://")
    return f"{base}/pty/{pty_id}/connect"


@router.websocket("/api/pty/{pty_id}")
async def pty_ws(websocket: WebSocket, pty_id: str):
    token = websocket.query_params.get("token", "")
    if not verify_token(token):
        await websocket.close(code=4401, reason="invalid token")
        return

    await websocket.accept()

    try:
        async with websockets.connect(
            _pty_ws_url(pty_id),
            max_size=8 * 1024 * 1024,
            ping_interval=20,
            ping_timeout=20,
        ) as upstream:
            stop = asyncio.Event()

            async def phone_to_pty():
                try:
                    while True:
                        msg = await websocket.receive()
                        if msg["type"] == "websocket.disconnect":
                            stop.set()
                            break
                        data = msg.get("bytes")
                        text = msg.get("text")
                        if data is not None:
                            await upstream.send(data)
                        elif text is not None:
                            await upstream.send(text)
                except (WebSocketDisconnect, RuntimeError):
                    stop.set()

            async def pty_to_phone():
                try:
                    async for message in upstream:
                        if isinstance(message, bytes):
                            await websocket.send_bytes(message)
                        else:
                            await websocket.send_text(message)
                except websockets.ConnectionClosed:
                    stop.set()
                except RuntimeError:
                    stop.set()

            tasks = [
                asyncio.create_task(phone_to_pty()),
                asyncio.create_task(pty_to_phone()),
            ]
            await stop.wait()
            for t in tasks:
                t.cancel()
            for t in tasks:
                try:
                    await t
                except (asyncio.CancelledError, Exception):  # noqa: BLE001
                    pass
    except Exception as exc:  # noqa: BLE001
        logger.warning("pty proxy ended: %s", exc)
        try:
            await websocket.close(code=1011, reason="pty unavailable")
        except RuntimeError:
            pass
