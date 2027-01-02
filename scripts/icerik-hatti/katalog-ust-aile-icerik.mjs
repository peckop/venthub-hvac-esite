#!/usr/bin/env node
/**
 * OPS-825 / KTL-224 (OPS emri 23 Aralık): Lineo ailesinin seri ailesi sayfası içeriği `katalog_ust_aile.icerik` (jsonb). Kolon migration'ı PR 3445 (KTL-224);
 * kolon canlıda yokken bu betik kuru koşuda bile durur ("MIGRATION YOK"). Tek satır yazılır: kod `lineo` (Lineo ailesi), yalnız `icerik` kolonu.
 * Veri: `veri/katalog-ust-aile-lineo.json` (prototip `lineo.{tr,en}.json`; Vortice LINEO 193047 kataloğu sayfalarıyla doğrulandı; her sayı/iddia için belge ve sayfa
 * JSON'daki `dayanak` listesinde; kataloğa dayanmayan iki ifade ve "yuvarlak" sözcüğü çıkarıldı, "üç seri" "dört seri" yapıldı; "Mayıs 2026" kaynak satırında kalır: katalog s.40).
 * Biçim: iddia, kaynak, ozet{<seri kodu>:{metin,sinir}} (vortice-lineo, vortice-lineo-quiet, vortice-lineo-quiet-es), sss[6]{s,c}, sesNot, katalogModu{…}; her metin {tr,en}.
 *
 * OPS-ONAY-NO: 825
 * OPS-ONAY-MANIFEST-SHA256: 487175180b81cd5edee3094f300ed0b4128ed694ac3c3f6c5589c385283fa857
 *
 * Tek yazım yolu `katalog_yukle` RPC'sidir (p_tablo katalog_ust_aile, anahtar kod, P kolonu icerik; migration 20261223040000). Varsayılan KURU KOŞU.
 * Yazım: `--yaz --beklenen-ozet <sha256>` + `_ops-onay.mjs` onayı (yalnız OPS penceresinde, Recep "yaz" dedikten sonra). Özet, veri dosyasının (LF'ye normalize) sha256'sıdır.
 * Önceki değer kilidi: `lineo` canlıda tam 1 satır, yayında ve `icerik` ya boş ya hedefle aynı; başka değerse (biri doldurmuş) HİÇBİRİ yazılmaz.
 * Geri alma: `--geri-al <yedek.json> --yaz --beklenen-ozet <sha256>`: icerik önceki değerine (boş) döner; geri alma kilidi: canlı değer yedek ya da hedef olmalı.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/katalog-ust-aile-icerik.mjs --kiraci <uuid> --cikti <dizin> [--yaz --beklenen-ozet <sha256>] [--geri-al <yedek.json>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from '../db/product-data/_ops-onay.mjs'
import { jsonbEsit } from './jsonb-esit.mjs'
import { raporDenetle } from './katalog-vitrin-alanlari.mjs'

export const TABLO = 'katalog_ust_aile'
export const KOLON = 'icerik'
export const KOD = 'lineo'
export const SERILER = ['vortice-lineo', 'vortice-lineo-quiet', 'vortice-lineo-quiet-es']
const BURASI = dirname(fileURLToPath(import.meta.url))
export const VERI_YOLU = join(BURASI, 'veri', 'katalog-ust-aile-lineo.json')
const BETIK = fileURLToPath(import.meta.url)

export const sha = (s) => createHash('sha256').update(s).digest('hex')
/** Özet: veri dosyasının satır sonu LF'ye normalize edilmiş baytlarının sha256'sı. */
export const ozet = (yol = VERI_YOLU) => sha(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))
export const veriOku = (yol = VERI_YOLU) => JSON.parse(readFileSync(yol, 'utf8'))

const TR_HARF = /[ğüşıöçĞÜŞİÖÇ]/
const cift = (x) => x && typeof x === 'object' && typeof x.tr === 'string' && typeof x.en === 'string' && x.tr.trim() !== '' && x.en.trim() !== ''

