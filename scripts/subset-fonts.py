"""Split Mona12.ttf into the two WOFF2 files loaded by src/app/layout.tsx.

Every glyph is kept. Hanja, kana and emoji go to a separate file so browsers
download them only when a page uses them.

Usage: pip install fonttools brotli && python3 scripts/subset-fonts.py
"""
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "public/fonts/Mona12.ttf"
OUTPUT = ROOT / "src/app/fonts"

# Keep in sync with the unicode-range in src/app/layout.tsx.
EXTRA_RANGES = [
    (0x200D, 0x200D), (0x2E80, 0x2FFF), (0x3040, 0x312F), (0x31A0, 0xA95F),
    (0xF900, 0xFAFF), (0xFE00, 0xFE0F), (0x10000, 0x10FFFF),
]


def build(name: str, codepoints: set[int]) -> None:
    font = TTFont(SOURCE)
    options = subset.Options(layout_features=["*"])
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=codepoints)
    subsetter.subset(font)
    font.flavor = "woff2"
    target = OUTPUT / name
    font.save(target)
    print(f"{name}: {len(codepoints)} characters, {target.stat().st_size:,} bytes")


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    available = set(TTFont(SOURCE).getBestCmap())
    extra = {c for c in available if any(a <= c <= b for a, b in EXTRA_RANGES)}
    with ProcessPoolExecutor() as pool:
        jobs = [
            pool.submit(build, "mona12-main.woff2", available - extra),
            pool.submit(build, "mona12-extra.woff2", extra),
        ]
        for job in jobs:
            job.result()
