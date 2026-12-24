/**
 * KTL-251: seri kaydı (katalog_aile.seri_kaydi) — UnoPIM'den siteye aktarım kuralları. SAF fonksiyonlar (ağ yok, DB yok);
 * koşucu `katalog-seri-kaydi-unopim.mjs`, testi `__tests__/katalog-seri-kaydi-unopim.test.ts`.
 *
 * UnoPIM'de seri kaydı, serinin TÜM modellerinde aynı iki alan olarak durur (channel_locale_specific.default.<dil>):
 *   short_description = <ul><li>Etiket: değer</li>…</ul>   → seri_kaydi.ozet[]  = { b: {tr,en}, d: {tr,en} }  (ilk ": " ayırır)
 *   description       = <h3>ad</h3><p>ne (s.N)</p>… <p><em>Kaynak: …</em></p>
 *                                                           → seri_kaydi.hangisi[] = { ad: {tr,en}, ne: {tr,en} }; "(s.N)" atılır;
 *                                                             Kaynak paragrafı → seri_kaydi.kaynak = {tr,en} ("Kaynak:" / "Source:" ÖNEKİYLE)
 * `kisaAd` serinin `katalog_aile.kisa_ad_tr/en` değeridir (dolu iki kayıttaki kural). bloklar/sss/kullanim/olcuCizimi iki kaynakta da
 * yoksa YAZILMAZ (uydurulmaz). Dolu `seri_kaydi`ya dokunulmaz. Sınama: dolu iki kayıtta (circular, Lineo Quiet) dönüşümün `ozet`,
 * `hangisi` ve `kaynak` çıktısı kayıtla BİREBİR olmalıdır (sabit test).
 */
import { createHash } from 'node:crypto'

