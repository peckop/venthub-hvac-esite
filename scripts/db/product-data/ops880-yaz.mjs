#!/usr/bin/env node
/**
 * OPS-880 (kart KTL-261): 16 seri ailesinin `katalog_ust_aile.icerik` jsonb'u (kaynak, ozet, sss, sesNot), Venthub New aile dışa aktarımından.
 * Yalnız `icerik`i boş (null) ve yayında olan ailelere yazılır; dolu aileye dokunulmaz, listelenir. Başka kolona dokunulmaz. `lineo` bu pakette YOK (OPS-825).
 * Metin prototipten aynen; doğruluk kapısından çıkan öğeler `ops880-haric.json` içindedir ve eklenmez (öğe düzeyinde eleme). Kurallar `ops880-kurallar.mjs`.
 * `katalogModu` bu pakette yok (KTL-262, görseller yüklendikten sonra).
 *
 * OPS-ONAY-NO: 880
 * OPS-ONAY-MANIFEST-SHA256: a4db66724b11dd26e73dad9cffe5fa321ca06cc7b215171014a9620653f1dad9
 * KAYNAK-DIZIN-SHA256: b9abfe53da0e1d9c613ce107e5de31384c569730afaedeb4ab221a6123529cef
 * HARIC-SHA256: 7fdb86f82c5d423d9eeff2287514b24ea1784ea2d04d2bd6f1db73c9754921fb
 *
 * Tek canlı yazım yolu `katalog_yukle` RPC'sidir (p_tablo katalog_ust_aile, anahtar kod, kolon icerik; karar 413). Varsayılan KURU KOŞU; yazım ve geri alma
 * bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra. Yazımdan önce yedek yazılır; geri alma: `--geri-al <yedek.json>` + yazım bayrağı.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ops880-yaz.mjs --kiraci <uuid> --kaynak <aile dizini> --cikti <dizin>
 *        [yazım bayrağı --beklenen-ozet <sha256> | --geri-al <yedek.json> yazım bayrağı]
 * Ortam: SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL), SUPABASE_SERVICE_ROLE_KEY.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { jsonbEsit } from '../../icerik-hatti/jsonb-esit.mjs'
import { raporDenetle } from '../../icerik-hatti/katalog-vitrin-alanlari.mjs'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { AILELER, KOLON, TABLO, dizinOzeti, geriAlmaKarari, icerikIhlalleri, icerikKur, kilit, ogeCikar, ogeYollari, paketOzeti, sha, yedekDenetle } from './ops880-kurallar.mjs'

const BETIK = fileURLToPath(import.meta.url)
const HARIC_YOLU = join(BETIK, '..', 'ops880-haric.json')
const DEGERLI = ['kiraci', 'kaynak', 'cikti', 'geri-al', 'beklenen-ozet']

export function argumanlar(argv) {
  const a = { yaz: false }
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].startsWith('--') ? argv[i].slice(2) : null
    if (ad === 'yaz') { a.yaz = true; continue }
    if (!ad || !DEGERLI.includes(ad)) throw new Error(`bilinmeyen argüman: ${argv[i]}`)
    const deger = argv[++i]
    if (!deger || deger.startsWith('--')) throw new Error(`--${ad} değer ister`)
    a[ad] = deger
  }
  return a
}

/** Depodan okunan metin dosyasının özeti: satır sonu LF'ye normalize (git CRLF/LF farkı özeti değiştirmez). */
export const haricOzeti = (bayt) => sha(Buffer.from(bayt.toString('utf8').replace(/\r\n/g, '\n'), 'utf8'))

const baslikDegeri = (ad, yol) => new RegExp(`^[ \\t]*\\*[ \\t]*${ad}:[ \\t]*([0-9a-f]{64})[ \\t]*\\r?$`, 'm').exec(readFileSync(yol, 'utf8'))?.[1]

