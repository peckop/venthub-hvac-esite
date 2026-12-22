#!/usr/bin/env node
/**
 * KTL-223 (OPS emri 23 Aralık): İngilizce seri sayfalarında ölçü çizimi kaynak satırının belge adı Türkçe çıkıyor ("Vortice LINEO kataloğu (193047, Mayıs 2026) · p.35").
 * Canlıda `katalog_aile.olcu_cizimi.kaynak` yalnız `{belge, sayfa}` (tek dil); okuyucu (apps/site/lib/katalog/sayfa/olcu-cizimi.ts) yalnız "p." önekini çeviriyor.
 * Bu paket, belge adı Türkçe sözcük taşıyan 20 serinin `olcu_cizimi.kaynak` nesnesine isteğe bağlı `belge_en` anahtarını ekler. TR metin (`belge`, `sayfa`) ve
 * `olcu_cizimi`nin geri kalanı DEĞİŞMEZ; yeni kolon ve migration YOK (olcu_cizimi zaten jsonb; DB yalnız nesne ve ≤ 64 KB denetler: katalog_aile_olcu_cizimi_ck).
 * Okuyucu `belge_en`i EN sayfada, yoksa `belge`yi alır (Ürün'ün ayrı küçük PR'ı; veri paketinden bağımsız çıkabilir, `belge_en` okunmazsa görünür bir şey değişmez).
 *
 * Kaynak: prototip `assets/icerik/olcu-cizimi-dizin.json` (`seri.<kod>.olcu.kaynak.en`). Üç kural:
 *   - prototipte EN belge adı var ve Türkçe sözcük yok → aynen alınır (11 seri);
 *   - lineo-es: prototipin kendi EN'i Türkçe ("…kataloğu (193047, Mayıs 2026)"): kardeş seri lineo-quiet kalıbıyla "Vortice LINEO catalogue (193047, May 2026)";
 *   - prototipte EN yok (Nicotra x4, VORTICENT CMS ATEX): belge adında yalnız tür sözcüğü Türkçe → kardeş kalıpla ("kataloğu" → "catalogue", "teknik föyü" → "data sheet").
 *
 * OPS-ONAY-NO: 823
 * OPS-ONAY-MANIFEST-SHA256: f0886709057e6dc0b62e60352f93a513acc6046b764a0f68128636d8baca6eb1
 *
 * Tek yazım yolu `katalog_yukle` RPC'sidir (p_tablo katalog_aile, P kolonu olcu_cizimi; migration 20261222070000). Varsayılan KURU KOŞU.
 * Yazım: `--yaz --beklenen-ozet <sha256> --kaynak-dizin <prototip icerik dizini>` + `_ops-onay.mjs` onayı (yalnız OPS penceresinde, Recep "yaz" dedikten sonra).
 * Geri alma: `--geri-al <yedek.json> --yaz --beklenen-ozet <sha256>` (yedek yalnız bu 20 serinin önceki `olcu_cizimi` değerini taşır).
 * Önceki değer kilidi: 20 serinin biri yayında değilse, `kaynak.belge` beklenen Türkçe metin değilse ya da `belge_en` başka bir değerle doluysa HİÇBİRİ yazılmaz.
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

/** Onaylanan paket: [aile kodu, canlıdaki Türkçe belge adı, eklenecek İngilizce belge adı]. Başlıktaki OPS-ONAY-MANIFEST-SHA256 bunun özetidir. */
export const PAKET = [
  ['vortice-hri-dh', 'Vortice MEV - Heat Recovery kataloğu (188510)', 'MEV catalogue (188510)'],
  ['vortice-lineo-es', 'Vortice LINEO kataloğu (193047, Mayıs 2026)', 'Vortice LINEO catalogue (193047, May 2026)'],
  ['nicotra-gebhardt-adh', 'Nicotra Gebhardt ADH kataloğu (479)', 'Nicotra Gebhardt ADH catalogue (479)'],
  ['jet-serisi', 'SEAT Ventilation broşürü (Kasım 2024)', 'SEAT Ventilation brochure (Nov 2024)'],
  ['nicotra-gebhardt-rdh', 'Nicotra Gebhardt RDH kataloğu (481)', 'Nicotra Gebhardt RDH catalogue (481)'],
  ['avens-enkelfan-ec-plug', 'Casals plug fan kataloğu', 'Casals plug fan catalogue'],
  ['seat-serisi', 'SEAT Ventilation broşürü (Kasım 2024)', 'SEAT Ventilation brochure (Nov 2024)'],
  ['vortice-punto-evo-flexo', 'Katalog', 'Catalogue'],
  ['avens-plug-fanlar', 'Casals plug fan kataloğu', 'Casals plug fan catalogue'],
  ['vortice-qbk-he-comfort', 'Katalog', 'Catalogue'],
  ['vortice-vort-industrial-ventilation-roof', 'Vortice TIRACAMINO TC 10 M teknik föyü', 'Vortice TIRACAMINO TC 10 M data sheet'],
  ['nicotra-gebhardt-at', 'Nicotra Gebhardt AT kataloğu (480)', 'Nicotra Gebhardt AT catalogue (480)'],
  ['nicotra-gebhardt-dd', 'Nicotra Gebhardt DD kataloğu (493)', 'Nicotra Gebhardt DD catalogue (493)'],
  ['vortice-vort-quadro-evo', 'Vortice QUADRO Evo kataloğu (179649)', 'Vortice QUADRO Evo catalogue (179649)'],
  ['vortice-ca-we-d', 'Katalog', 'Catalogue'],
  ['vortice-lineo-quiet', 'Vortice LINEO kataloğu (Mayıs 2026)', 'Vortice LINEO catalogue (May 2026)'],
  ['vortice-vorticent-cms-atex', 'Vortice VORTICENT CMS ATEX 12/5 teknik föyü (11.03.2026)', 'Vortice VORTICENT CMS ATEX 12/5 data sheet (11.03.2026)'],
  ['storm-serisi', 'SEAT Ventilation broşürü (Kasım 2024)', 'SEAT Ventilation brochure (Nov 2024)'],
  ['vortice-vort-quadro-i', 'Katalog', 'Catalogue'],
  ['vortice-vort-quadro', 'Katalog', 'Catalogue'],
]
export const ozet = () => createHash('sha256').update(JSON.stringify(PAKET)).digest('hex')