const VARLIK = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' }
const varlikCoz = (s) => s.replace(/&(?:amp|lt|gt|quot|nbsp|#39);/g, (m) => VARLIK[m])
const duz = (s) => varlikCoz(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim()

/** apps/site/lib/katalog/sayfa/sayfa-atfi.ts ile aynı kalıp: "(s.10)", "(p.10)", "(s.28, 37)", "(s.10–12)". */
const SAYFA = String.raw`\d+(?:\s*[\u2013-]\s*\d+)?`
const ATIF = new RegExp(String.raw`\s*\((?:s|p|pp)\.\s*${SAYFA}(?:\s*,\s*${SAYFA})*\)`, 'g')

/** short_description → [{ b, d }]. Madde ": " içermiyorsa HATA (tahmin edilmez). */
export function ozetAyir(html) {
  if (typeof html !== 'string' || !html.trim()) return { hata: 'bos' }
  const m = /^\s*<ul>([\s\S]*)<\/ul>\s*$/.exec(html)
  if (!m) return { hata: 'ul degil' }
  const maddeler = [...m[1].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((x) => duz(x[1]))
  if (!maddeler.length) return { hata: 'madde yok' }
  if (m[1].replace(/<li>[\s\S]*?<\/li>/g, '').trim()) return { hata: 'li disi icerik' }
  const ozet = []
  for (const t of maddeler) {
    const i = t.indexOf(': ')
    if (i <= 0 || i + 2 >= t.length) return { hata: `madde ayrilamadi: ${t.slice(0, 40)}` }
    ozet.push({ b: t.slice(0, i), d: t.slice(i + 2) })
  }
  return { ozet }
}

/** description → { hangisi: [{ ad, ne }], kaynak }. h3 gövdesiz ya da p başlıksız ise HATA. */
export function hangisiAyir(html) {
  if (typeof html !== 'string' || !html.trim()) return { hata: 'bos' }
  const hangisi = []
  let kaynak = null
  let ad = null
  let son = 0
  const re = /<h3>([\s\S]*?)<\/h3>|<p>([\s\S]*?)<\/p>/g
  let m
  while ((m = re.exec(html)) !== null) {
    if (html.slice(son, m.index).trim()) return { hata: `blok disi icerik: ${html.slice(son, m.index).trim().slice(0, 40)}` }
    son = re.lastIndex
    if (m[1] !== undefined) {
      if (ad !== null) return { hata: `govdesiz baslik: ${ad.slice(0, 40)}` }
      ad = duz(m[1])
      continue
    }
    const k = /^<em>([\s\S]*?)<\/em>$/.exec(m[2].trim())
    if (k && /^(Kaynak|Source)\s*:/.test(duz(k[1]))) { kaynak = duz(k[1]); continue }
    if (ad === null) return { hata: `basliksiz govde: ${duz(m[2]).slice(0, 40)}` }
    const ne = duz(m[2]).replace(ATIF, '').trim()
    if (!ne) return { hata: `bos govde: ${ad.slice(0, 40)}` }
    hangisi.push({ ad, ne })
    ad = null
  }
  if (html.slice(son).trim()) return { hata: `blok disi icerik: ${html.slice(son).trim().slice(0, 40)}` }
  if (ad !== null) return { hata: `govdesiz baslik: ${ad.slice(0, 40)}` }
  if (!hangisi.length) return { hata: 'bolum yok' }
  return { hangisi, kaynak }
}

const iki = (tr, en) => ({ tr, en })

/**
 * Bir serinin seri_kaydi taslağı. `tr`/`en` = { short, desc } HTML. TR ve EN aynı sıra ve sayıda eşleşmelidir; değilse { hata }.
 * kisaAd yalnız aile kısa adı iki dilde de dolu ise yazılır (aksi hâlde anahtar hiç konmaz; uydurulmaz).
 */
export function seriKaydiKur(tr, en, kisaAd) {
  const ozTr = ozetAyir(tr.short)
  const ozEn = ozetAyir(en.short)
  const hgTr = hangisiAyir(tr.desc)
  const hgEn = hangisiAyir(en.desc)
  for (const [ad, x] of [['ozet tr', ozTr], ['ozet en', ozEn], ['hangisi tr', hgTr], ['hangisi en', hgEn]]) if (x.hata) return { hata: `${ad}: ${x.hata}` }
  if (ozTr.ozet.length !== ozEn.ozet.length) return { hata: `ozet sayisi tr ${ozTr.ozet.length} ≠ en ${ozEn.ozet.length}` }
  if (hgTr.hangisi.length !== hgEn.hangisi.length) return { hata: `hangisi sayisi tr ${hgTr.hangisi.length} ≠ en ${hgEn.hangisi.length}` }
  const kayit = {}
  if (hgTr.kaynak && hgEn.kaynak) kayit.kaynak = iki(hgTr.kaynak, hgEn.kaynak)
  else return { hata: 'kaynak satiri yok' }
  if (kisaAd?.tr && kisaAd?.en) kayit.kisaAd = iki(kisaAd.tr, kisaAd.en)
  kayit.ozet = ozTr.ozet.map((o, i) => ({ b: iki(o.b, ozEn.ozet[i].b), d: iki(o.d, ozEn.ozet[i].d) }))
  kayit.hangisi = hgTr.hangisi.map((h, i) => ({ ad: iki(h.ad, hgEn.hangisi[i].ad), ne: iki(h.ne, hgEn.hangisi[i].ne) }))
  return { kayit }
}

export const bosMu = (v) => v === null || v === undefined || (typeof v === 'object' && Object.keys(v).length === 0) || String(v).trim() === ''

/**
 * Hedef, çakışma ve liste ayrımı.
 * @param {{ kod: string, id: string, seri_kaydi: unknown, kisa_ad_tr: string|null, kisa_ad_en: string|null, durum: string }[]} aileler
 * @param {Map<string, string[]>} uyeler aile id → SKU
 * @param {Map<string, any>} unopim sku → values
 */
export function seriKaydiPlani(aileler, uyeler, unopim) {
  const hedef = []
  const dolu = []
  const cokMetinli = []
  const belirsiz = []
  const yok = []
  const dilAlan = (v, l, a) => v?.channel_locale_specific?.default?.[l]?.[a]
  for (const a of aileler) {
    if (a.durum !== 'yayinda') continue
    if (!bosMu(a.seri_kaydi)) { dolu.push(a.kod); continue }
    const skular = uyeler.get(a.id) ?? []
    const kume = { trS: new Map(), trD: new Map(), enS: new Map(), enD: new Map() }
    for (const s of skular) {
      const v = unopim.get(s)
      if (!v) continue
      for (const [anahtar, l, alan] of [['trS', 'tr_TR', 'short_description'], ['trD', 'tr_TR', 'description'], ['enS', 'en_US', 'short_description'], ['enD', 'en_US', 'description']]) {
        const h = dilAlan(v, l, alan)
        if (typeof h === 'string' && h.trim()) kume[anahtar].set(h, [...(kume[anahtar].get(h) ?? []), s])
      }
    }
    const say = Object.fromEntries(Object.entries(kume).map(([k, m]) => [k, m.size]))
    if (Object.values(say).every((n) => n === 0)) { yok.push({ kod: a.kod }); continue }
    if (Object.values(say).some((n) => n > 1)) { cokMetinli.push({ kod: a.kod, ...say, uye: skular.length }); continue }
    if (Object.values(say).some((n) => n === 0)) { belirsiz.push({ kod: a.kod, sebep: `eksik alan ${JSON.stringify(say)}` }); continue }
    const al = (m) => [...m.keys()][0]
    const sonuc = seriKaydiKur({ short: al(kume.trS), desc: al(kume.trD) }, { short: al(kume.enS), desc: al(kume.enD) }, { tr: a.kisa_ad_tr, en: a.kisa_ad_en })
    if (sonuc.hata) { belirsiz.push({ kod: a.kod, sebep: sonuc.hata }); continue }
    hedef.push({ kod: a.kod, seri_kaydi: sonuc.kayit, ornekSku: [...kume.trD.values()][0][0], uyeSayisi: [...kume.trD.values()][0].length, skuSayisi: skular.length })
  }
  return { hedef, dolu, cokMetinli, belirsiz, yok }
}

const sha = (s) => createHash('sha256').update(s).digest('hex')
const sirali = (v) => (Array.isArray(v) ? v.map(sirali) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sirali(v[k])])) : v)

/** Onaylanan paketin parmak izi: (kod, seri_kaydi) çiftleri kod sırasıyla, anahtar sıralı + UnoPIM dökümünün sha256'sı. */
export function paketOzeti(hedef, dokumSha256) {
  const kayit = [...hedef].sort((x, y) => (x.kod < y.kod ? -1 : 1)).map((s) => [s.kod, sirali(s.seri_kaydi)])
  return sha(JSON.stringify({ dokum: dokumSha256, satirlar: kayit }))
}
