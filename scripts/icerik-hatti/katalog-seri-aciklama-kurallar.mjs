/**
 * KTL-251: seri açıklaması (katalog_aile.aciklama_tr/en) — UnoPIM'den sitenin boş serilerine aktarım kuralları.
 * SAF fonksiyonlar (ağ yok, DB yok); koşucu `katalog-seri-aciklama.mjs`, testi `__tests__/katalog-seri-aciklama.test.ts`.
 *
 * Kaynak sırası (sahip kararı, 23 Aralık 2026): boş alanda önce UnoPIM; orada yoksa prototip; ikisinde de varsa ve farklıysa
 * YAZILMAZ (çakışma listesi); ikisinde de yoksa "iki kaynakta da yok" listesi (iş açılmaz). PDF/baskı bu işte kaynak DEĞİLDİR.
 *
 * UnoPIM'de seri metni, serinin TÜM modellerinde aynı `description` (channel_locale_specific.default.<dil>.description) olarak durur;
 * biçim: <h3>başlık</h3><p>gövde (s.N)</p> … <p><em>Kaynak: …</em></p>. Sitenin seri açıklaması düz metindir (sayfada metin olarak
 * çizilir), dolu 52 serinin hiçbirinde etiket, sayfa atfı ya da "Kaynak:" satırı yoktur; bu yüzden dönüşüm: etiketler kalkar, başlık
 * "Başlık: gövde" olur, sayfa atıfları kalkar (sitedeki `sayfa-atfi.ts` ile aynı kalıp), kaynak paragrafı metne GİRMEZ (pakette
 * ayrı sütun olarak taşınır).
 */
import { createHash } from 'node:crypto'

/** apps/site/lib/katalog/sayfa/sayfa-atfi.ts ile aynı kalıp: "(s.10)", "(p.10)", "(s.28, 37)", "(s.10–12)". */
const SAYFA = String.raw`\d+(?:\s*[\u2013-]\s*\d+)?`
const ATIF = new RegExp(String.raw`\s*\((?:s|p|pp)\.\s*${SAYFA}(?:\s*,\s*${SAYFA})*\)`, 'g')

