"""Download official Pokémon artwork and save compact local WebP sprites.

Run with: python scripts/build-sprites.py
"""
from concurrent.futures import ThreadPoolExecutor, as_completed
from io import BytesIO
from pathlib import Path
import time
import urllib.request

from PIL import Image

BASE = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/{}.png"
OUT = Path("sprites")
SIZE = 300


def build(entry):
    mon_id, name = entry
    dest = OUT / f"{mon_id}.webp"
    if dest.exists() and dest.stat().st_size > 1000:
        return mon_id, "cached"
    for attempt in range(3):
        try:
            req = urllib.request.Request(BASE.format(mon_id), headers={"User-Agent": "wtp-quiz-builder"})
            with urllib.request.urlopen(req, timeout=25) as res:
                raw = res.read()
            image = Image.open(BytesIO(raw)).convert("RGBA")
            image = image.resize((SIZE, SIZE), Image.LANCZOS)
            image.save(dest, "WEBP", quality=82, method=6)
            return mon_id, "ok"
        except Exception as exc:  # noqa: BLE001
            if attempt == 2:
                return mon_id, f"failed: {exc}"
            time.sleep(1 + attempt)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    import json
    import re

    text = Path("data/pokemon.js").read_text(encoding="utf8").strip()
    text = "\n".join(line for line in text.splitlines() if not line.startswith("//"))
    data = json.loads(re.sub(r"^window\.POKEMON_DATA = ", "", text.strip()).rstrip().rstrip(";"))
    entries = [(mon["id"], mon["name"]) for mon in data]
    done = 0
    failures = []
    with ThreadPoolExecutor(max_workers=20) as pool:
        futures = [pool.submit(build, e) for e in entries]
        for future in as_completed(futures):
            mon_id, status = future.result()
            done += 1
            if status.startswith("failed"):
                failures.append((mon_id, status))
            if done % 100 == 0:
                print(f"{done}/{len(entries)} processed", flush=True)
    print(f"Finished: {len(entries) - len(failures)} ok, {len(failures)} failed")
    for item in failures[:20]:
        print(" ", item)


if __name__ == "__main__":
    main()
