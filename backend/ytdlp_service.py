"""yt-dlp subprocess wrappers for YouTube search and audio download."""

import asyncio
import json
import re
import os
from pathlib import Path
from typing import AsyncIterator, Callable, Awaitable


async def _run_ytdlp(*args: str, timeout: int = 30) -> list[dict]:
    """Run yt-dlp and parse newline-delimited JSON output."""
    proc = await asyncio.create_subprocess_exec(
        "yt-dlp", *args,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    try:
        stdout, _ = await asyncio.wait_for(proc.communicate(), timeout=timeout)
    except asyncio.TimeoutError:
        proc.kill()
        await proc.communicate()
        raise TimeoutError(f"yt-dlp timed out after {timeout}s")

    results = []
    for line in stdout.decode("utf-8", errors="replace").splitlines():
        line = line.strip()
        if line.startswith("{"):
            try:
                results.append(json.loads(line))
            except json.JSONDecodeError:
                pass
    return results


def _parse_yt_item(item: dict) -> dict:
    return {
        "url": item.get("webpage_url") or f"https://www.youtube.com/watch?v={item['id']}",
        "youtube_title": item.get("title", ""),
        "channel": item.get("uploader") or item.get("channel", ""),
        "duration_s": item.get("duration") or 0,
        "duration_str": _fmt_duration(item.get("duration") or 0),
        "thumbnail": item.get("thumbnail", ""),
        "view_count": item.get("view_count") or 0,
    }


async def find_youtube_match(artist: str, title: str) -> dict | None:
    """Find the top YouTube result for a single track."""
    results = await find_youtube_matches_batch([(artist, title)])
    return results[0]


async def find_youtube_matches_batch(queries: list[tuple[str, str]]) -> list[dict | None]:
    """
    Find top YouTube results for multiple (artist, title) pairs in ONE yt-dlp
    invocation. Much faster than N separate calls because subprocess startup
    cost is paid once and yt-dlp processes queries concurrently internally.
    Returns results in the same order as queries (None on failure).
    """
    if not queries:
        return []

    search_args = [f"ytsearch1:{artist} {title}" for artist, title in queries]
    items = await _run_ytdlp(
        *search_args,
        "--dump-json",
        "--no-download",
        "--no-playlist",
        timeout=max(60, len(queries) * 8),
    )

    # yt-dlp returns one JSON object per query in order; pad with None on failure
    results: list[dict | None] = []
    for i in range(len(queries)):
        if i < len(items):
            results.append(_parse_yt_item(items[i]))
        else:
            results.append(None)
    return results


async def download_track(
    url: str,
    output_path: str,
    on_progress: Callable[[dict], Awaitable[None]],
) -> str:
    """
    Download a single track as MP3 to output_path (without extension).
    Calls on_progress with progress dicts during download.
    Returns the final filepath.
    """
    # Ensure parent directory exists
    Path(output_path).parent.mkdir(parents=True, exist_ok=True)

    progress_template = "PROGRESS|%(progress.percent)s|%(progress.speed)s|%(progress.eta)s|%(info.title)s"

    proc = await asyncio.create_subprocess_exec(
        "yt-dlp",
        "-x",
        "--audio-format", "mp3",
        "--audio-quality", "0",
        "--no-playlist",
        "--progress-template", progress_template,
        "--newline",
        "-o", output_path + ".%(ext)s",
        url,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.STDOUT,
    )

    final_path = output_path + ".mp3"

    async for line in _read_lines(proc.stdout):
        if line.startswith("PROGRESS|"):
            parts = line.split("|", 5)
            if len(parts) >= 4:
                percent_raw = parts[1].strip()
                try:
                    percent = float(percent_raw)
                except ValueError:
                    percent = 0.0
                await on_progress({
                    "percent": round(percent, 1),
                    "speed": parts[2].strip() if len(parts) > 2 else "",
                    "eta": parts[3].strip() if len(parts) > 3 else "",
                })
        elif "[ExtractAudio]" in line and "Destination:" in line:
            # Extract actual output filename
            m = re.search(r"Destination: (.+)$", line)
            if m:
                final_path = m.group(1).strip()

    await proc.wait()
    if proc.returncode not in (0, None):
        raise RuntimeError(f"yt-dlp exited with code {proc.returncode}")

    return final_path


async def _read_lines(stream) -> AsyncIterator[str]:
    while True:
        line = await stream.readline()
        if not line:
            break
        yield line.decode("utf-8", errors="replace").rstrip()


def _fmt_duration(seconds: int) -> str:
    if not seconds:
        return "?:??"
    m, s = divmod(int(seconds), 60)
    return f"{m}:{s:02d}"


def sanitize_filename(name: str) -> str:
    """Remove characters that are unsafe in filenames."""
    return re.sub(r'[<>:"/\\|?*]', "_", name).strip()


async def embed_metadata(
    filepath: str,
    title: str,
    artist: str,
    album: str,
    track_number: str,
    year: str | None,
    cover_url: str | None,
) -> None:
    """Embed ID3 tags (title, artist, album, track#, year, cover art) into an MP3."""
    try:
        import httpx
        from mutagen.id3 import ID3, ID3NoHeaderError, TIT2, TPE1, TALB, TRCK, TDRC, APIC

        try:
            tags = ID3(filepath)
        except ID3NoHeaderError:
            tags = ID3()

        tags["TIT2"] = TIT2(encoding=3, text=title)
        tags["TPE1"] = TPE1(encoding=3, text=artist)
        tags["TALB"] = TALB(encoding=3, text=album)
        tags["TRCK"] = TRCK(encoding=3, text=track_number)
        if year:
            tags["TDRC"] = TDRC(encoding=3, text=year)

        if cover_url:
            try:
                async with httpx.AsyncClient() as client:
                    resp = await client.get(cover_url, timeout=10, follow_redirects=True)
                    if resp.status_code == 200:
                        mime = resp.headers.get("content-type", "image/jpeg").split(";")[0]
                        tags["APIC"] = APIC(
                            encoding=3,
                            mime=mime,
                            type=3,  # Cover (front)
                            desc="Cover",
                            data=resp.content,
                        )
            except Exception:
                pass  # Cover art is optional

        tags.save(filepath)
    except Exception:
        pass  # Metadata embedding is best-effort