/** Biçim ve dil denetimi: her metin {tr,en} dolu; EN Türkçe harf taşımaz; sss tam 6; seri kodları sabit; boyut sınırı; "kırmızı/yeşil halka", "üç seri" ve "yuvarlak kanal" geri girmez; kaynak satırı "Mayıs 2026" taşır. */
export function icerikIhlalleri(icerik) {
  const h = []
  if (!icerik || typeof icerik !== 'object' || Array.isArray(icerik)) return ['icerik nesne değil']
  for (const a of ['iddia', 'kaynak', 'sesNot']) if (!cift(icerik[a])) h.push(`${a}: {tr,en} dolu değil`)
  const ozetKodlar = Object.keys(icerik.ozet ?? {}).sort().join()
  if (ozetKodlar !== [...SERILER].sort().join()) h.push(`ozet serileri ${ozetKodlar}, beklenen ${SERILER.join()}`)
  for (const k of SERILER) for (const a of ['metin', 'sinir']) if (!cift(icerik.ozet?.[k]?.[a])) h.push(`ozet.${k}.${a}: {tr,en} dolu değil`)
  if (!Array.isArray(icerik.sss) || icerik.sss.length !== 6) h.push('sss tam 6 öğe olmalı')
  else icerik.sss.forEach((x, i) => { if (!cift(x.s) || !cift(x.c)) h.push(`sss[${i}]: soru ya da cevap {tr,en} dolu değil`) })
  const km = icerik.katalogModu
  if (!km || km.toplam !== 40) h.push('katalogModu.toplam 40 olmalı')
  else {
    for (const a of ['baslik', 'tabloBaslik', 'tabloMetin', 'egriBaslik', 'egriMetin']) if (!cift(km[a])) h.push(`katalogModu.${a}: {tr,en} dolu değil`)
    if (!cift(km.giris?.baslik) || !cift(km.giris?.kaynakSayfa) || km.giris?.no !== 4) h.push('katalogModu.giris eksik')
    if (km.giris?.metin?.tr?.length !== 2 || km.giris?.metin?.en?.length !== 2) h.push('katalogModu.giris.metin her dilde 2 paragraf olmalı')
    if (km.sutunlar?.tr?.length !== 5 || km.sutunlar?.en?.length !== 5) h.push('katalogModu.sutunlar her dilde 5 olmalı')
    if (JSON.stringify(km.sayfa) !== JSON.stringify({ 'vortice-lineo': [28, 32], 'vortice-lineo-quiet': [18, 21], 'vortice-lineo-quiet-es': [12, 15] })) h.push('katalogModu.sayfa aralıkları değişmiş')
  }
  const metin = JSON.stringify(icerik)
  if (Buffer.byteLength(metin) > 65536) h.push(`icerik ${Buffer.byteLength(metin)} bayt (sınır 65536)`)
  const enlar = []
  const gez = (x) => { if (x && typeof x === 'object') { if (typeof x.en === 'string') enlar.push(x.en); if (Array.isArray(x.en)) enlar.push(...x.en); Object.values(x).forEach(gez) } }
  gez(icerik)
  for (const e of enlar) if (TR_HARF.test(e)) h.push(`EN metin Türkçe harf taşıyor: ${e.slice(0, 60)}`)
  if (/pervane halkası|impeller ring|üç seri|three series|yuvarlak kanal|circular duct/i.test(metin)) h.push('katalogda bulunmayan/çıkarılan ifade geri girmiş (pervane halkası, üç seri, yuvarlak kanal)')
  if (!/Mayıs 2026/.test(icerik.kaynak?.tr ?? '') || !/May 2026/.test(icerik.kaynak?.en ?? '')) h.push('kaynak satırı baskı tarihini taşımalı (Mayıs 2026 / May 2026; katalog s.40, OPS kararı)')
  return h
}

export function dayanakIhlalleri(veri) {
  const h = []
  if (!Array.isArray(veri.dayanak) || veri.dayanak.length < 10) h.push('dayanak listesi eksik')
  for (const d of veri.dayanak ?? []) if (!d.ifade || !d.belge || !d.sayfa) h.push(`dayanak satırı eksik: ${JSON.stringify(d).slice(0, 60)}`)
  return h
}

