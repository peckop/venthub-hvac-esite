/**
 * Onay 874 (KTL-253): 12 serinin seri metni (katalog_aile.seri_kaydi, yalnız BOŞ kayda) — UnoPIM'den. SAF fonksiyonlar (ağ ve disk yok).
 * Kaynak (KTL-251 kuralları `katalog-seri-kaydi-unopim-kurallar.mjs`) + fark: bu serilerde description BAŞLIKSIZ tek paragraftır (h3 yok)
 * ya da ortak grup metnidir. Karar (OPS, 24 Aralık): paragraf `ozetMetin.metin` olur (site "Ürün hakkında"da ozetMetin'i çizer; prototipte Lineo'da aynı yer),
 * `short_description` <li> listesi `ozet[]`, "Kaynak: …" satırı `kaynak`; h3 başlıklı seri (seat) `hangisi[]` olur.
 * "(s.N)", "(p.N)" ve UnoPIM'in bazı metinlerindeki "(k.N)" sayfa atıfları atılır (kullanıcıya görünmez; sitedeki ayıklayıcı yalnız s/p tanır).
 * Her serinin metni ortak grup metnidir; ortak gruptan farklı metni olan model ISTISNA listesine yazılır ve paketten ayrı raporlanır (seri kaydı seri düzeyindedir).
 */
import { createHash } from 'node:crypto'
import { bosMu, hangisiAyir, ozetAyir } from './katalog-seri-kaydi-unopim-kurallar.mjs'

export const SERILER_874 = [
  'avens-enkelfan-ec-plug', 'avens-nimax', 'avens-nimus', 'avens-plug-fanlar',
  'danfoss-fc51', 'danfoss-fc101', 'danfoss-fc102',
  'nicotra-gebhardt-adh', 'nicotra-gebhardt-dd', 'nicotra-gebhardt-rdh',
  'seat-serisi', 'vortice-vorticent-cms-atex',
]

/**
 * Ortak grup metni, istisna modele YANLIŞ değer söylüyorsa seri pakete girmez (OPS kuralı, 24 Aralık).
 * cms-atex: ortak metin "14/5 → Bölge 1 (T4 Gb, 0,09 kW)" der; VRT-253100106XN (14/5 T2, 0,25 kW) kendi UnoPIM metninde ATEX Zone 2'dir.
 */
export const HARIC_874 = {
  'vortice-vorticent-cms-atex': 'ortak metin 14/5 modelini Bölge 1 (T4, 0,09 kW) diye anlatır; VRT-253100106XN (14/5 T2, 0,25 kW) UnoPIM metninde Zone 2: ortak metin bu modele yanlış değer söyler',
}