const TR_SOZCUK = /[ğüşıöçĞÜŞİÖÇ]|\b(kataloğu|katalog|broşürü|broşür|föyü|föy|teknik|Mayıs|Kasım|Ocak|Şubat|Mart|Nisan|Haziran|Temmuz|Ağustos|Eylül|Ekim|Aralık)\b/i
export const trliMi = (s) => TR_SOZCUK.test(s)

/** "<belge> · p.35" ya da "<belge> · s.35" → belge kısmı; sayfa öneki yoksa metnin tamamı. */
const belgeKismi = (m) => (typeof m === 'string' ? m.replace(/\s*·\s*(?:s\.|p\.).*$/, '').trim() || null : null)

/**
 * Paket iç tutarlılığı ve prototip denetimi. Prototip dosyası özetle sabittir. Her satır için: EN adı Türkçe sözcük taşımaz; prototipte EN varsa aynen o
 * (DUZELTME dışında); prototipte EN yoksa ya da prototipin EN'i yanlışsa ("kataloğu"→"catalogue", "teknik föyü"→"data sheet", "broşürü"→"brochure", Mayıs→May kalıbı) çevirinin
 * kendisi bu kalıpla üretilebilir olmalı; prototipin Türkçe (tr) belge adı canlıdaki belge adıyla aynıdır.
 */
export function kaynakDenetle(dizin, oku = (yol) => readFileSync(yol)) {
  const icerik = oku(join(dizin, DOSYA))
  if (createHash('sha256').update(icerik).digest('hex') !== DOSYA_OZET) throw new Error(`${DOSYA}: özet uyuşmuyor; prototipin bu paketi kuran dosyası değil`)
  const veri = JSON.parse(icerik.toString('utf8'))
  const seri = veri.seri ?? veri
  const h = []
  for (const [kod, tr, en] of PAKET) {
    // Prototipte ölçü kaynağı olmayan seriler (Nicotra x4, VORTICENT CMS ATEX): EN yok sayılır, kalıp kuralı uygulanır.
    const p = seri[kod]?.olcu?.kaynak ?? {}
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
      const kalip = tr.replace('kataloğu', 'catalogue').replace('teknik föyü', 'data sheet')
      if (kalip !== en) h.push(`${kod}: prototipte EN yok; kalıp çevirisi "${kalip}" olmalı, pakette "${en}"`)
    } else {
      h.push(`${kod}: prototip EN Türkçe sözcüklü ve düzeltme listesinde değil (${pEn})`)
    }
  }
  return h
}

/** Canlı satırdaki olcu_cizimi → hedef nesne: kaynak.belge_en `belge`nin hemen ardına eklenir, başka hiçbir alan değişmez. */
export function hedefNesne(o, en) {
  const { belge, ...geri } = o.kaynak
  const { belge_en: _eski, ...kalan } = geri
  return { ...o, kaynak: { belge, belge_en: en, ...kalan } }
}

/**
 * Önceki değer kilidi. Hiçbiri yazılmaz eğer: seri canlıda yok ya da yayında değil; olcu_cizimi nesne değil; kaynak.belge beklenen Türkçe metin değil;
 * kaynak.belge_en boş olmayıp hedefle aynı da değil (başka biri başka bir çeviri yazmış). Kısmen yazılmış hâl (bazı seriler hedefte) kabul edilir.
 */