const VARLIK = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' }
const varlikCoz = (s) => s.replace(/&(?:amp|lt|gt|quot|nbsp|#39);/g, (m) => VARLIK[m])
const bosluk = (s) => s.replace(/\s+/g, ' ').trim()

/**
 * UnoPIM seri metnini düz metne çevirir.
 * @returns {{ metin: string, kaynak: string | null } | { hata: string }}
 */
export function htmlMetne(html) {
  if (typeof html !== 'string' || !html.trim()) return { hata: 'bos' }
  const parcalar = []
  let kaynak = null
  let bekleyenBaslik = null
  const re = /<h3>([\s\S]*?)<\/h3>|<p>([\s\S]*?)<\/p>/g
  let son = 0
  let m
  while ((m = re.exec(html)) !== null) {
    if (html.slice(son, m.index).trim()) return { hata: `blok dışı içerik: ${html.slice(son, m.index).trim().slice(0, 40)}` }
    son = re.lastIndex
    if (m[1] !== undefined) {
      if (bekleyenBaslik !== null) parcalar.push(`${bekleyenBaslik}.`)
      bekleyenBaslik = bosluk(varlikCoz(m[1].replace(/<[^>]+>/g, '')))
      continue
    }
    const k = /^<em>\s*(?:Kaynak|Source)\s*:\s*([\s\S]*?)<\/em>$/.exec(m[2].trim())
    if (k) { kaynak = bosluk(varlikCoz(k[1])); continue }
    if (/<(?!\/?(?:em|strong|b|i)\b)[a-z]/i.test(m[2])) return { hata: `beklenmeyen etiket: ${m[2].slice(0, 40)}` }
    const govde = bosluk(varlikCoz(m[2].replace(/<[^>]+>/g, '')).replace(ATIF, ''))
    if (!govde) continue
    parcalar.push(bekleyenBaslik !== null ? `${bekleyenBaslik}: ${govde}` : govde)
    bekleyenBaslik = null
  }
  if (html.slice(son).trim()) return { hata: `blok dışı içerik: ${html.slice(son).trim().slice(0, 40)}` }
  if (bekleyenBaslik !== null) parcalar.push(`${bekleyenBaslik}.`)
  const metin = parcalar.join(' ').replace(ATIF, '').trim()
  if (metin.length < 20) return { hata: 'metin çok kısa' }
  if (/[<>]/.test(metin)) return { hata: 'etiket kalıntısı' }
  return { metin, kaynak }
}

export const bosMu = (v) => v === null || v === undefined || String(v).trim() === ''

/**
 * Bir serinin UnoPIM metni: üyelerin dildeki metinleri (dönüşümden önce) TEK değer olmalı; birden çok farklı metin ya da hiç yoksa belirsiz.
 * @param {string[]} skular serinin yayındaki model SKU'ları
 * @param {Map<string, any>} unopim sku → values
 */
export function seriMetniUnopim(skular, unopim, dilKodu) {
  const metinler = new Map()
  let var_ = 0
  for (const s of skular) {
    const v = unopim.get(s)
    if (!v) continue
    var_++
    const h = v.channel_locale_specific?.default?.[dilKodu]?.description
    if (typeof h === 'string' && h.trim()) metinler.set(h, [...(metinler.get(h) ?? []), s])
  }
  if (metinler.size === 0) return { durum: 'yok', unopimdeUye: var_ }
  if (metinler.size > 1) return { durum: 'coklu', sayi: metinler.size, unopimdeUye: var_ }
  const [html, ornek] = [...metinler.entries()][0]
  return { durum: 'tek', html, ornekSku: ornek[0], uyeSayisi: ornek.length, unopimdeUye: var_ }
}

/**
 * Hedef, çakışma ve "iki kaynakta da yok" listeleri.
 * @param {{ kod: string, id: string, aciklama_tr: string|null, aciklama_en: string|null, durum: string }[]} aileler
 * @param {Map<string, string[]>} uyeler aile id → SKU listesi
 * @param {Map<string, any>} unopim sku → values
 * @param {(kod: string) => { tr?: string, en?: string } | null} [prototip] ikinci kaynak: prototipin `ac`/`ace` değerleri
 */
export function seriAciklamaPlani(aileler, uyeler, unopim, prototip = () => null) {
  const hedef = []
  const catisma = []
  const ikisindeYok = []
  const belirsiz = []
  const kismen = []
  for (const a of aileler) {
    if (a.durum !== 'yayinda') continue
    const skular = uyeler.get(a.id) ?? []
    const trDolu = !bosMu(a.aciklama_tr)
    const enDolu = !bosMu(a.aciklama_en)
    const t = seriMetniUnopim(skular, unopim, 'tr_TR')
    const e = seriMetniUnopim(skular, unopim, 'en_US')
    const donus = (x) => (x.durum === 'tek' ? htmlMetne(x.html) : null)
    const tr = donus(t)
    const en = donus(e)
    if (trDolu || enDolu) {
      if (trDolu && enDolu) {
        // dolu: ÜSTÜNE YAZILMAZ; UnoPIM'le farkı çakışma listesine (karar verilmez)
        if (tr && en && !tr.hata && !en.hata && (tr.metin !== a.aciklama_tr || en.metin !== a.aciklama_en)) {
          catisma.push({ kod: a.kod, canli_tr: a.aciklama_tr, unopim_tr: tr.metin, canli_en: a.aciklama_en, unopim_en: en.metin, ornekSku: t.ornekSku })
        }
      } else kismen.push({ kod: a.kod, tr_dolu: trDolu, en_dolu: enDolu })
      continue
    }
    if (tr && !tr.hata && en && !en.hata) {
      hedef.push({ kod: a.kod, aciklama_tr: tr.metin, aciklama_en: en.metin, kaynak_tr: tr.kaynak, kaynak_en: en.kaynak, ornekSku: t.ornekSku, uyeSayisi: t.uyeSayisi, skuSayisi: skular.length })
      continue
    }
    if (t.durum === 'yok' && e.durum === 'yok') {
      const p = prototip(a.kod)
      if (p?.tr && p?.en) hedef.push({ kod: a.kod, aciklama_tr: p.tr, aciklama_en: p.en, kaynak_tr: 'prototip', kaynak_en: 'prototip', ornekSku: null, uyeSayisi: 0, skuSayisi: skular.length })
      else ikisindeYok.push({ kod: a.kod })
      continue
    }
    belirsiz.push({ kod: a.kod, tr: t.durum === 'tek' ? (tr?.hata ?? 'tamam') : t.durum, en: e.durum === 'tek' ? (en?.hata ?? 'tamam') : e.durum })
  }
  return { hedef, catisma, ikisindeYok, belirsiz, kismen }
}

const sha = (s) => createHash('sha256').update(s).digest('hex')

/** Onaylanan paketin parmak izi: (kod, tr, en) üçlüleri kod sırasıyla + UnoPIM dökümünün sha256'sı. */
export function paketOzeti(hedef, dokumSha256) {
  const kayit = [...hedef].sort((x, y) => (x.kod < y.kod ? -1 : 1)).map((s) => [s.kod, s.aciklama_tr, s.aciklama_en])
  return sha(JSON.stringify({ dokum: dokumSha256, satirlar: kayit }))
}