/** Önceki değer kilidi: kolon canlıda var; `lineo` tam 1 satır, yayında; icerik ya boş (null) ya hedefle aynı. */
export function kilit(satirlar, hedef) {
  const h = []
  if (satirlar.length && !(KOLON in satirlar[0])) return ['MIGRATION YOK: katalog_ust_aile.icerik kolonu canlıda yok (PR 3445 inmeden koşulmaz)']
  const a = satirlar.filter((s) => s.kod === KOD)
  if (a.length !== 1) return [`${KOD}: canlıda ${a.length} satır (tam 1 beklenir)`]
  if (a[0].durum !== 'yayinda') h.push(`${KOD}: durum ${a[0].durum}, yayında olmalı`)
  if (a[0][KOLON] !== null && !jsonbEsit(a[0][KOLON], hedef)) h.push(`${KOD}: icerik zaten dolu ve hedef değil (biri doldurmuş; yazılmaz)`)
  return h
}

export const hedefSatirlar = (veri, yedek = undefined) => [{ kod: KOD, [KOLON]: yedek ? yedek.satirlar[0][KOLON] : veri.icerik }]
export const yazilacaklar = (hedefler, satirlar) => hedefler.filter((x) => !jsonbEsit(satirlar.find((s) => s.kod === x.kod)[KOLON], x[KOLON]))

export function geriAlmaKilidi(satirlar, yedek, hedef) {
  const canli = satirlar.find((s) => s.kod === KOD)?.[KOLON]
  if (canli === undefined) return [`${KOD}: canlıda yok`]
  if (!jsonbEsit(canli, yedek.satirlar[0][KOLON]) && !jsonbEsit(canli, hedef)) return [`${KOD}: canlı icerik ne yedek ne hedef (paketten sonra değişmiş; geri alma yazılmaz)`]
  return []
}

export function yedekDenetle(yedek, kiraci) {
  const h = []
  if (yedek.is !== 'ops825' || yedek.kiraci !== kiraci) h.push('yedek dosyası bu iş ya da kiracı için değil')
  const s = yedek.satirlar ?? []
  if (s.length !== 1 || s[0].kod !== KOD || Object.keys(s[0]).sort().join() !== 'icerik,kod') h.push('yedek yalnız {kod:lineo, icerik} satırı taşımalı')
  else if (s[0][KOLON] !== null) h.push('yedekteki önceki icerik boş (null) olmalı; dolu bir değerden yedek bu paketin yedeği değil')
  return h
}

