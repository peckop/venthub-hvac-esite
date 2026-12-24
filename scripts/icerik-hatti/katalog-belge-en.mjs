#!/usr/bin/env node
/**
 * KTL-223 (OPS emri 23 Aralık): İngilizce seri sayfalarında ölçü çizimi kaynak satırı Türkçe çıkıyor ("Vortice LINEO kataloğu (193047, Mayıs 2026) · p.35")
 * ve bazı serilerin `sayfa` alanında müşteriye gösterilmemesi gereken iç çalışma notu var ("Tur 50 (f-VRP53b…", "10 Kasım: … karışmıştı").
 * Canlıda `katalog_aile.olcu_cizimi.kaynak` yalnız `{belge, sayfa}` (tek dil); okuyucu (apps/site/lib/katalog/sayfa/olcu-cizimi.ts) yalnız "p." önekini çeviriyor.
 * Bu paket 22 serinin `olcu_cizimi.kaynak` nesnesinde üç şey yapar; `olcu_cizimi`nin geri kalanı ve yeni kolon/migration YOK (olcu_cizimi jsonb; DB yalnız nesne ve ≤ 64 KB denetler):
 *   1) `belge_en` ekler (20 seri: belge adı Türkçe sözcük taşıyanlar);
 *   2) `sayfa_en` ekler (9 seri: sayfa alanında müşteriye bilgi veren Türkçe açıklama var; yalnız rakamlı sayfa alanlarına dokunulmaz);
 *   3) `sayfa` TR metninden yalnız iç çalışma notunu çıkarır (3 seri: jet-serisi, seat-serisi, storm-serisi; müşteriye bilgi veren açıklama KALIR).
 * Okuyucu `belge_en`/`sayfa_en`i EN sayfada, yoksa `belge`/`sayfa`yı alır (Ürün'ün ayrı küçük PR'ı; alanlar okunmazsa görünür bir şey değişmez).
 *
 * Kaynak: prototip `assets/icerik/olcu-cizimi-dizin.json` (`seri.<kod>.olcu.kaynak.{tr,en}`). Kurallar:
 *   - belge: prototipte EN belge adı var ve Türkçe sözcük yok → aynen (14 seri); lineo-es: prototipin EN'i Türkçe → kardeş seri lineo-quiet kalıbıyla; prototipte kaynak yok
 *     (Nicotra x4, VORTICENT CMS ATEX) → yalnız tür sözcüğü Türkçe: "kataloğu" → "catalogue", "teknik föyü" → "data sheet", tarih 11.03.2026 → 11 Mar 2026;
 *   - sayfa_en: prototip EN sayfa metni varsa aynen (mpc-ed-f400); prototip EN açıklamayı atıyorsa ("p.21") açıklama kısa ve aynen çevrilir, atılmaz (OPS kararı);
 *   - sayfa TR temizliği: yalnız iç not parçası (tarihli düzeltme cümlesi, "Tur N (f-V…)" harf yeniden adlandırma notu) çıkar; sayfa rakamları ve açıklama aynı kalır.
 *
 * OPS-ONAY-NO: 823
 * OPS-ONAY-MANIFEST-SHA256: b4eb6026dfdd3926e9335e561346b38b1f7588c19b338e6adae4b23afa076d1d
 *
 * Tek yazım yolu `katalog_yukle` RPC'sidir (p_tablo katalog_aile, P kolonu olcu_cizimi; migration 20261222070000). Varsayılan KURU KOŞU.
 * Yazım: `--yaz --beklenen-ozet <sha256> --kaynak-dizin <prototip icerik dizini>` + `_ops-onay.mjs` onayı (yalnız OPS penceresinde, Recep "yaz" dedikten sonra).
 * Geri alma: `--geri-al <yedek.json> --yaz --beklenen-ozet <sha256>` (yedek yalnız bu 22 serinin önceki `olcu_cizimi` değerini taşır). Geri alma kilidi: canlı değer
 * ya yedeğin aynısı (zaten geri alınmış) ya da yedeğe paket uygulanmış hâli olmalı; arada başka biri olcu_cizimi'yi değiştirdiyse HİÇBİRİ yazılmaz.
 * Önceki değer kilidi (ileri yazım): seri yayında değilse, `kaynak.belge`/`sayfa` beklenen metin değilse ya da `belge_en`/`sayfa_en` başka bir değerle doluysa HİÇBİRİ yazılmaz.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/katalog-belge-en.mjs --kiraci <uuid> --cikti <dizin> [--kaynak-dizin <dizin>] [--yaz --beklenen-ozet <sha256>] [--geri-al <yedek.json>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from '../db/product-data/_ops-onay.mjs'
import { jsonbEsit } from './jsonb-esit.mjs'
import { raporDenetle } from './katalog-vitrin-alanlari.mjs'

export const TABLO = 'katalog_aile'
export const KOLON = 'olcu_cizimi'
export const DOSYA = 'olcu-cizimi-dizin.json'
export const DOSYA_OZET = 'a1c38246c475789b726afe3745c903bb0b57d7638398c0b50d153b60b3270c0c'
/** Prototipin kendi EN'i yanlış olan seri (Türkçe sözcüklü); EN kardeş seri kalıbıyla yazılır. */
export const DUZELTME = ['vortice-lineo-es']

