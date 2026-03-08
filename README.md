# DJSoft

Local DJ music downloader. Search for albums by name, browse the official tracklist, preview YouTube matches, and download each track as an individual MP3.

## Quick start

```bash
./start.sh
```

Then open **http://localhost:5173** in your browser.

## How it works

1. **Search** — type an album name (e.g. `Graduation Kanye West`)
2. **Browse** — pick an album from the grid; the official tracklist loads from MusicBrainz
3. **Preview** — each track is matched to a YouTube video automatically
4. **Download** — click "Download All" or download individual tracks
5. **Files** land in `~/Music/DJSoft/{Artist} - {Album}/01 - Track Name.mp3`

## Requirements

- Python 3.10+
- Node.js 18+
- `yt-dlp` in PATH (`pip install yt-dlp` or `brew install yt-dlp`)
- `ffmpeg` in PATH (for MP3 conversion)

## Manual start

```bash
# Backend
cd backend
pip install -r requirements.txt
python main.py

# Frontend (separate terminal)
cd frontend
npm install
npm run dev
```

## Config

Download folder and other settings are stored in `~/.config/djsoft/config.json`.
Default download folder: `~/Music/DJSoft/`