export function yazimOnayi(a, env = process.env, betikYolu = BETIK) {
  if (!a.yaz) return
  const o = ozet()
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan paket özetini verir)')
  if (a['beklenen-ozet'] !== o) throw new Error('YAZIM ONAYI YOK (verilen --beklenen-ozet bu paketin özetiyle eşleşmiyor: onaylanan paket değil)')
  const d = onayDurumu([a['geri-al'] ? '--rollback' : '--apply'], env, undefined, { isNo: betikIsNo(betikYolu) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  const baslik = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*\r?$/m.exec(readFileSync(betikYolu, 'utf8'))?.[1]
  if (!baslik || baslik !== o) throw new Error('YAZIM ONAYI YOK (paket onaylı değil: veri dosyası özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
}

const DEGERLI = ['kiraci', 'cikti', 'geri-al', 'beklenen-ozet']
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

/** Yazım sonrası: satır sayısı aynı; `lineo` dışındaki her satır birebir aynı; `lineo`da yalnız icerik (ve updated_at) değişti ve beklenen değerde. */
export function sonDenetim(once, sonra, beklenen) {
  const h = []
  const yeni = new Map(sonra.map((s) => [s.id, s]))
  if (once.length !== sonra.length) h.push(`tablo satır sayısı ${once.length} → ${sonra.length}`)
  for (const e of once) {
    const y = yeni.get(e.id)
    if (!y) { h.push(`${e.kod}: satır yok`); continue }
    for (const k of Object.keys(e)) {
      if (k === 'updated_at') continue
      if (e.kod === KOD && k === KOLON) { if (!jsonbEsit(y[k], beklenen)) h.push(`${e.kod}: icerik beklenen değerde değil`); continue }
      if (!jsonbEsit(e[k], y[k])) h.push(`${e.kod}: beklenmeyen değişiklik (${k})`)
    }
  }
  return h
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  const { kiraci, cikti, yaz } = a
  const geriAl = a['geri-al']
  if (!kiraci || !cikti) throw new Error('Kullanım: --kiraci <uuid> --cikti <dizin> [--yaz --beklenen-ozet <sha256>] [--geri-al <yedek.json>]')
  const veri = veriOku()
  const ih = [...icerikIhlalleri(veri.icerik), ...dayanakIhlalleri(veri)]
  if (veri.kod !== KOD) ih.push(`veri kodu ${veri.kod}, beklenen ${KOD}`)
  if (ih.length) throw new Error(`VERİ TUTARSIZ\n  ${ih.join('\n  ')}`)
  yazimOnayi(a)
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

  const yedekGirdi = geriAl ? JSON.parse(readFileSync(geriAl, 'utf8')) : undefined
  if (yedekGirdi) {
    const yh = yedekDenetle(yedekGirdi, kiraci)
    if (yh.length) throw new Error(`YEDEK BU PAKETİN YEDEĞİ DEĞİL (geri alma yapılmaz)\n  ${yh.join('\n  ')}`)
  }
  const once = await oku()
  const k = yedekGirdi ? (once.length && !(KOLON in once[0]) ? ['MIGRATION YOK'] : geriAlmaKilidi(once, yedekGirdi, veri.icerik)) : kilit(once, veri.icerik)
  if (k.length) throw new Error(`${yedekGirdi ? 'GERİ ALMA KİLİDİ' : 'ÖNCEKİ DEĞER KİLİDİ'} (hiçbiri yazılmaz)\n  ${k.join('\n  ')}`)
  console.log(`Paket özeti (OPS-ONAY-MANIFEST-SHA256): ${ozet()}`)

  const hedefler = hedefSatirlar(veri, yedekGirdi)
  const yazilacak = yazilacaklar(hedefler, once)
  const bayt = Buffer.byteLength(JSON.stringify(hedefler[0][KOLON]))
  console.log(`${geriAl ? 'GERİ ALMA' : 'HEDEF'}: ${KOD} (canlıda farklı: ${yazilacak.length}) · icerik ${bayt} bayt (sınır 65536) · ${yaz ? 'YAZIM' : 'KURU KOŞU'}`)
  const kuru = await yukle(hedefler, true)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  const sorun = raporDenetle(kuru, KOLON, hedefler.length)
  if (sorun.length) throw new Error(`KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
  if (!yaz) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')
  if (!yazilacak.length) return console.log('Hedef değer zaten canlıda; yedek alınmadı, hiçbir şey yazılmadı.')

  mkdirSync(cikti, { recursive: true })
  const damga = new Date().toISOString().replace(/[:.]/g, '-')
  let yedekDosyasi
  if (geriAl) {
    yedekDosyasi = geriAl
    console.log(`GERİ ALMA: yedek ${geriAl}; yeni yedek alınmaz.`)
  } else {
    yedekDosyasi = join(cikti, `yedek-ops825-${damga}.json`)
    writeFileSync(yedekDosyasi, JSON.stringify({ is: 'ops825', kiraci, satirlar: [{ kod: KOD, [KOLON]: once.find((s) => s.kod === KOD)[KOLON] }] }, null, 1))
    console.log(`Yedek: ${yedekDosyasi}`)
  }
  let sonuc
  try {
    sonuc = await yukle(yazilacak, false)
    const sonra = await oku()
    const son = sonDenetim(once, sonra, hedefler[0][KOLON])
    if (son.length) throw new Error(`YAZILDI ama son denetim uyarıyor\n  ${son.join('\n  ')}`)
  } catch (e) {
    throw new Error(`${e.message}\nDİKKAT: satır YAZILMIŞ OLABİLİR. Önce --yaz olmadan yeniden koşup mevcut değeri okuyun. Geri alma yedeği: ${yedekDosyasi}`)
  }
  writeFileSync(join(cikti, `${geriAl ? 'geri-alma' : 'yazim'}-ops825-${damga}.json`), JSON.stringify(sonuc, null, 1))
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(sonuc.ozet)} · yalnız lineo.icerik (ve updated_at) değişti.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