export const sha = (s) => createHash('sha256').update(s).digest('hex')

const SEAT_TR = '10, 12, 14, 16, 18, 24, 26, 28, 30, 32, 36, 38 (boy başına tek ölçü satırı; SEAT 25+ devire göre iki satır).'
const SEAT_EN = '10, 12, 14, 16, 18, 24, 26, 28, 30, 32, 36, 38 (one dimension row per size; SEAT 25+ has two rows by speed).'
const AYNI_BOY_EN = (s) => `${s} (versions of the same size use the same dimension row)`

/**
 * Onaylanan paket. Her satır: kod; belge = [canlıdaki Türkçe belge adı, eklenecek `belge_en`] (yoksa null);
 * sayfa = { tr: yazılacak/kalacak TR sayfa metni, en: eklenecek `sayfa_en`, onceSha: TR metin değişiyorsa canlıdaki ESKİ metnin sha256'sı (değişmiyorsa null), kaynak }.
 * Başlıktaki OPS-ONAY-MANIFEST-SHA256 bunun özetidir.
 */
export const PAKET = [
  { kod: 'vortice-hri-dh', belge: ['Vortice MEV - Heat Recovery kataloğu (188510)', 'MEV catalogue (188510)'], sayfa: null },
  { kod: 'vortice-lineo-es', belge: ['Vortice LINEO kataloğu (193047, Mayıs 2026)', 'Vortice LINEO catalogue (193047, May 2026)'], sayfa: null },
  { kod: 'nicotra-gebhardt-adh', belge: ['Nicotra Gebhardt ADH kataloğu (479)', 'Nicotra Gebhardt ADH catalogue (479)'], sayfa: null },
  { kod: 'jet-serisi', belge: ['SEAT Ventilation broşürü (Kasım 2024)', 'SEAT Ventilation brochure (Nov 2024)'], sayfa: { tr: SEAT_TR, en: SEAT_EN, onceSha: '30cd8638bf8cb9efdf9fd4f6dd49ceeb5f18a600c0d4c8894ce246195fd97c37', kaynak: 'ceviri' } },
  { kod: 'nicotra-gebhardt-rdh', belge: ['Nicotra Gebhardt RDH kataloğu (481)', 'Nicotra Gebhardt RDH catalogue (481)'], sayfa: null },
  { kod: 'avens-enkelfan-ec-plug', belge: ['Casals plug fan kataloğu', 'Casals plug fan catalogue'], sayfa: null },
  { kod: 'seat-serisi', belge: ['SEAT Ventilation broşürü (Kasım 2024)', 'SEAT Ventilation brochure (Nov 2024)'], sayfa: { tr: SEAT_TR, en: SEAT_EN, onceSha: '3fc137e7d8e6d7f5f6a25a07a1fd315af8a6038f13d465ca0fd2cf87fa7cb256', kaynak: 'ceviri' } },
  { kod: 'vortice-punto-evo-flexo', belge: ['Katalog', 'Catalogue'], sayfa: null },
  { kod: 'avens-plug-fanlar', belge: ['Casals plug fan kataloğu', 'Casals plug fan catalogue'], sayfa: null },
  { kod: 'vortice-qbk-he-comfort', belge: ['Katalog', 'Catalogue'], sayfa: { tr: '21 (aynı boydaki sürümler aynı ölçü satırından)', en: AYNI_BOY_EN('21'), onceSha: null, kaynak: 'ceviri' } },
  { kod: 'vortice-vort-industrial-ventilation-roof', belge: ['Vortice TIRACAMINO TC 10 M teknik föyü', 'Vortice TIRACAMINO TC 10 M data sheet'], sayfa: null },
  { kod: 'nicotra-gebhardt-at', belge: ['Nicotra Gebhardt AT kataloğu (480)', 'Nicotra Gebhardt AT catalogue (480)'], sayfa: null },
  { kod: 'nicotra-gebhardt-dd', belge: ['Nicotra Gebhardt DD kataloğu (493)', 'Nicotra Gebhardt DD catalogue (493)'], sayfa: null },
  { kod: 'vortice-vort-quadro-evo', belge: ['Vortice QUADRO Evo kataloğu (179649)', 'Vortice QUADRO Evo catalogue (179649)'], sayfa: null },
  { kod: 'vortice-ca-we-d', belge: ['Katalog', 'Catalogue'], sayfa: null },
  { kod: 'vortice-lineo-quiet', belge: ['Vortice LINEO kataloğu (Mayıs 2026)', 'Vortice LINEO catalogue (May 2026)'], sayfa: { tr: '19, 20 (T sürümleri temel modelle aynı)', en: '19, 20 (T versions are the same as the base model)', onceSha: null, kaynak: 'ceviri' } },
  { kod: 'vortice-vorticent-cms-atex', belge: ['Vortice VORTICENT CMS ATEX 12/5 teknik föyü (11.03.2026)', 'Vortice VORTICENT CMS ATEX 12/5 data sheet (11 Mar 2026)'], sayfa: null },
  { kod: 'storm-serisi', belge: ['SEAT Ventilation broşürü (Kasım 2024)', 'SEAT Ventilation brochure (Nov 2024)'], sayfa: { tr: SEAT_TR, en: SEAT_EN, onceSha: 'f03cb392deb12015293c7411be27c9fac8312509b9b890fe67b1254aa72fed95', kaynak: 'ceviri' } },
  { kod: 'vortice-vort-quadro-i', belge: ['Katalog', 'Catalogue'], sayfa: { tr: '91 (aynı boydaki sürümler aynı ölçü satırından)', en: AYNI_BOY_EN('91'), onceSha: null, kaynak: 'ceviri' } },
  { kod: 'vortice-vort-quadro', belge: ['Katalog', 'Catalogue'], sayfa: { tr: '85 (aynı boydaki sürümler aynı ölçü satırından)', en: AYNI_BOY_EN('85'), onceSha: null, kaynak: 'ceviri' } },
  // Belge adı zaten İngilizce/numaralı; yalnız sayfa açıklaması Türkçe:
  { kod: 'vortice-mpc-ed-f400', belge: null, sayfa: { tr: '81 (uzun gövde), s.82 (kısa gövde SC)', en: '81 (long casing), p.82 (short casing SC)', onceSha: null, kaynak: 'prototip' } },
  { kod: 'vortice-vario-i', belge: null, sayfa: { tr: '51 (cam/duvar montaj ölçüsü)', en: '51 (glass/wall mounting dimension)', onceSha: null, kaynak: 'ceviri' } },
]
export const ozet = () => createHash('sha256').update(JSON.stringify(PAKET)).digest('hex')

