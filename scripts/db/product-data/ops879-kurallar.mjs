/**
 * KTL-260: seri kaydı (katalog_aile.seri_kaydi) — prototip içeriğinden (Venthub New seri-kaydi-*.json) YALNIZ BOŞ anahtarları ekleme kuralları.
 * SAF fonksiyonlar (ağ yok, DB yok, disk yok); koşucu `ops879-yaz.mjs`, testi `__tests__/ops879-paketi.test.ts`.
 *
 * Kurallar:
 *  - Yalnız İZİNLİ anahtarlar eklenir (bloklar, sss, hangisi, ozet, kaynak, kisaAd). İç notlar (kullanimNot, kullanimBicim, _durum, veri) ve
 *    bu işin kapsamı dışındaki anahtarlar (olcuCizimi, kullanim, modeller, katalogSayfa, kisa, ayrilma) HİÇ yazılmaz.
 *  - Canlıda DOLU olan anahtara dokunulmaz (prototipten farklı olsa da; fark rapora yazılır, karar sahibindedir).
 *  - kisaAd yalnız katalog_aile.kisa_ad_tr/en kolonları BOŞ ise eklenir (site önce kolona bakar; kolon doluyken kayıttaki kisaAd fazlalıktır).
 *  - Doğruluk kapısından (KTL-260 madde 4) çıkan seri ya da anahtar HARİÇ dosyasından okunur ve eklenmez.
 *  - Eşleme tahminsizdir: dosyadaki anahtarın kendisi canlı kodsa o; değilse YALNIZ tek anahtarlı dosyada dizin anahtarı canlı kodsa o; başka bağ yok.
 *  - RPC kolonun tamamını değiştirir (birleştirme yok): yazılan değer = canlıdaki mevcut anahtarlar AYNEN + eklenen anahtarlar.
 */
import { createHash } from 'node:crypto'

export const IZINLI = ['kaynak', 'kisaAd', 'ozet', 'hangisi', 'bloklar', 'sss']
export const IC_NOT = ['kullanimNot', 'kullanimBicim', '_durum', 'veri']

const sha = (s) => createHash('sha256').update(s).digest('hex')
const sirali = (v) => (Array.isArray(v) ? v.map(sirali) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sirali(v[k])])) : v)
/** `kaynakSayfa` prototipte hangisi öğesine eklenen ek alan; karşılaştırmada yok sayılır. */
const sade = (v) => (Array.isArray(v) ? v.map(sade) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'kaynakSayfa').map(([k, x]) => [k, sade(x)])) : v)
export const ayniMi = (a, b) => JSON.stringify(sirali(sade(a))) === JSON.stringify(sirali(sade(b)))
export const bosMu = (v) => v === null || v === undefined || (Array.isArray(v) && v.length === 0) || (typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0) || (typeof v === 'string' && v.trim() === '')

/**
 * Dizin + dosya içerikleri → { kod, dosya, anahtar, kayit } listesi ve bağlanamayanlar.
 * @param {Record<string, string>} dizin dizin anahtarı → dosya adı (`_kaynak` hariç)
 * @param {Map<string, { dosya: string, kayit: Record<string, unknown> }>} dosyaKayit dosya anahtarı → içerik
 * @param {Set<string>} kodlar canlıda yayındaki aile kodları
 */
export function baglama(dizin, dosyaKayit, kodlar) {
  const dizinDosyadan = new Map()
  for (const [dk, dosya] of Object.entries(dizin)) if (dk !== '_kaynak') dizinDosyadan.set(dosya, [...(dizinDosyadan.get(dosya) ?? []), dk])
  const bagli = []
  const baglanamayan = []
  for (const [k, v] of dosyaKayit) {
    const dk = dizinDosyadan.get(v.dosya) ?? []
    const tek = [...dosyaKayit.values()].filter((x) => x.dosya === v.dosya).length === 1
    const kod = kodlar.has(k) ? k : tek ? (dk.find((x) => kodlar.has(x)) ?? null) : null
    if (kod) bagli.push({ kod, dosya: v.dosya, anahtar: k, kayit: v.kayit })
    else baglanamayan.push({ dosya: v.dosya, anahtar: k })
  }
  const cift = bagli.filter((b, i) => bagli.findIndex((x) => x.kod === b.kod) !== i).map((b) => b.kod)
  return { bagli, baglanamayan, cift }
}

