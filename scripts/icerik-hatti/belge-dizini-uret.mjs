#!/usr/bin/env node
/**
 * KTL-170: yeni sitenin Belgeler sayfası için katalog dizinini nesne anahtarlı JSON olarak üretir.
 * Kaynak: prototipin assets/veri/katalog-dizini.json (42 satır, konumsal dizi; Design 2026-11-11, PDF envanteri 11-20). Dosya özetle sabit.
 * Çıktı sözleşmesi (Ürün, 22 Aralık 2026): dizi içinde nesneler
 *   { aile, ad, marka, sayfaSayisi, diller[], seriler[], kapak, katmanli, pdf, mb, baski, durum, dosyaAdi }
 *   kapak ve pdf R2 anahtarıdır (medya.venthub.com.tr/<anahtar>); pdf yoksa null (kart "Belge iste" yazar).
 * Alan seçimleri: sayfaSayisi = PDF'in sayfa sayısı (prototipte Belgeler sayfasında gösterilen r[10]); r[3] (ailenin katalogdaki bölüm
 * sayfası) ve r[11] (tek dil; r[4] ile aynı bilgi) ikinci kez gelmemesi için çıkarıldı. Hiçbir adres uydurulmaz: anahtar kaynakta yoksa null.
 * Ağa ve depoya yazmaz; yalnız çıktı dosyasını yazar. Kullanım:
 *   node scripts/icerik-hatti/belge-dizini-uret.mjs --kaynak <katalog-dizini.json> --cikti <dosya.json>
 */
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const KAYNAK_OZET = '6bf3ee096fdd163770cf22663bc51b5e931588c1c3b7fa68f96a6d283d3f30a4'
export const DURUMLAR = ['guncel', 'kontrol-edilmedi', 'eski']
export const MARKALAR = ['Vortice', 'SEAT', 'AVenS', 'Nicotra Gebhardt', 'Danfoss', 'Casals', 'Flexiva']

const bos = (v) => v === undefined || v === null || v === ''

/** Konumsal satır → nesne. */
export function satirNesnesi(r) {
  const [aile, ad, marka, , diller, seriler, kapak, katmanli, pdf, mb, sayfa, , baski, durum, dosya] = r
  return {
    aile, ad, marka,
    sayfaSayisi: bos(sayfa) ? null : sayfa,
    diller: diller ?? [],
    seriler: seriler ?? [],
    kapak: bos(kapak) ? null : kapak,
    katmanli: katmanli === true,
    pdf: bos(pdf) ? null : pdf,
    mb: bos(mb) ? null : mb,
    baski: bos(baski) ? null : baski,
    durum,
    dosyaAdi: bos(dosya) ? null : dosya,
  }
}

/** Tutarsızlık listesi (boşsa temiz): kimlik tekilliği, marka, durum, anahtar biçimi, anahtar ↔ dosya adı, kapak biçimi. */
export function denetle(satirlar) {
  const h = []
  const gorulen = new Set()
  for (const s of satirlar) {
    if (!s.aile || gorulen.has(s.aile)) h.push(`${s.aile}: aile boş ya da yinelenen`)
    gorulen.add(s.aile)
    if (!s.ad) h.push(`${s.aile}: ad boş`)
    if (!MARKALAR.includes(s.marka)) h.push(`${s.aile}: marka katalogda yok (${s.marka})`)
    if (!DURUMLAR.includes(s.durum)) h.push(`${s.aile}: durum geçersiz (${s.durum})`)
    if (!s.kapak || !/^katalog\/[a-z0-9-]+\/[A-Za-z0-9_.-]+\.(jpg|png|webp)$/.test(s.kapak)) h.push(`${s.aile}: kapak anahtarı biçimi (${s.kapak})`)
    if (s.pdf !== null) {
      if (!/^katalog\/[a-z0-9-]+\/[^/]+\.pdf$/i.test(s.pdf)) h.push(`${s.aile}: pdf anahtarı biçimi (${s.pdf})`)
      else if (s.pdf.split('/').pop() !== s.dosyaAdi) h.push(`${s.aile}: pdf anahtarı dosya adıyla uyuşmuyor`)
      if (s.pdf.split('/')[1] !== s.marka.toLowerCase().replace(/\s+/g, '-')) h.push(`${s.aile}: pdf anahtarındaki marka (${s.pdf.split('/')[1]}) ≠ ${s.marka}`)
    }
  }
  return h
}

export function uret(ham, ozet = createHash('sha256').update(ham).digest('hex')) {
  if (ozet !== KAYNAK_OZET) throw new Error(`katalog-dizini.json özeti uyuşmuyor (${ozet.slice(0, 12)} ≠ ${KAYNAK_OZET.slice(0, 12)}); prototipin dosyası değil`)
  const satirlar = JSON.parse(ham.toString('utf8')).kataloglar.map(satirNesnesi)
  const hata = denetle(satirlar)
  if (hata.length) throw new Error(`dizin tutarsız:\n  ${hata.join('\n  ')}`)
  return satirlar
}

function main() {
  const a = process.argv.slice(2)
  const al = (ad) => { const i = a.indexOf(`--${ad}`); return i >= 0 ? a[i + 1] : undefined }
  const kaynak = al('kaynak')
  const cikti = al('cikti')
  if (!kaynak || !cikti) throw new Error('Kullanım: --kaynak <katalog-dizini.json> --cikti <dosya.json>')
  const satirlar = uret(readFileSync(kaynak))
  writeFileSync(cikti, `${JSON.stringify(satirlar, null, 2)}\n`)
  console.log(`${satirlar.length} satır yazıldı → ${cikti} · pdf anahtarı olan ${satirlar.filter((s) => s.pdf).length}, olmayan ${satirlar.filter((s) => !s.pdf).length}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { main() } catch (e) { console.error(e.message); process.exit(1) }
}
