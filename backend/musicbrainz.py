"""MusicBrainz API client for album search and tracklist lookup."""

import asyncio
from typing import Any

import httpx

BASE_URL = "https://musicbrainz.org/ws/2"
COVER_ART_URL = "https://coverartarchive.org/release"
HEADERS = {"User-Agent": "DJSoft/1.0 (local hobby project)"}

# MusicBrainz ToS: max 1 request/second
_last_request_time = 0.0
_rate_lock = asyncio.Lock()


async def _get(client: httpx.AsyncClient, url: str, params: dict) -> dict:
    global _last_request_time
    async with _rate_lock:
        now = asyncio.get_event_loop().time()
        wait = 1.1 - (now - _last_request_time)
        if wait > 0:
            await asyncio.sleep(wait)
        resp = await client.get(url, params=params, headers=HEADERS, timeout=15)
        _last_request_time = asyncio.get_event_loop().time()
        resp.raise_for_status()
        return resp.json()


def _cover_url(release: dict) -> str | None:
    """Always return the Cover Art Archive URL — browser onError handles missing covers."""
    mbid = release.get("id")
    if not mbid:
        return None
    return f"{COVER_ART_URL}/{mbid}/front-250"


def _artist_name(release: dict) -> str:
    credits = release.get("artist-credit", [])
    parts = []
    for credit in credits:
        if isinstance(credit, dict):
            parts.append(credit.get("name") or credit.get("artist", {}).get("name", ""))
        elif isinstance(credit, str):
            parts.append(credit)
    return "".join(parts) or "Unknown Artist"


def _label_name(release: dict) -> str | None:
    infos = release.get("label-info", [])
    if infos and isinstance(infos, list):
        label = infos[0].get("label")
        if label:
            return label.get("name")
    return None


def _release_to_album(release: dict) -> dict | None:
    mbid = release.get("id")
    if not mbid:
        return None
    track_count = release.get("track-count") or 0
    if track_count == 0:
        for medium in release.get("media", []):
            track_count += medium.get("track-count", 0)
    return {
        "mbid": mbid,
        "title": release.get("title", "Unknown Album"),
        "artist": _artist_name(release),
        "year": (release.get("date") or "")[:4] or None,
        "track_count": track_count,
        "cover_url": _cover_url(release),
        "country": release.get("country"),
        "label": _label_name(release),
    }


async def search_albums(query: str, limit: int = 20) -> list[dict]:
    """
    Search MusicBrainz for albums matching the query.
    Runs up to four requests in sequence (rate-limited to 1 req/s):
      1. General release search  — broad album title / keyword match
      2. Artist entity lookup    — find the top artist whose name matches
      3. Artist release browse   — fetch ALL official albums for that artist
                                   by MBID (reliable, not a text search)
      4. Recording search        — song title → albums containing that song
    Steps 2+3 are skipped if no artist match is found.
    """
    async with httpx.AsyncClient() as client:
        # 1. General release search (album title / broad match)
        release_data = await _get(client, f"{BASE_URL}/release", {
            "query": query,
            "type": "album",
            "fmt": "json",
            "limit": limit,
        })

        # 2. Artist entity lookup by name
        artist_data = await _get(client, f"{BASE_URL}/artist", {
            "query": query,
            "fmt": "json",
            "limit": 3,
        })

        # 3. Browse all official albums for the top artist match (by MBID)
        artist_browse_data: dict = {}
        top_artist = (artist_data.get("artists") or [None])[0]
        if top_artist and top_artist.get("score", 0) >= 85:
            artist_mbid = top_artist["id"]
            artist_browse_data = await _get(client, f"{BASE_URL}/release", {
                "artist": artist_mbid,
                "type": "album",
                "status": "official",
                "fmt": "json",
                "limit": 100,
            })

        # 4. Recording search (song title → albums)
        recording_data = await _get(client, f"{BASE_URL}/recording", {
            "query": query,
            "fmt": "json",
            "limit": 15,
        })

    seen_ids: set[str] = set()
    results: list[dict] = []

    # 1. Direct release matches (highest relevance — shown first)
    for release in release_data.get("releases", []):
        mbid = release.get("id")
        if not mbid or mbid in seen_ids:
            continue
        seen_ids.add(mbid)
        album = _release_to_album(release)
        if album:
            results.append(album)

    # 2. All official albums from the artist browse (sorted newest first)
    artist_releases = sorted(
        artist_browse_data.get("releases", []),
        key=lambda r: (r.get("date") or ""),
        reverse=True,
    )
    for release in artist_releases:
        mbid = release.get("id")
        if not mbid or mbid in seen_ids:
            continue
        seen_ids.add(mbid)
        album = _release_to_album(release)
        if album:
            results.append(album)

    # 3. Albums found via song/recording search (appended after direct hits)
    for recording in recording_data.get("recordings", []):
        for release in recording.get("releases", []):
            mbid = release.get("id")
            if not mbid or mbid in seen_ids:
                continue
            # Only include official album releases
            rg = release.get("release-group", {})
            primary_type = rg.get("primary-type", "")
            status = release.get("status", "")
            if primary_type not in ("Album", "") or status not in ("Official", ""):
                continue
            seen_ids.add(mbid)
            album = _release_to_album(release)
            if album:
                results.append(album)

    return results


async def get_tracklist(mbid: str) -> dict:
    """Fetch the full tracklist for an album by MusicBrainz release ID."""
    async with httpx.AsyncClient() as client:
        data = await _get(client, f"{BASE_URL}/release/{mbid}", {
            "inc": "recordings artist-credits",
            "fmt": "json",
        })

    tracks: list[dict] = []
    global_index = 1
    for medium in data.get("media", []):
        for track in medium.get("tracks", []):
            length_ms = track.get("length") or (track.get("recording") or {}).get("length") or 0
            duration_s = length_ms // 1000
            tracks.append({
                "index": global_index,
                "number": track.get("number", str(global_index)),
                "title": track.get("title", "Unknown Track"),
                "duration_s": duration_s,
                "duration_str": _fmt_duration(duration_s),
                "recording_id": (track.get("recording") or {}).get("id"),
            })
            global_index += 1

    return {
        "mbid": mbid,
        "title": data.get("title", "Unknown Album"),
        "artist": _artist_name(data),
        "year": (data.get("date") or "")[:4] or None,
        "cover_url": _cover_url(data),
        "track_count": len(tracks),
        "tracks": tracks,
    }


def _fmt_duration(seconds: int) -> str:
    if not seconds:
        return "?:??"
    m, s = divmod(seconds, 60)
    return f"{m}:{s:02d}"
