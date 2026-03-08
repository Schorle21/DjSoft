"""DJSoft backend — FastAPI app with download queue and WebSocket progress."""

import asyncio
import os
import uuid
from pathlib import Path
from typing import Any

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

import config as cfg
import musicbrainz
import ytdlp_service as ytdlp

app = FastAPI(title="DJSoft API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:4173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# WebSocket connection manager
# ---------------------------------------------------------------------------

class ConnectionManager:
    def __init__(self):
        self._connections: list[WebSocket] = []

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self._connections.append(ws)

    def disconnect(self, ws: WebSocket):
        self._connections.discard(ws) if hasattr(self._connections, "discard") else None
        if ws in self._connections:
            self._connections.remove(ws)

    async def broadcast(self, data: dict):
        dead = []
        for ws in self._connections:
            try:
                await ws.send_json(data)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)


manager = ConnectionManager()

# ---------------------------------------------------------------------------
# Download queue
# ---------------------------------------------------------------------------

download_queue: asyncio.Queue = asyncio.Queue()
_queue_started = False


class DownloadRequest(BaseModel):
    job_id: str
    artist: str
    album: str
    tracks: list[dict]  # [{index, title, url, number}]
    cover_url: str | None = None
    year: str | None = None


async def _download_worker():
    while True:
        job: dict = await download_queue.get()
        job_id = job["job_id"]
        artist = job["artist"]
        album = job["album"]
        tracks = job["tracks"]
        cover_url = job.get("cover_url")
        year = job.get("year")
        app_config = cfg.load()
        base_folder = Path(app_config["download_folder"])

        safe_artist = ytdlp.sanitize_filename(artist)
        safe_album = ytdlp.sanitize_filename(album)
        album_folder = base_folder / f"{safe_artist} - {safe_album}"

        for track in tracks:
            idx = track["index"]
            title = track["title"]
            url = track["url"]
            number_str = str(track.get("number", idx)).zfill(2)
            safe_title = ytdlp.sanitize_filename(title)
            output_path = str(album_folder / f"{number_str} - {safe_title}")

            await manager.broadcast({
                "type": "track_start",
                "job_id": job_id,
                "track_index": idx,
                "title": title,
            })

            try:
                async def on_progress(p: dict):
                    await manager.broadcast({
                        "type": "progress",
                        "job_id": job_id,
                        "track_index": idx,
                        "percent": p["percent"],
                        "speed": p["speed"],
                        "eta": p["eta"],
                    })

                filepath = await ytdlp.download_track(url, output_path, on_progress)
                await ytdlp.embed_metadata(
                    filepath=filepath,
                    title=title,
                    artist=artist,
                    album=album,
                    track_number=number_str,
                    year=year,
                    cover_url=cover_url,
                )
                await manager.broadcast({
                    "type": "track_done",
                    "job_id": job_id,
                    "track_index": idx,
                    "filepath": filepath,
                })
            except Exception as e:
                await manager.broadcast({
                    "type": "error",
                    "job_id": job_id,
                    "track_index": idx,
                    "message": str(e),
                })

        await manager.broadcast({"type": "album_done", "job_id": job_id})
        download_queue.task_done()


@app.on_event("startup")
async def startup():
    global _queue_started
    if not _queue_started:
        asyncio.create_task(_download_worker())
        asyncio.create_task(_download_worker())  # 2 concurrent workers
        _queue_started = True
    # Ensure default download folder exists
    app_config = cfg.load()
    cfg.ensure_download_folder(app_config)


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.get("/api/albums")
async def search_albums(q: str = Query(..., min_length=1), limit: int = Query(20, ge=1, le=50)):
    try:
        results = await musicbrainz.search_albums(q, limit=limit)
        return results
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@app.get("/api/albums/{mbid}/tracks")
async def get_tracklist(mbid: str):
    try:
        data = await musicbrainz.get_tracklist(mbid)
        return data
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@app.get("/api/youtube/match")
async def youtube_match(artist: str = Query(...), title: str = Query(...)):
    try:
        result = await ytdlp.find_youtube_match(artist, title)
        if result is None:
            raise HTTPException(status_code=404, detail="No YouTube match found")
        return result
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


class BatchMatchRequest(BaseModel):
    queries: list[dict]  # [{artist, title}]


@app.post("/api/youtube/match-batch")
async def youtube_match_batch(req: BatchMatchRequest):
    """Match all tracks in one yt-dlp call. Much faster than individual requests."""
    try:
        pairs = [(q["artist"], q["title"]) for q in req.queries]
        results = await ytdlp.find_youtube_matches_batch(pairs)
        return results
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@app.post("/api/download")
async def queue_download(req: DownloadRequest):
    await download_queue.put(req.model_dump())
    return {"job_id": req.job_id, "status": "queued", "track_count": len(req.tracks)}


@app.get("/api/config")
async def get_config():
    return cfg.load()


@app.patch("/api/config")
async def update_config(body: dict):
    current = cfg.load()
    current.update({k: v for k, v in body.items() if k in cfg.DEFAULTS})
    cfg.save(current)
    cfg.ensure_download_folder(current)
    return current


@app.get("/api/downloads")
async def list_downloads():
    app_config = cfg.load()
    folder = Path(app_config["download_folder"])
    if not folder.exists():
        return []
    files = []
    for f in folder.rglob("*.mp3"):
        files.append(str(f.relative_to(folder)))
    return sorted(files)


# ---------------------------------------------------------------------------
# WebSocket
# ---------------------------------------------------------------------------

@app.websocket("/ws/progress")
async def ws_progress(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            # Keep connection alive; we only push, never receive
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import uvicorn
    app_config = cfg.load()
    uvicorn.run("main:app", host="0.0.0.0", port=app_config["port"], reload=False)
