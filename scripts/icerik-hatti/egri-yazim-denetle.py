#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""EGRI YAZIM DENETLEYICISI (KTL-137, salt okuma) — teknik-duzelt.py ile yazilan pq_curve degisikliginin ardindan.

KULLANIM: python -X utf8 -I egri-yazim-denetle.py --duzeltme <duzeltme-114.json> --yedek <teknik-duzelt-yedek-*.json>

Denetler (hepsi canlidan okunur, hicbir sey yazilmaz):
1. HEDEF: her SKU'da canlidaki pq_curve ve pq_curve_kaynak `degistir` degeriyle birebir.
2. HEDEF DISI ALAN: technical_specs'te pq_curve ve pq_curve_kaynak DISINDAKI her anahtar yedektekiyle birebir.
3. SATIR: yedekteki id ve tenant_id degismemis; SKU baska satira kaymamis.
4. SAYI: her egri 16 noktaya yakin (>=8), debi artan.
Cikis: 0 temiz · 1 KIRMIZI.
"""
import argparse
import json
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import _veri  # noqa: E402

HEDEF_ALANLAR = {"pq_curve", "pq_curve_kaynak"}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--duzeltme", required=True)
    ap.add_argument("--yedek", required=True)
    a = ap.parse_args()
    d = json.loads(Path(a.duzeltme).read_text(encoding="utf-8"))["skus"]
    yedek = {u["sku"]: u for u in json.loads(Path(a.yedek).read_text(encoding="utf-8"))}
    U, h = _veri.baglan()
    canli = defaultdict(list)
    for u in _veri.tumunu_cek(U, h, "products?select=id,sku,tenant_id,technical_specs,updated_at", "products"):
        canli[u.get("sku")].append(u)
    kirmizi = []
    for sku, v in d.items():
        satir = canli.get(sku, [])
        if len(satir) != 1 or sku not in yedek:
            kirmizi.append(f"{sku}: canlida {len(satir)} satir / yedekte {'var' if sku in yedek else 'yok'}")
            continue
        c, y = satir[0], yedek[sku]
        if c["id"] != y["id"] or c["tenant_id"] != y["tenant_id"]:
            kirmizi.append(f"{sku}: id/tenant degismis")
        for alan, deger in v["degistir"].items():
            if c["technical_specs"].get(alan) != deger:
                kirmizi.append(f"{sku}: {alan} hedefle esit degil")
        for alan in v.get("sil", []):
            if alan in c["technical_specs"]:
                kirmizi.append(f"{sku}: {alan} silinmemis")
        diger_c = {k: x for k, x in c["technical_specs"].items() if k not in HEDEF_ALANLAR}
        diger_y = {k: x for k, x in y["technical_specs"].items() if k not in HEDEF_ALANLAR}
        if diger_c != diger_y:
            fark = sorted(k for k in set(diger_c) | set(diger_y) if diger_c.get(k) != diger_y.get(k))
            kirmizi.append(f"{sku}: HEDEF DISI ALAN degismis: {fark}")
        try:
            noktalar = json.loads(c["technical_specs"]["pq_curve"])
            if len(noktalar) < 8 or any(b[0] <= a_[0] for a_, b in zip(noktalar, noktalar[1:])):
                kirmizi.append(f"{sku}: egri nokta sayisi/siralama bozuk ({len(noktalar)})")
        except Exception as e:  # noqa: BLE001
            kirmizi.append(f"{sku}: egri okunamadi: {e}")
    print(f"DENETIM: {len(d)} urun · KIRMIZI {len(kirmizi)}")
    for k in kirmizi[:40]:
        print("  ✗", k)
    return 1 if kirmizi else 0


if __name__ == "__main__":
    sys.exit(main())