const YOL = /^(bloklar|sss|ozet|hangisi)\[(\d+)\](?:\.ogeler\[(\d+)\])?$/
/**
 * Öğe düzeyinde eleme: yol = `bloklar[i].ogeler[j]` (blok kalır, yalnız o öğe düşer; blok boşalırsa blok düşer), `bloklar[i]` (blok), `sss[i]`, `ozet[i]`, `hangisi[i]`.
 * İndeksler sha-sabit kaynak dosyadaki sıradır. @returns {{ deger: unknown, cikarilan: number, bulunamayan: string[] }}
 */
export function ogeCikar(anahtar, deger, yollar) {
  const bulunamayan = []
  const tam = new Set()
  const alt = new Map()
  for (const y of yollar) {
    const m = YOL.exec(y)
    if (!m) { bulunamayan.push(y); continue }
    if (m[1] !== anahtar) continue
    const i = Number(m[2])
    const gecerli = Array.isArray(deger) && i < deger.length && (m[3] === undefined || (Array.isArray(deger[i]?.ogeler) && Number(m[3]) < deger[i].ogeler.length))
    if (!gecerli) { bulunamayan.push(y); continue }
    if (m[3] === undefined) tam.add(i)
    else alt.set(i, new Set([...(alt.get(i) ?? []), Number(m[3])]))
  }
  if (!Array.isArray(deger)) return { deger, cikarilan: 0, bulunamayan }
  let cikarilan = 0
  const out = []
  deger.forEach((x, i) => {
    if (tam.has(i)) { cikarilan++; return }
    const a = alt.get(i)
    if (a) {
      const kalan = x.ogeler.filter((_, j) => !a.has(j))
      cikarilan += a.size
      if (kalan.length) out.push({ ...x, ogeler: kalan })
      return
    }
    out.push(x)
  })
  return { deger: out, cikarilan, bulunamayan }
}

/**
 * Plan: her bağlı seri için eklenecek anahtarlar; dolu ama farklı anahtarlar ayrı listelenir.
 * @param {{ kod: string, seri_kaydi: unknown, kisa_ad_tr: string|null, kisa_ad_en: string|null, durum: string }[]} aileler
 * @param {{ kod: string, kayit: Record<string, unknown> }[]} bagli
 * @param {{ seri?: Record<string, string[] | '*' | { anahtar?: string[], oge?: string[] }> }} haric doğruluk kapısı: seri → '*' (tüm seri), anahtar listesi
 *   ya da { anahtar: [...], oge: ['bloklar[0].ogeler[1]', 'sss[0]', 'ozet[3]', 'hangisi[1]', ...] } (yalnız adı geçen öğe çıkar, kalanı yazılır; yol kaynakta yoksa HATA)
 */
export function eklemePlani(aileler, bagli, haric = {}) {
  const hedef = []
  const farkli = []
  const atlanan = []
  const haricSeri = haric.seri ?? {}
  const canliMap = new Map(aileler.filter((a) => a.durum === 'yayinda').map((a) => [a.kod, a]))
  for (const b of bagli) {
    const a = canliMap.get(b.kod)
    if (!a) continue
    const canli = a.seri_kaydi && typeof a.seri_kaydi === 'object' ? a.seri_kaydi : {}
    const hh = haricSeri[b.kod]
    const h = hh && typeof hh === 'object' && !Array.isArray(hh) ? (hh.anahtar ?? []) : hh
    const nesne = hh && typeof hh === 'object' && !Array.isArray(hh) ? hh : {}
    const eklenen = {}
    const kolonKisa = Boolean(a.kisa_ad_tr?.trim() && a.kisa_ad_en?.trim())
    for (const k of IZINLI) {
      const p = b.kayit[k]
      if (bosMu(p)) continue
      if (!bosMu(canli[k])) {
        if (!ayniMi(canli[k], p)) farkli.push({ kod: b.kod, anahtar: k })
        continue
      }
      if (h === '*' || (Array.isArray(h) && h.includes(k))) { atlanan.push({ kod: b.kod, anahtar: k, sebep: 'doğruluk kapısı' }); continue }
      if (k === 'kisaAd' && kolonKisa) { atlanan.push({ kod: b.kod, anahtar: k, sebep: 'kisa_ad kolonu dolu' }); continue }
      const c = ogeCikar(k, p, nesne.oge ?? [])
      if (c.bulunamayan.length) throw new Error(`${b.kod}: hariç yolu kaynakta yok: ${c.bulunamayan.join(', ')}`)
      if (bosMu(c.deger)) { atlanan.push({ kod: b.kod, anahtar: k, sebep: 'doğruluk kapısı (tüm öğeler çıktı)', cikarilan: c.cikarilan }); continue }
      if (c.cikarilan) atlanan.push({ kod: b.kod, anahtar: k, sebep: `doğruluk kapısı (${c.cikarilan} öğe çıkarıldı)`, cikarilan: c.cikarilan })
      eklenen[k] = c.deger
    }
    const eklenenAnahtar = Object.keys(eklenen)
    if (!eklenenAnahtar.length) continue
    hedef.push({ kod: b.kod, seri_kaydi: { ...canli, ...eklenen }, eklenen: eklenenAnahtar.sort(), eski: a.seri_kaydi ?? null })
  }
  return { hedef, farkli, atlanan }
}

