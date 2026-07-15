from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageEnhance, ImageOps


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "design" / "images"
OUTPUT = ROOT / "miniprogram" / "assets" / "images"

ASSETS = {
    "hero-morning.jpg": ("generated-1784088145218.png", (796, 348), 82),
    "pork-bun-detail.jpg": ("generated-1784088223168.png", (860, 704), 84),
    "pork-bun.jpg": ("generated-1784088452010.png", (256, 256), 82),
    "preserved-vegetable-bun.jpg": ("generated-1784088449300.png", (256, 256), 82),
    "vegetable-bun.jpg": ("generated-1784088452017.png", (256, 256), 82),
    "custard-bun.jpg": ("generated-1784088447380.png", (256, 256), 82),
    "millet-congee.jpg": ("generated-1784088266265.png", (256, 256), 82),
    "soy-milk.jpg": ("generated-1784088267947.png", (256, 256), 82),
    "osmanthus-cake.jpg": ("generated-1784088277418.png", (256, 256), 82),
    "order-preview.jpg": ("generated-1784088307267.png", (256, 256), 82),
    "courier-avatar.jpg": ("generated-1784088271276.png", (160, 160), 84),
    "profile-avatar.jpg": ("generated-1784088310594.png", (160, 160), 84),
}


def prepare() -> None:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for output_name, (source_name, size, quality) in ASSETS.items():
        source_path = SOURCE / source_name
        if not source_path.exists():
            raise FileNotFoundError(source_path)
        with Image.open(source_path) as source:
            image = ImageOps.exif_transpose(source).convert("RGB")
            image = ImageOps.fit(image, size, method=Image.Resampling.LANCZOS)
            image = ImageEnhance.Sharpness(image).enhance(1.05)
            image.save(
                OUTPUT / output_name,
                format="JPEG",
                quality=quality,
                optimize=True,
                progressive=True,
                subsampling="4:2:0",
            )


if __name__ == "__main__":
    prepare()