const TR_SOZCUK = /[ğüşıöçĞÜŞİÖÇ]|\b(kataloğu|katalog|broşürü|broşür|föyü|föy|teknik|Mayıs|Kasım|Ocak|Şubat|Mart|Nisan|Haziran|Temmuz|Ağustos|Eylül|Ekim|Aralık|gövde|sürümler|sürümleri|boydaki|ölçü|satırı|satırından|devire|göre|iki|tek|boy|başına|temel|modelle|aynı|cam|duvar|montaj|ölçüsü|uzun|kısa)\b/i
export const trliMi = (s) => TR_SOZCUK.test(s)
/** İç çalışma notu deseni: tarihli düzeltme cümlesi, "Tur N (f-V…)" notu, okuma/düzeltme günlüğü. */
export const IC_NOT = /\bTur \d|f-V|VRP|\bVE-\d|karışmıştı|baştan okundu|\d{1,2} (Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık):/i

/** "<belge> · p.35" ya da "<belge> · s.35" → belge kısmı; sayfa öneki yoksa metnin tamamı. */
const belgeKismi = (m) => (typeof m === 'string' ? m.replace(/\s*·\s*(?:s\.|p\.).*$/, '').trim() || null : null)
/** "<belge> · p.35 (açıklama)" → "35 (açıklama)"; önek yoksa null. */
const sayfaKismi = (m) => { const x = typeof m === 'string' ? /·\s*(?:s\.|p\.)(.*)$/.exec(m) : null; return x ? x[1].trim() : null }
const sayfaSayilari = (s) => String(s).split('(')[0].trim()

