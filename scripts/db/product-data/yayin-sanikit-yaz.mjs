#!/usr/bin/env node
/**
 * OPS-ONAY-NO: 809
 * OPS-ONAY-MANIFEST-SHA256: 2931e245c846a7e60d56656d9d897c0acf5a48f009206e55741b772ba428f3ed
 * SANIKIT yayın paketi giriş betiği (KTL-206; OPS emri 22 Aralık; yalnız hazırla ve kuru koş, YAZMA). Paket SABİT `yayin-sanikit-manifest.json`dır:
 * başlıktaki OPS-ONAY-MANIFEST-SHA256 onun özetidir; manifest değişirse özet ve onay yenilenir. Tüm mantık `yayin-paketi-yaz.mjs`tedir; bu dosya yalnız
 * paketi sabitler (`--paket` verilemez) ve KENDİ iş numarasını taşır, böylece Sanikit onayı (809) CA WE D paketini (810) açamaz.
 *
 * Kullanım: node --env-file=<.env> scripts/db/product-data/yayin-sanikit-yaz.mjs --cikti <dizin> [--apply --beklenen-ozet <sha256> | --rollback <yedek.json> --beklenen-ozet <sha256>]
 * Varsayılan KURU KOŞU. Çıkış: 0 temiz · 1 yazım/doğrulama hatası · 2 girdi · 3 ön koşul ihlali.
 */
import { fileURLToPath } from 'node:url'
import { main } from './yayin-paketi-yaz.mjs'

main(process.argv.slice(2), { paket: 'sanikit', giris: fileURLToPath(import.meta.url) }).then(
  (k) => process.exit(k),
  (e) => { console.error(`HATA: ${e.message}`); process.exit(e.kod ?? 1) },
)