const VARLIK = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&nbsp;': ' ' }
const duz = (s) => s.replace(/<[^>]+>/g, '').replace(/&(?:amp|lt|gt|quot|nbsp);|&#39;/g, (m) => (m === '&#39;' ? "'" : VARLIK[m])).replace(/\s+/g, ' ').trim()
const SAYFA = String.raw`\d+(?:\s*[\u2013-]\s*\d+)?`
const ATIF = new RegExp(String.raw`\s*\((?:s|p|pp|k)\.\s*${SAYFA}(?:\s*,\s*${SAYFA})*\)`, 'g')
export const atifAyikla = (t) => t.replace(ATIF, '').replace(/\s+([.,;:])/g, '$1').trim()

/** Başlıksız description → { govde, kaynak }. h3 varsa ya da ikiden fazla paragraf varsa HATA (tahmin edilmez). */
export function govdeAyir(html) {
  if (typeof html !== 'string' || !html.trim()) return { hata: 'bos' }
  if (/<h3>/.test(html)) return { hata: 'h3 var' }
  const par = [...html.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => m[1])
  if (html.replace(/<p>[\s\S]*?<\/p>/g, '').trim()) return { hata: 'p disi icerik' }
  let kaynak = null
  const govde = []
  for (const p of par) {
    const k = /^<em>([\s\S]*?)<\/em>$/.exec(p.trim())
    if (k && /^(Kaynak|Source)\s*:/.test(duz(k[1]))) { kaynak = duz(k[1]); continue }
    govde.push(atifAyikla(duz(p)))
  }
  if (govde.length !== 1 || !govde[0]) return { hata: `govde paragraf sayisi ${govde.length}` }
  if (!kaynak) return { hata: 'kaynak satiri yok' }
  return { govde: govde[0], kaynak }
}

const iki = (tr, en) => ({ tr, en })

/**
 * Bir serinin seri_kaydi taslağı. tr/en = { short, desc } HTML. Başlıksız → ozetMetin; h3 başlıklı → hangisi (KTL-251 kuralı).
 * @returns {{ kayit: any, tur: 'ozetMetin' | 'hangisi' } | { hata: string }}
 */
export function seriMetniKur(tr, en, kisaAd) {
  const ozTr = ozetAyir(tr.short)
  const ozEn = ozetAyir(en.short)
  for (const [ad, x] of [['ozet tr', ozTr], ['ozet en', ozEn]]) if (x.hata) return { hata: `${ad}: ${x.hata}` }
  if (ozTr.ozet.length !== ozEn.ozet.length) return { hata: `ozet sayisi tr ${ozTr.ozet.length} ≠ en ${ozEn.ozet.length}` }
  const kayit = {}
  const basliksiz = !/<h3>/.test(tr.desc ?? '')
  let tur
  if (basliksiz) {
    const gTr = govdeAyir(tr.desc)
    const gEn = govdeAyir(en.desc)
    for (const [ad, x] of [['govde tr', gTr], ['govde en', gEn]]) if (x.hata) return { hata: `${ad}: ${x.hata}` }
    kayit.kaynak = iki(gTr.kaynak, gEn.kaynak)
    if (kisaAd?.tr && kisaAd?.en) kayit.kisaAd = iki(kisaAd.tr, kisaAd.en)
    kayit.ozet = ozTr.ozet.map((o, i) => ({ b: iki(o.b, ozEn.ozet[i].b), d: iki(o.d, ozEn.ozet[i].d) }))
    kayit.ozetMetin = { metin: iki(gTr.govde, gEn.govde) }
    tur = 'ozetMetin'
  } else {
    const hTr = hangisiAyir(tr.desc)
    const hEn = hangisiAyir(en.desc)
    for (const [ad, x] of [['hangisi tr', hTr], ['hangisi en', hEn]]) if (x.hata) return { hata: `${ad}: ${x.hata}` }
    if (hTr.hangisi.length !== hEn.hangisi.length) return { hata: `hangisi sayisi tr ${hTr.hangisi.length} ≠ en ${hEn.hangisi.length}` }
    if (!hTr.kaynak || !hEn.kaynak) return { hata: 'kaynak satiri yok' }
    kayit.kaynak = iki(hTr.kaynak, hEn.kaynak)
    if (kisaAd?.tr && kisaAd?.en) kayit.kisaAd = iki(kisaAd.tr, kisaAd.en)
    kayit.ozet = ozTr.ozet.map((o, i) => ({ b: iki(o.b, ozEn.ozet[i].b), d: iki(o.d, ozEn.ozet[i].d) }))
    kayit.hangisi = hTr.hangisi.map((h, i) => ({ ad: iki(h.ad, hEn.hangisi[i].ad), ne: iki(h.ne, hEn.hangisi[i].ne) }))
    tur = 'hangisi'
  }
  return { kayit, tur }
}

const enCok = (m) => [...m.entries()].sort((a, b) => b[1].length - a[1].length)[0]

/**
 * 12 serilik plan. Her alan (kısa/uzun × tr/en) için ORTAK GRUP = en çok modelde bulunan metin; ortak gruptan farklı DOLU metni olan model istisnadır.
 * @param {{ kod: string, id: string, seri_kaydi: unknown, kisa_ad_tr: string|null, kisa_ad_en: string|null, durum: string }[]} aileler
 * @param {Map<string, string[]>} uyeler aile id → SKU
 * @param {Map<string, any>} unopim sku → values
 */
export function seriMetniPlani(aileler, uyeler, unopim) {
  const hedef = []
  const dolu = []
  const belirsiz = []
  const yok = []
  const haric = []
  const dilAlan = (v, l, a) => v?.channel_locale_specific?.default?.[l]?.[a]
  for (const kod of SERILER_874) {
    const a = aileler.find((x) => x.kod === kod)
    if (HARIC_874[kod]) { haric.push({ kod, sebep: HARIC_874[kod] }); continue }
    if (!a || a.durum !== 'yayinda') { belirsiz.push({ kod, sebep: 'seri canlıda yok ya da yayında değil' }); continue }
    if (!bosMu(a.seri_kaydi)) { dolu.push(kod); continue }
    const skular = uyeler.get(a.id) ?? []
    const kume = { trS: new Map(), trD: new Map(), enS: new Map(), enD: new Map() }
    for (const s of skular) {
      const v = unopim.get(s)
      if (!v) continue
      for (const [an, l, alan] of [['trS', 'tr_TR', 'short_description'], ['trD', 'tr_TR', 'description'], ['enS', 'en_US', 'short_description'], ['enD', 'en_US', 'description']]) {
        const h = dilAlan(v, l, alan)
        if (typeof h === 'string' && h.trim()) kume[an].set(h, [...(kume[an].get(h) ?? []), s])
      }
    }
    if (Object.values(kume).some((m) => m.size === 0)) { (Object.values(kume).every((m) => m.size === 0) ? yok : belirsiz).push({ kod, sebep: 'UnoPIM metni eksik alan' }); continue }
    const ortak = Object.fromEntries(Object.entries(kume).map(([k, m]) => [k, enCok(m)]))
    const sonuc = seriMetniKur({ short: ortak.trS[0], desc: ortak.trD[0] }, { short: ortak.enS[0], desc: ortak.enD[0] }, { tr: a.kisa_ad_tr, en: a.kisa_ad_en })
    if (sonuc.hata) { belirsiz.push({ kod, sebep: sonuc.hata }); continue }
    const grup = new Set(ortak.trD[1])
    const istisna = []
    for (const [, sk] of kume.trD) if (sk !== ortak.trD[1]) istisna.push(...sk)
    for (const [, sk] of kume.enD) if (sk !== ortak.enD[1]) for (const s of sk) if (!istisna.includes(s)) istisna.push(s)
    hedef.push({
      kod, seri_kaydi: sonuc.kayit, tur: sonuc.tur, uyeSayisi: skular.length, ortakModel: ortak.trD[1].length, grupModeli: [...grup].length,
      kisaMetinli: ortak.trS[1].length, istisna: istisna.sort(), metinsiz: skular.filter((s) => !kume.trD.size || ![...kume.trD.values()].some((x) => x.includes(s))).sort(),
    })
  }
  return { hedef, dolu, belirsiz, yok, haric }
}

const sha = (s) => createHash('sha256').update(s).digest('hex')
const sirali = (v) => (Array.isArray(v) ? v.map(sirali) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sirali(v[k])])) : v)

/** Paket özeti: (kod, seri_kaydi) çiftleri kod sırasıyla + UnoPIM dökümü sha256 (KTL-251 `paketOzeti` ile aynı biçim). */
export function paketOzeti(hedef, dokumSha256) {
  const kayit = [...hedef].sort((x, y) => (x.kod < y.kod ? -1 : 1)).map((s) => [s.kod, sirali(s.seri_kaydi)])
  return sha(JSON.stringify({ dokum: dokumSha256, satirlar: kayit }))
}
