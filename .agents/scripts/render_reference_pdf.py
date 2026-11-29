from pathlib import Path
import json
import sys

import pymupdf

source = Path(sys.argv[1])
output_dir = Path(sys.argv[2])
output_dir.mkdir(parents=True, exist_ok=True)
document = pymupdf.open(source)
page_summaries = []

for index, page in enumerate(document[: min(2, len(document))]):
    image_path = output_dir / f"reference-page-{index + 1}.png"
    page.get_pixmap(matrix=pymupdf.Matrix(1.5, 1.5), alpha=False).save(image_path)
    page_summaries.append({
        "page": index + 1,
        "widthPoints": round(page.rect.width),
        "heightPoints": round(page.rect.height),
        "embeddedImages": len(page.get_images(full=True)),
        "renderedTo": str(image_path),
    })

print(json.dumps({
    "pageCount": len(document),
    "metadataTitlePresent": bool(document.metadata.get("title")),
    "renderedPages": page_summaries,
}, ensure_ascii=False))
