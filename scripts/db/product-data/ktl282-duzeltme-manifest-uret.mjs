#!/usr/bin/env node
/**
 * KTL-282 · Düzeltme paketi manifest üreticisi. SALT OKUMA, yerel dosya: ağ yok, canlıya dokunmaz.
 * Girdi: KTL-281 ölçüm sonucu (`teknik.a`: prototip = UnoPIM, canlı farklı DOLU 16 hücre). Her hücre prototip ve UnoPIM dökümüne karşı
 * TEKRAR doğrulanır (üçü de okunur; prototip ≠ UnoPIM ise hücre pakete girmez, hata verir).
 * Kullanım: node scripts/db/product-data/ktl282-duzeltme-manifest-uret.mjs --sonuc <k281-sonuc.json> --prototip <katalog-2026-10-04.json> --unopim <unopim-dokum.json>
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dosyaOzeti } from './_kaynak-ozeti.mjs'
import { ALANLAR, ONAYLI_KIRACI, degerEsit, manifestIhlalleri } from './ktl282-duzeltme-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const argv = process.argv.slice(2)
const arg = (ad) => { const i = argv.indexOf(`--${ad}`); return i >= 0 ? argv[i + 1] : null }
const [SONUC, PROTO, UNO] = [arg('sonuc'), arg('prototip'), arg('unopim')]
if (!SONUC || !PROTO || !UNO) { console.error('Kullanım: --sonuc <k281-sonuc.json> --prototip <katalog-2026-10-04.json> --unopim <dokum.json>'); process.exit(2) }

const tip = (alan, v) => (ALANLAR[alan].tur === 'sayi' ? Number(v) : String(v))
const proto = JSON.parse(readFileSync(PROTO, 'utf8'))
const uno = new Map(JSON.parse(readFileSync(UNO, 'utf8')).map((r) => [r.sku, r.values?.common ?? {}]))
const skaler = (v) => (v && typeof v === 'object' && 'amount' in v ? v.amount : v)
const hucreler = JSON.parse(readFileSync(SONUC, 'utf8')).teknik.a
const model_teknik = []
const hata = []
for (const h of hucreler) {
  const p = proto.urun?.[h.sku]?.t?.[h.alan]
  const u = skaler(uno.get(h.sku)?.[h.alan])
  const yeni = tip(h.alan, h.proto)
  if (p === undefined || !degerEsit(tip(h.alan, p), yeni)) { hata.push(`${h.sku}.${h.alan}: prototip ${JSON.stringify(p)} ölçümle uyuşmuyor`); continue }
  if (u === undefined || !degerEsit(tip(h.alan, u), yeni)) { hata.push(`${h.sku}.${h.alan}: UnoPIM ${JSON.stringify(u)} prototipten farklı`); continue }
  model_teknik.push({
    sku: h.sku,
    alan: h.alan,
    eski: tip(h.alan, h.canli),
    deger: yeni,
    kaynak: 'prototip assets/veri/katalog-2026-10-04.json urun.t ve UnoPIM dökümü (ikisi aynı değeri taşıyor; KTL-281 sınıf a)',
    alinti: `prototip ${JSON.stringify(p)} · UnoPIM ${JSON.stringify(u)} · canlı ${JSON.stringify(h.canli)}`,
  })
}
if (hata.length) { console.error(`⛔ ${hata.length} hücre doğrulanamadı:\n  ${hata.join('\n  ')}`); process.exit(3) }
const manifest = {
  paket: 'ktl282-duzeltme',
  kart: 'KTL-282',
  kiraci: ONAYLI_KIRACI,
  kaynak: 'Venthub New prototip katalog-2026-10-04.json + UnoPIM tam dökümü (24 Aralık 2026). Yeni site ürün verisinin iki kaynağı UnoPIM ve prototiptir; ikisi aynı değeri taşıyor, canlı katalog_model.teknik farklı dolu. Kaynak PDF OKUNMADI (PDF\'ten veri çekilmez).',
  kaynak_dosyalar: [PROTO, UNO].map((yol) => ({ yol, sha256: dosyaOzeti(yol) })),
  not: 'ESKİ DEĞER KİLİDİ: yalnız canlı değer `eski` ise `deger` yazılır; canlı eski de yeni de değilse hücre "beklenmeyen"dir ve HİÇBİRİ yazılmaz. Boş hücreye yazılmaz (bu paket boş doldurmaz).',
  model_teknik,
}
const ihlal = manifestIhlalleri(manifest)
if (ihlal.length) { console.error(`⛔ MANİFEST İHLALİ:\n  ${ihlal.join('\n  ')}`); process.exit(3) }
writeFileSync(join(BURASI, 'ktl282-duzeltme-manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`)
console.log(`manifest yazıldı: ${model_teknik.length} hücre`)