/**
 * Onaylanan paketin parmak izi: kaynak dizin özeti + hariç dosyası özeti + (kod, eklenen anahtarlar, eklenen DEĞERLER) üçlüleri kod sırasıyla.
 * Yalnız bu paketin ekleyeceklerini kapsar: canlıdaki öteki anahtarlar (başka paketlerin yazdıkları) özeti DEĞİŞTİRMEZ (KTL-265).
 * Bir anahtarı başka paket önceden doldurduysa o anahtar artık "eklenen" sayılmaz; özet bu yüzden yenilenir.
 */
export function paketOzeti(hedef, kaynakSha256, haricSha256) {
  const satir = [...hedef].sort((x, y) => (x.kod < y.kod ? -1 : 1)).map((s) => {
    const anahtarlar = [...(s.eklenen ?? [])].sort()
    return [s.kod, anahtarlar, anahtarlar.map((k) => sirali(s.seri_kaydi?.[k] ?? null))]
  })
  return sha(JSON.stringify({ kaynak: kaynakSha256, haric: haricSha256, satirlar: satir }))
}

/** Kaynak dizinin parmak izi: dosya adı + içerik özetleri (ad sırasıyla). */
export function dizinOzeti(dosyalar) {
  return sha(JSON.stringify([...dosyalar].sort((x, y) => (x.ad < y.ad ? -1 : 1)).map((d) => [d.ad, sha(d.bayt)])))
}

/**
 * Geri alma yedeği denetimi: başlık üçlüsü ayrı (ortak kurallar); burada satırlar: yedekteki her kod onaylı paketten, çift yok,
 * eski değer = yazılan değerden eklenen anahtarlar çıkarılmış hâl (yani mevcut anahtarlar aynen korunmuş, yedek elle oynanmamış).
 * @returns {string[]}
 */
export function yedekSatirlariniDenetle(yedek) {
  const h = []
  const yazilan = Array.isArray(yedek?.yazilan) ? yedek.yazilan : []
  const satirlar = Array.isArray(yedek?.satirlar) ? yedek.satirlar : []
  if (!yazilan.length) return ['yedekte yazılan (onaylı) paket yok']
  if (!satirlar.length) return ['yedekte satır yok']
  const onayli = new Map(yazilan.map((s) => [s.kod, s]))
  const gorulen = new Set()
  for (const s of satirlar) {
    const y = onayli.get(s.kod)
    if (!y) { h.push(`${s.kod}: onaylı pakette yok`); continue }
    if (gorulen.has(s.kod)) h.push(`${s.kod}: yedekte iki kez`)
    gorulen.add(s.kod)
    const beklenen = Object.fromEntries(Object.entries(y.seri_kaydi ?? {}).filter(([k]) => !(y.eklenen ?? []).includes(k)))
    if (!ayniMi(s.seri_kaydi ?? {}, beklenen) && !(bosMu(s.seri_kaydi) && bosMu(beklenen))) h.push(`${s.kod}: yedekteki eski değer, yazılan değerden eklenen anahtarlar çıkarılmış hâl değil (yedek değiştirilmiş)`)
    if (!(y.eklenen ?? []).length) h.push(`${s.kod}: eklenen anahtar listesi boş`)
  }
  for (const k of onayli.keys()) if (!gorulen.has(k)) h.push(`${k}: onaylı pakette var, yedekte yok`)
  return h
}