export function kilit(aileler) {
  const h = []
  for (const [kod, tr, en] of PAKET) {
    const a = aileler.filter((s) => s.kod === kod)
    if (a.length !== 1) { h.push(`${kod}: canlıda ${a.length} satır (tam 1 beklenir)`); continue }
    if (a[0].durum !== 'yayinda') h.push(`${kod}: seri durumu ${a[0].durum}, yayında olmalı`)
    const o = a[0][KOLON]
    if (!o || typeof o !== 'object' || Array.isArray(o)) { h.push(`${kod}: olcu_cizimi nesne değil`); continue }
    const kay = o.kaynak
    if (!kay || typeof kay !== 'object') { h.push(`${kod}: olcu_cizimi.kaynak yok`); continue }
    if (kay.belge !== tr) h.push(`${kod}: kaynak.belge "${kay.belge}", beklenen "${tr}" (değer değişmiş, yazılmaz)`)
    if (kay.belge_en !== undefined && kay.belge_en !== en) h.push(`${kod}: kaynak.belge_en zaten "${kay.belge_en}" (hedef "${en}" değil; yazılmaz)`)
  }
  return h
}

/** RPC'ye giden satırlar: yalnız iş anahtarı (kod) ve olcu_cizimi. Geri almada `deger` yedekteki önceki olcu_cizimi'dir. */
export function hedefSatirlar(aileler, yedek = undefined) {
  return PAKET.map(([kod, , en]) => {
    const a = aileler.find((s) => s.kod === kod)
    const olcu = yedek ? yedek.satirlar.find((s) => s.kod === kod).olcu_cizimi : hedefNesne(a[KOLON], en)
    return { kod, [KOLON]: olcu }
  })
}

/** Yalnız canlıda hedeften farklı olan satırlar yazılır (tamamlanmış satır yeniden yazılmaz, yedeği ezilmez). */
export function yazilacaklar(hedefler, aileler) {
  return hedefler.filter((x) => !jsonbEsit(aileler.find((s) => s.kod === x.kod)[KOLON], x[KOLON]))
}

/** Yedek yalnız bu 20 serinin önceki olcu_cizimi değerini taşır; başka seri, başka kolon ya da belge_en'li değer yedeği reddedilir. */
export function yedekDenetle(yedek, kiraci) {
  const h = []
  if (yedek.is !== 'ktl223' || yedek.kiraci !== kiraci) h.push('yedek dosyası bu iş ya da kiracı için değil')
  const s = yedek.satirlar ?? []
  const beklenen = PAKET.map(([k]) => k).sort().join()
  const var_ = s.map((x) => x.kod).sort().join()
  if (var_ !== beklenen) h.push(`yedek serileri paketin ${PAKET.length} serisiyle aynı değil`)
  for (const x of s) {
    const p = PAKET.find(([k]) => k === x.kod)
    if (!p) continue
    if (Object.keys(x).sort().join() !== 'kod,olcu_cizimi') h.push(`${x.kod}: yedek satırında kod ve olcu_cizimi dışında kolon var`)
    const kay = x.olcu_cizimi?.kaynak
    if (!kay || kay.belge !== p[1]) h.push(`${x.kod}: yedekteki kaynak.belge beklenen Türkçe metin değil`)
    if (kay && 'belge_en' in kay) h.push(`${x.kod}: yedekte belge_en var (yedek önceki hâl olmalı)`)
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
 * olcu_cizimi beklenen nesneye (ileri: kaynak.belge_en eklenmiş; geri: önceki değer) eşit.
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
    console.log(`Prototip dosyasının özeti doğru; ${PAKET.length} serinin EN belge adı prototiple (ya da onaylı kalıpla) uyumlu.`)
  }
  const once = await oku()
  const k = kilit(once)
  if (k.length) throw new Error(`ÖNCEKİ DEĞER KİLİDİ (hiçbiri yazılmaz)\n  ${k.join('\n  ')}`)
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
  if (yazilacak.length < hedefler.length) {
    // Kısmen yazılmış (ya da elle değişmiş): yeni yedek ALINMAZ; yazılmış seri "önceki hâl" diye kaydedilip ilk yedeğin yerine geçerdi.
    const ilk = readdirSync(cikti).filter((f) => /^yedek-ktl223-.*\.json$/.test(f)).sort()[0]
    yedekDosyasi = ilk ? join(cikti, ilk) : undefined
    console.log(`${geriAl ? 'KISMİ GERİ ALMA' : 'KISMİ YAZIM'} TAMAMLANIYOR: yazılacak ${yazilacak.length}/${hedefler.length} seri; öteki seriler zaten hedef değerde.`)
    console.log(ilk
      ? `Yeni yedek alınmadı; geri alma için İLK yedek kullanılır: ${yedekDosyasi}`
      : `Yeni yedek alınmadı ve ${cikti} dizininde ilk yedek (yedek-ktl223-*.json) bulunamadı: geri alma için ilk koşunun yedeğini bulun, bu koşunun durumunu yedek saymayın.`)
  } else {
    yedekDosyasi = join(cikti, `yedek-ktl223-${damga}.json`)
    writeFileSync(yedekDosyasi, JSON.stringify({ is: 'ktl223', kiraci, satirlar: PAKET.map(([kod]) => ({ kod, [KOLON]: once.find((s) => s.kod === kod)[KOLON] })) }, null, 1))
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
  writeFileSync(join(cikti, `yazim-ktl223-${damga}.json`), JSON.stringify(sonuc, null, 1))
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(sonuc.ozet)} · yalnız olcu_cizimi.kaynak.belge_en (ve updated_at) değişti.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
