"""Read every supplied Word reference and render review sheets without editing originals."""
from collections import Counter
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile
import json
import pymupdf

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / ".agents/outputs/word-reference-review"
NS = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
W = "{%s}" % NS["w"]
reports = []

def text(element):
    return " ".join(node.text or "" for node in element.findall(".//w:t", NS)).strip()

for index, source in enumerate(sorted((ROOT / "attached_assets").glob("SOMIREN_*.docx")), 1):
    with ZipFile(source) as archive:
        document = ET.fromstring(archive.read("word/document.xml"))
        paragraphs = document.findall(".//w:body/w:p", NS)
        headings = []
        styles = Counter()
        for paragraph in paragraphs:
            style = paragraph.find("w:pPr/w:pStyle", NS)
            style_id = style.get(W + "val", "Normal") if style is not None else "Normal"
            styles[style_id] += 1
            if "heading" in style_id.lower() or "titre" in style_id.lower():
                headings.append(text(paragraph))
        tables = document.findall(".//w:tbl", NS)
        table_heads = [
            [text(cell)[:120] for cell in table.findall("w:tr", NS)[0].findall("w:tc", NS)]
            for table in tables if table.findall("w:tr", NS)
        ]
        header_footer = {}
        for name in archive.namelist():
            if name.startswith(("word/header", "word/footer")) and name.endswith(".xml"):
                header_footer[Path(name).stem] = text(ET.fromstring(archive.read(name)))
        page_size = document.find(".//w:sectPr/w:pgSz", NS)
        report = {
            "number": index,
            "file": source.name,
            "size_bytes": source.stat().st_size,
            "page_twips": {key.split("}")[-1]: value for key, value in page_size.attrib.items()} if page_size is not None else {},
            "styles": dict(styles),
            "headings": headings,
            "table_count": len(tables),
            "table_first_rows": table_heads,
            "header_footer": header_footer,
            "embedded_images": sum(name.startswith("word/media/") for name in archive.namelist()),
        }
    pdf_path = OUTPUT / "pdf" / (source.stem + ".pdf")
    pdf = pymupdf.open(pdf_path)
    report["rendered_pages"] = len(pdf)
    toc_page = next((i for i, page in enumerate(pdf) if "Sommaire" in page.get_text()), None)
    selected = list(dict.fromkeys([0, toc_page if toc_page is not None else min(1, len(pdf)-1),
                                   min((toc_page or 0)+1, len(pdf)-1), len(pdf)-1]))
    if len(selected) < min(4, len(pdf)):
        for candidate in range(len(pdf)):
            if candidate not in selected:
                selected.append(candidate)
            if len(selected) == min(4, len(pdf)):
                break
    report["detailed_review_pages"] = [page+1 for page in selected]
    canvas = pymupdf.open()
    sheet = canvas.new_page(width=1240, height=1660)
    for tile, page_index in enumerate(selected):
        x, y = (tile % 2) * 620, (tile // 2) * 830
        sheet.insert_text((x+14, y+18), f"Document {index} - page {page_index+1}/{len(pdf)}", fontsize=11)
        pix = pdf[page_index].get_pixmap(matrix=pymupdf.Matrix(1, 1), alpha=False)
        sheet.insert_image(pymupdf.Rect(x+8, y+28, x+612, y+818), pixmap=pix, keep_proportion=True)
    image = OUTPUT / f"document-{index:02d}.png"
    sheet.get_pixmap(alpha=False).save(image)
    report["review_image"] = str(image.relative_to(ROOT))
    # Include all remaining pages in a separate overview to inspect page distribution.
    overview = pymupdf.open()
    overview_sheet = overview.new_page(width=1200, height=((len(pdf)+3)//4)*420)
    for page_index, page in enumerate(pdf):
        x, y = (page_index % 4)*300, (page_index//4)*420
        overview_sheet.insert_text((x+8, y+14), f"p. {page_index+1}", fontsize=9)
        pix = page.get_pixmap(matrix=pymupdf.Matrix(.5, .5), alpha=False)
        overview_sheet.insert_image(pymupdf.Rect(x+4,y+20,x+296,y+415),pixmap=pix,keep_proportion=True)
    overview_sheet.get_pixmap(alpha=False).save(OUTPUT / f"document-{index:02d}-all-pages.png")
    reports.append(report)
    print(json.dumps(report, ensure_ascii=False))

(OUTPUT / "structure-review.json").write_text(json.dumps(reports, ensure_ascii=False, indent=2))