/**
 * Paket iç tutarlılığı ve prototip denetimi. Prototip dosyası özetle sabittir.
 * belge: EN adı Türkçe sözcük taşımaz; prototipte EN varsa aynen (DUZELTME dışında); yoksa kalıp çevirisi.
 * sayfa: yeni TR metin iç not taşımaz ve eski metin onun üstüne eklenmiş iç nottan ibarettir (onceSha ile sabit); EN sayfa rakamları TR ile aynı, Türkçe sözcük taşımaz;
 * kaynak 'prototip' ise prototipin EN sayfa metni aynen.
 */
export function kaynakDenetle(dizin, oku = (yol) => readFileSync(yol)) {
  const icerik = oku(join(dizin, DOSYA))
  if (createHash('sha256').update(icerik).digest('hex') !== DOSYA_OZET) throw new Error(`${DOSYA}: özet uyuşmuyor; prototipin bu paketi kuran dosyası değil`)
  const veri = JSON.parse(icerik.toString('utf8'))
  const seri = veri.seri ?? veri
  const h = []
  for (const { kod, belge, sayfa } of PAKET) {
    // Prototipte ölçü kaynağı olmayan seriler (Nicotra x4, VORTICENT CMS ATEX): EN yok sayılır, kalıp kuralı uygulanır.
    const p = seri[kod]?.olcu?.kaynak ?? {}
    if (belge) {
      const [tr, en] = belge
      if (trliMi(en)) h.push(`${kod}: önerilen EN belge adı Türkçe sözcük taşıyor (${en})`)
      const pTr = belgeKismi(p.tr)
      if (pTr !== null && pTr !== tr) h.push(`${kod}: prototipin TR belge adı "${pTr}", pakette "${tr}"`)
      const pEn = belgeKismi(p.en)
      if (pEn && !trliMi(pEn)) {
        if (pEn !== en) h.push(`${kod}: prototipin EN belge adı "${pEn}", pakette "${en}"`)
      } else if (DUZELTME.includes(kod)) {
        if (!pEn || !trliMi(pEn)) h.push(`${kod}: düzeltme beklenen seride prototip EN artık Türkçe değil; paket gözden geçirilmeli`)
        if (en !== 'Vortice LINEO catalogue (193047, May 2026)') h.push(`${kod}: lineo-es EN kalıbı beklenenden farklı: ${en}`)
      } else if (!pEn) {
        const kalip = tr.replace('kataloğu', 'catalogue').replace('teknik föyü', 'data sheet').replace('11.03.2026', '11 Mar 2026')
        if (kalip !== en) h.push(`${kod}: prototipte EN yok; kalıp çevirisi "${kalip}" olmalı, pakette "${en}"`)
      } else {
        h.push(`${kod}: prototip EN Türkçe sözcüklü ve düzeltme listesinde değil (${pEn})`)
      }
    }
    if (sayfa) {
      const pTrSayfa = sayfaKismi(p.tr)
      if (pTrSayfa !== null && sayfa.onceSha === null && pTrSayfa !== sayfa.tr) h.push(`${kod}: prototipin TR sayfa metni "${pTrSayfa}", pakette "${sayfa.tr}"`)
      if (pTrSayfa !== null && sayfa.onceSha !== null && sha(pTrSayfa) !== sayfa.onceSha) h.push(`${kod}: prototipin TR sayfa metni canlıdaki eski metinle aynı değil`)
      if (IC_NOT.test(sayfa.tr)) h.push(`${kod}: yeni TR sayfa metni hâlâ iç not deseni taşıyor`)
      if (trliMi(sayfa.en)) h.push(`${kod}: sayfa_en Türkçe sözcük taşıyor (${sayfa.en})`)
      if (sayfaSayilari(sayfa.en) !== sayfaSayilari(sayfa.tr)) h.push(`${kod}: sayfa_en sayfa rakamları TR ile aynı değil`)
      const pEnSayfa = sayfaKismi(p.en)
      if (sayfa.kaynak === 'prototip') {
        if (pEnSayfa !== sayfa.en) h.push(`${kod}: prototipin EN sayfa metni "${pEnSayfa}", pakette "${sayfa.en}"`)
      } else if (pEnSayfa !== null && sayfaSayilari(pEnSayfa) !== sayfaSayilari(sayfa.en)) {
        h.push(`${kod}: prototipin EN sayfa rakamları "${sayfaSayilari(pEnSayfa)}", pakette "${sayfaSayilari(sayfa.en)}"`)
      }
    }
  }
  return h
}