export function yazimOnayi(a, ozet, kaynakSha, haricSha, env = process.env, betikYolu = BETIK) {
  if (!a.yaz) return
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan paket özetini verir)')
  if (a['beklenen-ozet'] !== ozet) throw new Error('YAZIM ONAYI YOK (verilen --beklenen-ozet bu paketin özetiyle eşleşmiyor: onaylanan paket değil)')
  const d = onayDurumu([a['geri-al'] ? '--rollback' : '--apply'], env, undefined, { isNo: betikIsNo(betikYolu) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  if (baslikDegeri('OPS-ONAY-MANIFEST-SHA256', betikYolu) !== ozet) throw new Error('YAZIM ONAYI YOK (başlıktaki OPS-ONAY-MANIFEST-SHA256 paket özetiyle eşleşmiyor)')
  if (baslikDegeri('KAYNAK-DIZIN-SHA256', betikYolu) !== kaynakSha) throw new Error('YAZIM ONAYI YOK (başlıktaki KAYNAK-DIZIN-SHA256 kaynak dizinle eşleşmiyor)')
  if (baslikDegeri('HARIC-SHA256', betikYolu) !== haricSha) throw new Error('YAZIM ONAYI YOK (başlıktaki HARIC-SHA256 hariç dosyasıyla eşleşmiyor)')
}

/** Kaynak dizinden 16 ailenin hedef içeriğini kurar (hariç uygulanmış). */
export function paketKur(dizin, haric) {
  const aileMetin = readFileSync(join(dizin, '_aileler.json'), 'utf8')
  const aileler = JSON.parse(aileMetin)
  const dosyalar = []
  const hedef = []
  const uyari = []
  const hata = []
  const cikarilan = {}
  dosyalar.push({ ad: '_aileler.json', metin: aileMetin })
  for (const ad of AILELER) {
    const tr = readFileSync(join(dizin, `${ad}.tr.json`), 'utf8')
    const en = readFileSync(join(dizin, `${ad}.en.json`), 'utf8')
    dosyalar.push({ ad: `${ad}.tr.json`, metin: tr }, { ad: `${ad}.en.json`, metin: en })
    const satir = aileler.find((x) => x[0] === ad)
    if (!satir) { hata.push(`${ad}: _aileler.json'da yok`); continue }
    const { icerik, uyari: u } = icerikKur(JSON.parse(tr), JSON.parse(en), satir[3])
    uyari.push(...u.map((x) => `${ad}: ${x}`))
    const yollar = haric.aile?.[ad]?.oge ?? []
    const c = ogeCikar(icerik, yollar)
    if (c.bulunamayan.length) hata.push(`${ad}: hariç yolu kaynakta yok: ${c.bulunamayan.join(', ')}`)
    cikarilan[ad] = { kalan: ogeYollari(c.icerik).length, elenen: c.cikarilan }
    const ih = icerikIhlalleri(c.icerik)
    if (ih.length) hata.push(...ih.map((x) => `${ad}: ${x}`))
    hedef.push({ kod: ad, icerik: c.icerik })
  }
  return { hedef, dosyalar, uyari, hata, cikarilan }
}

/** Yazım sonrası: satır sayısı aynı; hedef dışındaki her satır birebir aynı; hedeflerde yalnız icerik (ve updated_at) değişti ve beklenen değerde. */
export function sonDenetim(once, sonra, yazilan) {
  const h = []
  const yeni = new Map(sonra.map((s) => [s.id, s]))
  const beklenen = new Map(yazilan.map((x) => [x.kod, x.icerik]))
  if (once.length !== sonra.length) h.push(`tablo satır sayısı ${once.length} → ${sonra.length}`)
  for (const e of once) {
    const y = yeni.get(e.id)
    if (!y) { h.push(`${e.kod}: satır yok`); continue }
    for (const k of Object.keys(e)) {
      if (k === 'updated_at') continue
      if (beklenen.has(e.kod) && k === KOLON) { if (!jsonbEsit(y[k], beklenen.get(e.kod))) h.push(`${e.kod}: icerik beklenen değerde değil`); continue }
      if (!jsonbEsit(e[k], y[k])) h.push(`${e.kod}: beklenmeyen değişiklik (${k})`)
    }
  }
  return h
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  const { kiraci, kaynak, cikti, yaz } = a
  const geriAl = a['geri-al']
  if (!kiraci || !kaynak || !cikti) throw new Error('Kullanım: --kiraci <uuid> --kaynak <aile dizini> --cikti <dizin> [yazım bayrağı --beklenen-ozet <sha256> | --geri-al <yedek.json>]')
  const haricBayt = readFileSync(HARIC_YOLU)
  const haricSha = haricOzeti(haricBayt)
  const haric = JSON.parse(haricBayt.toString('utf8'))
  const { hedef, dosyalar, uyari, hata, cikarilan } = paketKur(resolve(kaynak), haric)
  if (hata.length) throw new Error(`PAKET TUTARSIZ\n  ${hata.join('\n  ')}`)
  for (const u of uyari) console.log(`  UYARI: ${u}`)
  const kaynakSha = dizinOzeti(dosyalar)

  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json', Range: '0-999' }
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

  const once = await oku()
  const yedekGirdi = geriAl ? JSON.parse(readFileSync(geriAl, 'utf8')) : undefined
  if (yedekGirdi) {
    const yh = yedekDenetle(yedekGirdi, kiraci)
    if (yh.length) throw new Error(`YEDEK BU PAKETİN YEDEĞİ DEĞİL (geri alma yapılmaz)\n  ${yh.join('\n  ')}`)
  }
  const { hazir, atlanan, ihlal } = kilit(once, hedef.map((x) => x.kod))
  if (ihlal.length) throw new Error(`ÖNCEKİ DEĞER KİLİDİ (hiçbiri yazılmaz)\n  ${ihlal.join('\n  ')}`)
  const geri = yedekGirdi !== undefined
  // Geri almada kilit değişir: canlı değer hedefle aynı ya da boş olmalı.
  const yazilacak = geri ? [] : hedef.filter((x) => hazir.includes(x.kod))
  const ozet = paketOzeti(hedef, kaynakSha, haricSha)
  console.log(`Kaynak dizin sha256: ${kaynakSha}\nHariç dosyası sha256: ${haricSha}\nPaket özeti (OPS-ONAY-MANIFEST-SHA256): ${ozet}`)
  console.log(`HEDEF ${hedef.length} aile · yazılacak ${geri ? '(geri alma)' : yazilacak.length} · icerik dolu atlanan ${atlanan.length}`)
  for (const x of atlanan) console.log(`  ATLANDI: ${x}`)
  for (const [ad, c] of Object.entries(cikarilan)) console.log(`  ${ad}: kalan ${c.kalan} öğe, elenen ${c.elenen}`)
  yazimOnayi(a, ozet, kaynakSha, haricSha)

  let satirlar
  if (geri) {
    satirlar = yedekGirdi.satirlar.filter((s) => {
      const canli = once.find((x) => x.kod === s.kod)?.[KOLON]
      const karar = geriAlmaKarari(canli, hedef.find((x) => x.kod === s.kod)?.icerik)
      if (karar === 'dur') throw new Error(`GERİ ALMA KİLİDİ: ${s.kod} canlı icerik ne yazılan ne yedek (paketten sonra değişmiş; geri alma yazılmaz)`)
      return karar === 'geri-al'
    })
  } else satirlar = yazilacak.map((x) => ({ kod: x.kod, [KOLON]: x.icerik }))
  if (!satirlar.length) return console.log(geri ? 'Geri alınacak satır yok (canlı zaten boş).' : 'Yazılacak aile yok (hepsinde icerik dolu).')

  const kuru = await yukle(satirlar, true)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  const sorun = raporDenetle(kuru, KOLON, satirlar.length)
  if (sorun.length) throw new Error(`KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
  if (!yaz) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')

  mkdirSync(cikti, { recursive: true })
  const damga = new Date().toISOString().replace(/[:.]/g, '-')
  let yedekDosyasi
  if (geri) {
    yedekDosyasi = geriAl
    console.log(`GERİ ALMA: yedek ${geriAl}; yeni yedek alınmaz.`)
  } else {
    yedekDosyasi = join(cikti, `yedek-ops880-${damga}.json`)
    writeFileSync(yedekDosyasi, JSON.stringify({ is: 'ops880', kiraci, ozet, satirlar: satirlar.map((s) => ({ kod: s.kod, [KOLON]: once.find((x) => x.kod === s.kod)[KOLON] })) }, null, 1))
    console.log(`Yedek: ${yedekDosyasi}`)
  }
  let sonuc
  try {
    sonuc = await yukle(satirlar, false)
    const sonra = await oku()
    const son = sonDenetim(once, sonra, geri ? satirlar.map((s) => ({ kod: s.kod, icerik: s.icerik })) : yazilacak)
    if (son.length) throw new Error(`YAZILDI ama son denetim uyarıyor\n  ${son.join('\n  ')}`)
  } catch (e) {
    throw new Error(`${e.message}\nDİKKAT: satırlar YAZILMIŞ OLABİLİR. Önce yazım bayrağı olmadan yeniden koşup mevcut değeri okuyun. Geri alma yedeği: ${yedekDosyasi}`)
  }
  writeFileSync(join(cikti, `${geri ? 'geri-alma' : 'yazim'}-ops880-${damga}.json`), JSON.stringify(sonuc, null, 1))
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(sonuc.ozet)} · yalnız icerik (ve updated_at) değişti.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
