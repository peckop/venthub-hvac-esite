/**
 * KTL-216 · seri açıklamaları (`katalog_aile.aciklama_tr` / `aciklama_en`) kaynaksız ifade düzeltmeleri: SAF kurallar (ağ ve dosya yok; testli).
 * Mantık KTL-215 ile aynıdır (yol/eski/yeni, kilit, kanonik özet); fark: kayıt `{ aciklama_tr, aciklama_en }`, kod izin listesi ve RPC denetimi.
 */
import { geriKarar, ileriKarar, kanonik, opsUygula, ozet } from './ktl215-kurallar.mjs'

export { geriKarar, ileriKarar, kanonik, opsUygula, ozet }

export const KOLONLAR = ['aciklama_tr', 'aciklama_en']
export const AILELER = [
  'jet-serisi', 'nicotra-gebhardt-at', 'nicotra-gebhardt-adh', 'avens-plug-fanlar', 'avens-isi-geri-kazanim', 'avens-qe-b-kasa',
  'avens-hiz-anahtarlari', 'danfoss-fc51', 'avens-nimus', 'vortice-heatmaster-f400', 'vortice-vorticel-e', 'vortice-vorticel-a-e',
  'vortice-vorticel-mp', 'vortice-e-atex', 'vortice-hava-perdesi', 'vortice-vort-nordik-hvls', 'vortice-slimroof-es',
  'vortice-vort-commercial-in-line-rectangular', 'vortice-vort-qbk-sal-kc-evo', 'vortice-vort-mono', 'vortice-lineo-quiet',
  'vortice-vort-commercial-in-line-circular', 'vortice-isi-geri-kazanim', 'vortice-deumido-range', 'vortice-vort-quadro-evo',
]
const SHA = /^[0-9a-f]{64}$/

export function manifestIhlalleri(m) {
  const h = []
  if (!m || typeof m.kiraci !== 'string' || !m.kiraci) h.push('kiraci yok')
  if (!Array.isArray(m?.aileler) || !m.aileler.length) return [...h, 'aileler boş']
  const kodlar = m.aileler.map((a) => a.kod)
  if (new Set(kodlar).size !== kodlar.length) h.push('aile kodu tekrarlı')
  for (const a of m.aileler) {
    if (!AILELER.includes(a.kod)) h.push(`${a.kod}: pakete izinli aile değil`)
    if (!SHA.test(a.onceki_sha256 ?? '') || !SHA.test(a.hedef_sha256 ?? '')) h.push(`${a.kod}: özet 64 hane onaltılık olmalı`)
    if (a.onceki_sha256 === a.hedef_sha256) h.push(`${a.kod}: önceki ve hedef özet aynı`)
    if (!Array.isArray(a.ops) || !a.ops.length) { h.push(`${a.kod}: düzeltme yok`); continue }
    const yollar = a.ops.map((o) => JSON.stringify(o.yol))
    if (new Set(yollar).size !== yollar.length) h.push(`${a.kod}: aynı alana iki düzeltme`)
    a.ops.forEach((o, i) => {
      if (!Array.isArray(o.yol) || o.yol.length !== 1 || !KOLONLAR.includes(o.yol[0])) h.push(`${a.kod}[${i}]: yol yalnız aciklama_tr / aciklama_en olabilir`)
      if (typeof o.eski !== 'string' || typeof o.yeni !== 'string' || !o.yeni.trim()) h.push(`${a.kod}[${i}]: eski/yeni dolu metin olmalı`)
      if (o.eski === o.yeni) h.push(`${a.kod}[${i}]: eski ile yeni aynı`)
      if (/``|\*\*/.test(o.yeni ?? '')) h.push(`${a.kod}[${i}]: yeni metinde artık işaret var`)
      if (!o.neden) h.push(`${a.kod}[${i}]: neden (kaynak) yok`)
    })
  }
  return h
}

/** Kuru koşu raporu: yalnız aile sayısı kadar satır, hata/silme/ekleme yok, yalnız aciklama_tr/en değişir. */
export function rpcDenetle(rapor, adet) {
  const h = []
  const o = rapor.ozet ?? {}
  if (!rapor.ok || o.hata) {
    for (const s of rapor.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== adet) h.push(`satır sayısı ${o.toplam}, beklenen ${adet}`)
  if (o.sil) h.push(`${o.sil} satır siliniyor`)
  if (o.ekle) h.push(`${o.ekle} satır ekleniyor (yalnız güncelleme beklenir)`)
  for (const s of rapor.satirlar ?? []) {
    const fazla = Object.keys(s.fark ?? {}).filter((k) => !KOLONLAR.includes(k) && k !== 'kod')
    if (fazla.length) h.push(`satır ${s.sira}: hedef dışı kolon değişiyor: ${fazla.join(', ')}`)
  }
  return h
}