/** Hedef nesne: `belge_en` belge'nin, `sayfa_en` sayfa'nın hemen ardına eklenir; TR sayfa temizliği varsa sayfa değişir; başka hiçbir alan değişmez. */
export function hedefNesne(o, spec) {
  const { belge_en: _be, sayfa_en: _se, ...kalan } = o.kaynak
  const yeni = {}
  for (const [a, d] of Object.entries(kalan)) {
    yeni[a] = a === 'sayfa' && spec.sayfa ? spec.sayfa.tr : d
    if (a === 'belge' && spec.belge) yeni.belge_en = spec.belge[1]
    if (a === 'sayfa' && spec.sayfa) yeni.sayfa_en = spec.sayfa.en
  }
  return { ...o, kaynak: yeni }
}

/**
 * Önceki değer kilidi. Hiçbiri yazılmaz eğer: seri canlıda yok ya da yayında değil; olcu_cizimi nesne değil; kaynak.belge beklenen Türkçe metin değil;
 * kaynak.sayfa beklenen (eski ya da zaten temizlenmiş) metin değil; kaynak.belge_en / sayfa_en boş olmayıp hedefle aynı da değil.
 * Kısmen yazılmış hâl (bazı seriler hedefte) kabul edilir.
 */
export function kilit(aileler) {
  const h = []
  for (const spec of PAKET) {
    const { kod, belge, sayfa } = spec
    const a = aileler.filter((s) => s.kod === kod)
    if (a.length !== 1) { h.push(`${kod}: canlıda ${a.length} satır (tam 1 beklenir)`); continue }
    if (a[0].durum !== 'yayinda') h.push(`${kod}: seri durumu ${a[0].durum}, yayında olmalı`)
    const o = a[0][KOLON]
    if (!o || typeof o !== 'object' || Array.isArray(o)) { h.push(`${kod}: olcu_cizimi nesne değil`); continue }
    const kay = o.kaynak
    if (!kay || typeof kay !== 'object') { h.push(`${kod}: olcu_cizimi.kaynak yok`); continue }
    if (belge) {
      if (kay.belge !== belge[0]) h.push(`${kod}: kaynak.belge "${kay.belge}", beklenen "${belge[0]}" (değer değişmiş, yazılmaz)`)
      if (kay.belge_en !== undefined && kay.belge_en !== belge[1]) h.push(`${kod}: kaynak.belge_en zaten "${kay.belge_en}" (hedef "${belge[1]}" değil; yazılmaz)`)
    } else if (kay.belge_en !== undefined) h.push(`${kod}: kaynak.belge_en pakette yok ama canlıda dolu ("${kay.belge_en}")`)
    if (sayfa) {
      const eskiMi = sayfa.onceSha !== null && typeof kay.sayfa === 'string' && sha(kay.sayfa) === sayfa.onceSha
      if (kay.sayfa !== sayfa.tr && !eskiMi) h.push(`${kod}: kaynak.sayfa beklenen metin değil (değer değişmiş, yazılmaz)`)
      if (kay.sayfa_en !== undefined && kay.sayfa_en !== sayfa.en) h.push(`${kod}: kaynak.sayfa_en zaten "${kay.sayfa_en}" (hedef "${sayfa.en}" değil; yazılmaz)`)
    } else if (kay.sayfa_en !== undefined) h.push(`${kod}: kaynak.sayfa_en pakette yok ama canlıda dolu`)
  }
  return h
}

