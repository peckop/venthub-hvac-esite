#!/usr/bin/env node
/**
 * OPS-ONAY-NO: 810
 * OPS-ONAY-MANIFEST-SHA256: 70eb751ba8f2caf0278dcc308d591b5eddd33c2756940fcb61f1f4a84aa77c2d
 * CA WE D yayın paketi giriş betiği (KTL-207; OPS emri 22 Aralık; yalnız hazırla ve kuru koş, YAZMA). Paket SABİT `yayin-ca-we-d-manifest.json`dır:
 * başlıktaki OPS-ONAY-MANIFEST-SHA256 onun özetidir; manifest değişirse özet ve onay yenilenir. Tüm mantık `yayin-paketi-yaz.mjs`tedir; bu dosya yalnız
 * paketi sabitler (`--paket` verilemez) ve KENDİ iş numarasını taşır, böylece CA WE D onayı (810) Sanikit paketini (809) açamaz.
 * Seri görseli medyada yüklenmeden yazım kod 3 ile durur (yükleme Recep onayında, manifest `yuklenecekGorseller`).
 *
 * Kullanım: node --env-file=<.env> scripts/db/product-data/yayin-ca-we-d-yaz.mjs --cikti <dizin> [--apply --beklenen-ozet <sha256> | --rollback <yedek.json> --beklenen-ozet <sha256>]
 * Varsayılan KURU KOŞU. Çıkış: 0 temiz · 1 yazım/doğrulama hatası · 2 girdi · 3 ön koşul ihlali.
 */
import { fileURLToPath } from 'node:url'
import { main } from './yayin-paketi-yaz.mjs'

main(process.argv.slice(2), { paket: 'ca-we-d', giris: fileURLToPath(import.meta.url) }).then(
  (k) => process.exit(k),
  (e) => { console.error(`HATA: ${e.message}`); process.exit(e.kod ?? 1) },
)
