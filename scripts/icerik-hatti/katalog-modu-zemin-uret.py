#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Katalog modu zemini: üretici PDF sayfasından YAZISIZ JPEG üretir (KATALOG, catalog-ingestion-standard §6.3).

Yayındaki örnek (z12) ile aynı biçim: sayfanın bütün yazısı (sözcük kutuları) kaldırılır, çizgi sanatı ve görseller kalır;
genişlik 1600 piksel, JPEG kalite 80, 4:2:0, Huffman en iyileme. Yazı, sayfanın yazı katmanında (lineo.tr.json `katman`) ayrı durur.
Görsel uydurma ya da yapay üretim yoktur: her piksel kaynak PDF'in kendi çizimidir. Deterministik: aynı PDF, aynı çıktı.

Kullanım:
  python scripts/icerik-hatti/katalog-modu-zemin-uret.py <pdf> <cikti-dizini> <sayfa> [<sayfa> ...] [--icc-kaynak <z12.jpg>]
Çıktı: <cikti-dizini>/z<sayfa>.jpg ve her dosya için sha256/bayt satırı (stdout, JSON).
"""
import hashlib
import io
import json
import sys
from pathlib import Path

import fitz  # PyMuPDF
from PIL import Image

GENISLIK = 1600
KALITE = 80


def zemin_uret(pdf: Path, sayfa: int, cikti: Path, icc: bytes | None) -> dict:
    d = fitz.open(str(pdf))
    p = d[sayfa - 1]
    for w in p.get_text("words"):
        p.add_redact_annot(fitz.Rect(w[:4]), fill=False)
    p.apply_redactions(images=fitz.PDF_REDACT_IMAGE_NONE, graphics=fitz.PDF_REDACT_LINE_ART_NONE, text=fitz.PDF_REDACT_TEXT_REMOVE)
    olcek = GENISLIK / p.rect.width
    pm = p.get_pixmap(matrix=fitz.Matrix(olcek, olcek), alpha=False)
    im = Image.open(io.BytesIO(pm.tobytes("png"))).convert("RGB")
    im.save(cikti, "JPEG", quality=KALITE, optimize=True, icc_profile=icc)
    veri = cikti.read_bytes()
    return {"sayfa": sayfa, "dosya": cikti.name, "genislik": im.size[0], "yukseklik": im.size[1], "bayt": len(veri), "sha256": hashlib.sha256(veri).hexdigest()}


def main(argv: list[str]) -> int:
    icc = None
    if "--icc-kaynak" in argv:
        i = argv.index("--icc-kaynak")
        icc = Image.open(argv[i + 1]).info.get("icc_profile")
        argv = argv[:i] + argv[i + 2:]
    if len(argv) < 3:
        print(__doc__)
        return 2
    pdf, dizin = Path(argv[0]), Path(argv[1])
    dizin.mkdir(parents=True, exist_ok=True)
    sonuc = [zemin_uret(pdf, int(s), dizin / f"z{int(s)}.jpg", icc) for s in argv[2:]]
    print(json.dumps(sonuc, ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