/** RPC'ye giden satırlar: yalnız iş anahtarı (kod) ve olcu_cizimi. Geri almada olcu_cizimi yedekteki önceki değerdir. */
export function hedefSatirlar(aileler, yedek = undefined) {
  return PAKET.map((spec) => {
    const a = aileler.find((s) => s.kod === spec.kod)
    const olcu = yedek ? yedek.satirlar.find((s) => s.kod === spec.kod).olcu_cizimi : hedefNesne(a[KOLON], spec)
    return { kod: spec.kod, [KOLON]: olcu }
  })
}

/** Yalnız canlıda hedeften farklı olan satırlar yazılır (tamamlanan satır yeniden yazılmaz, yedeği ezilmez). */
export function yazilacaklar(hedefler, aileler) {
  return hedefler.filter((x) => !jsonbEsit(aileler.find((s) => s.kod === x.kod)[KOLON], x[KOLON]))
}

/**
 * Geri alma kilidi: her seride canlı değer ya yedeğin aynısı (zaten geri alınmış) ya da yedeğe paketin uygulanmış hâli olmalı.
 * Arada başka biri olcu_cizimi'ni değiştirdiyse (ör. bir yayın paketi) geri alma o değişikliği ezmesin diye HİÇBİRİ yazılmaz.
 */
export function geriAlmaKilidi(aileler, yedek) {
  const h = []
  for (const spec of PAKET) {
    const y = yedek.satirlar.find((s) => s.kod === spec.kod)
    const canli = aileler.find((s) => s.kod === spec.kod)?.[KOLON]
    if (!y || canli === undefined) { h.push(`${spec.kod}: yedekte ya da canlıda yok`); continue }
    if (!jsonbEsit(canli, y[KOLON]) && !jsonbEsit(canli, hedefNesne(y[KOLON], spec))) {
      h.push(`${spec.kod}: canlı olcu_cizimi ne yedek ne de yedek+paket (paketten sonra başka biri değiştirmiş; geri alma yazılmaz)`)
    }
  }
  return h
}

/** Yedek yalnız bu serilerin önceki olcu_cizimi değerini taşır; başka seri, başka kolon ya da belge_en/sayfa_en taşıyan değer yedeği reddedilir. */
export function yedekDenetle(yedek, kiraci) {
  const h = []
  if (yedek.is !== 'ktl223' || yedek.kiraci !== kiraci) h.push('yedek dosyası bu iş ya da kiracı için değil')
  const s = yedek.satirlar ?? []
  const beklenen = PAKET.map((p) => p.kod).sort().join()
  const var_ = s.map((x) => x.kod).sort().join()
  if (var_ !== beklenen) h.push(`yedek serileri paketin ${PAKET.length} serisiyle aynı değil`)
  for (const x of s) {
    const p = PAKET.find((q) => q.kod === x.kod)
    if (!p) continue
    if (Object.keys(x).sort().join() !== 'kod,olcu_cizimi') h.push(`${x.kod}: yedek satırında kod ve olcu_cizimi dışında kolon var`)
    const kay = x.olcu_cizimi?.kaynak
    if (p.belge && (!kay || kay.belge !== p.belge[0])) h.push(`${x.kod}: yedekteki kaynak.belge beklenen Türkçe metin değil`)
    if (p.sayfa && (!kay || (kay.sayfa !== p.sayfa.tr && !(p.sayfa.onceSha && typeof kay.sayfa === 'string' && sha(kay.sayfa) === p.sayfa.onceSha)))) h.push(`${x.kod}: yedekteki kaynak.sayfa beklenen önceki metin değil`)
    if (kay && ('belge_en' in kay || 'sayfa_en' in kay)) h.push(`${x.kod}: yedekte belge_en/sayfa_en var (yedek önceki hâl olmalı)`)
  }
  return h
}

const BETIK = fileURLToPath(import.meta.url)

/** Yazım onayı yazımın yapıldığı işlevde aranır; kuru koşu onay istemez. */
export function yazimOnayi(a, env = process.env, betikYolu = BETIK) {
  if (!a.yaz) return
  const o = ozet()
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan paket özetini verir)')
  if (a['beklenen-ozet'] !== o) throw new Error('YAZIM ONAYI YOK (verilen --beklenen-ozet bu paketin özetiyle eşleşmiyor: onaylanan paket değil)')
  if (!a['geri-al'] && !a['kaynak-dizin']) throw new Error('YAZIM ONAYI YOK (yazımda --kaynak-dizin zorunlu: paket prototip dosyasıyla yazımdan önce karşılaştırılır)')
  const d = onayDurumu([a['geri-al'] ? '--rollback' : '--apply'], env, undefined, { isNo: betikIsNo(betikYolu) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  const baslik = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*\r?$/m.exec(readFileSync(betikYolu, 'utf8'))?.[1]
  if (!baslik || baslik !== o) throw new Error('YAZIM ONAYI YOK (paket onaylı değil: paket özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
}

const DEGERLI = ['kiraci', 'cikti', 'geri-al', 'kaynak-dizin', 'beklenen-ozet']

/** Bilinmeyen ya da değersiz bayrakta durur: yanlış yazılmış `--geri-al` sessizce İLERİ yazıma dönmesin. */
export function argumanlar(argv) {
  const a = { yaz: false }
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].startsWith('--') ? argv[i].slice(2) : null
    if (ad === 'yaz') { a.yaz = true; continue }
    if (!ad || !DEGERLI.includes(ad)) throw new Error(`bilinmeyen argüman: ${argv[i]} (bayrak=değer biçimi yok; değer boşlukla yazılır)`)
    const deger = argv[++i]
    if (!deger || deger.startsWith('--')) throw new Error(`--${ad} değer ister`)
    a[ad] = deger
  }
  return a
}

/**
 * Yazım sonrası: tablo satır sayısı aynı; paket dışı her satır birebir aynı; paket satırlarında yalnız olcu_cizimi (ve updated_at) değişti ve
 * olcu_cizimi beklenen nesneye (ileri: paket uygulanmış; geri: önceki değer) eşit.
 */
export function sonDenetim(once, sonra, beklenen) {
  const h = []
  const yeni = new Map(sonra.map((s) => [s.id, s]))
  if (once.length !== sonra.length) h.push(`tablo satır sayısı ${once.length} → ${sonra.length}`)
  for (const e of once) {
    const y = yeni.get(e.id)
    if (!y) { h.push(`${e.kod}: satır yok`); continue }
    const hedef = beklenen.get(e.kod)
    for (const k of Object.keys(e)) {
      if (k === 'updated_at') continue
      if (hedef && k === KOLON) {
        if (!jsonbEsit(y[k], hedef)) h.push(`${e.kod}: olcu_cizimi beklenen değerde değil`)
        continue
      }
      if (!jsonbEsit(e[k], y[k])) h.push(`${e.kod}: beklenmeyen değişiklik (${k})`)
    }
  }
  return h
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  const { kiraci, cikti, yaz } = a
  const geriAl = a['geri-al']
  if (!kiraci || !cikti) throw new Error('Kullanım: --kiraci <uuid> --cikti <dizin> [--kaynak-dizin <dizin>] [--yaz --beklenen-ozet <sha256>] [--geri-al <yedek.json>]')
  yazimOnayi(a)
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json', Range: '0-9999' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''} ${g?.details ?? ''}`)
    return g
  }
  const oku = () => istek(`${TABLO}?select=*&tenant_id=eq.${encodeURIComponent(kiraci)}&order=kod`)
  const yukle = (satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: TABLO, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })

  const yedekGirdi = geriAl ? JSON.parse(readFileSync(geriAl, 'utf8')) : undefined
  if (yedekGirdi) {
    const yh = yedekDenetle(yedekGirdi, kiraci)
    if (yh.length) throw new Error(`YEDEK BU PAKETİN YEDEĞİ DEĞİL (geri alma yapılmaz)\n  ${yh.join('\n  ')}`)
  }
  if (a['kaynak-dizin']) {
    const sapma = kaynakDenetle(a['kaynak-dizin'])
    if (sapma.length) throw new Error(`PROTOTİP DENETİMİ UYUŞMUYOR (paket kurulmaz, OPS'a yazılır)\n  ${sapma.join('\n  ')}`)
    console.log(`Prototip dosyasının özeti doğru; ${PAKET.length} serinin EN belge/sayfa metni prototiple (ya da onaylı kalıp/çeviriyle) uyumlu.`)
  }
  const once = await oku()
  const k = yedekGirdi ? geriAlmaKilidi(once, yedekGirdi) : kilit(once)
  if (k.length) throw new Error(`${yedekGirdi ? 'GERİ ALMA KİLİDİ' : 'ÖNCEKİ DEĞER KİLİDİ'} (hiçbiri yazılmaz)\n  ${k.join('\n  ')}`)
  console.log(`Paket özeti (OPS-ONAY-MANIFEST-SHA256): ${ozet()}`)

  const hedefler = hedefSatirlar(once, yedekGirdi)
  const yazilacak = yazilacaklar(hedefler, once)
  const bayt = Math.max(...hedefler.map((x) => Buffer.byteLength(JSON.stringify(x[KOLON]))))
  console.log(`${geriAl ? 'GERİ ALMA' : 'HEDEF'}: ${hedefler.length} seri (canlıda farklı: ${yazilacak.length}) · en büyük olcu_cizimi ${bayt} bayt (sınır 65536) · ${yaz ? 'YAZIM' : 'KURU KOŞU'}`)
  if (bayt > 65536) throw new Error(`olcu_cizimi ${bayt} bayt: CHECK sınırı 65536 aşılıyor`)
  const kuru = await yukle(hedefler, true)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  const sorun = raporDenetle(kuru, KOLON, hedefler.length)
  if (sorun.length) throw new Error(`KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
  if (!yaz) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')
  if (!yazilacak.length) return console.log('Hedef değerler zaten canlıda; yedek alınmadı, hiçbir şey yazılmadı.')

  mkdirSync(cikti, { recursive: true })
  const damga = new Date().toISOString().replace(/[:.]/g, '-')
  let yedekDosyasi
  if (geriAl) {
    yedekDosyasi = geriAl
    console.log(`GERİ ALMA: yedek ${geriAl}; yeni yedek alınmaz.`)
  } else if (yazilacak.length < hedefler.length) {
    // Kısmen yazılmış (ya da elle değişmiş): yeni yedek ALINMAZ; yazılmış seri "önceki hâl" diye kaydedilip ilk yedeğin yerine geçerdi.
    const ilk = readdirSync(cikti).filter((f) => /^yedek-ktl223-.*\.json$/.test(f)).sort()[0]
    if (!ilk) throw new Error(`KISMİ YAZIM: ${hedefler.length - yazilacak.length} seri zaten hedef değerde ama ${cikti} dizininde ilk yedek (yedek-ktl223-*.json) yok; yeni koşunun durumu yedek sayılmaz, yazılmadı. İlk koşunun yedeğini bulun ya da --cikti ile o dizini verin.`)
    yedekDosyasi = join(cikti, ilk)
    console.log(`KISMİ YAZIM TAMAMLANIYOR: yazılacak ${yazilacak.length}/${hedefler.length} seri; öteki seriler zaten hedef değerde. Yeni yedek alınmadı; geri alma için İLK yedek kullanılır: ${yedekDosyasi}`)
  } else {
    yedekDosyasi = join(cikti, `yedek-ktl223-${damga}.json`)
    writeFileSync(yedekDosyasi, JSON.stringify({ is: 'ktl223', kiraci, satirlar: PAKET.map(({ kod }) => ({ kod, [KOLON]: once.find((s) => s.kod === kod)[KOLON] })) }, null, 1))
    console.log(`Yedek: ${yedekDosyasi}`)
  }

  let sonuc
  try {
    sonuc = await yukle(yazilacak, false)
    const sonra = await oku()
    const son = sonDenetim(once, sonra, new Map(hedefler.map((x) => [x.kod, x[KOLON]])))
    if (son.length) throw new Error(`YAZILDI ama son denetim uyarıyor\n  ${son.join('\n  ')}`)
  } catch (e) {
    throw new Error(`${e.message}\nDİKKAT: satırlar YAZILMIŞ OLABİLİR. Önce --yaz olmadan yeniden koşup mevcut değerleri okuyun. Geri alma yedeği: ${yedekDosyasi}`)
  }
  writeFileSync(join(cikti, `${geriAl ? 'geri-alma' : 'yazim'}-ktl223-${damga}.json`), JSON.stringify(sonuc, null, 1))
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(sonuc.ozet)} · yalnız olcu_cizimi.kaynak (belge_en, sayfa_en, jet/seat/storm sayfa) ve updated_at değişti.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
