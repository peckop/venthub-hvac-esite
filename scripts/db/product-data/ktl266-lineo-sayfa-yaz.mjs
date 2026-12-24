#!/usr/bin/env node
/**
 * KTL-266 (madde 1-2) · Lineo katalog modu sayfa çifti: canlı `katalog_ust_aile` 'lineo' kaydının `icerik.katalogModu.sayfa` alanında
 *   - vortice-lineo [28,32] → [28,30] (prototip: eğriler s.30'da başlar; 32 bloğun son sayfasıydı, okuyucu ikinci değeri eğri sayfası sayar),
 *   - vortice-lineo-es [34,36] EKLENİR (canlıda yok; seri ve z34-z36 zemin görselleri yayında).
 * Kaynak: Venthub New prototip `icerik/aile/lineo.tr.json` katalog.sayfa. Tek canlı yazım yolu `katalog_yukle` RPC'si (karar 413); okuma-değiştirme-yazma
 * (icerik kolonu bütün değişir): yalnız `katalogModu.sayfa` içindeki bu iki anahtar değişir. Varsayılan KURU KOŞU; yazım ve geri alma bayrakları
 * yalnız OPS penceresinde, Recep "yaz" dedikten sonra, `--beklenen-ozet` ve `_ops-onay.mjs` kapısıyla koşulur (bu pencere koşmaz).
 * Önceki değer kilidi: vortice-lineo canlıda tam [28,32] (ya da zaten [28,30]), vortice-lineo-es yok (ya da zaten [34,36]); başka değerde DUR.
 * Paket özeti yalnız bu paketin ekleyeceklerine bağlıdır (canlıdaki öteki anahtarlar özeti bozmaz; KTL-265 dersi).
 * OPS-ONAY-NO: 883
 * OPS-ONAY-MANIFEST-SHA256: 088a80d872221353d9882a74ab3911ab6329def5c3511b69c8a1dfbe4682a913
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ktl266-lineo-sayfa-yaz.mjs --kiraci <uuid> --cikti <dizin> [yazım bayrağı --beklenen-ozet <sha256> | --geri-al <yedek.json> yazım bayrağı]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { jsonbEsit } from '../../icerik-hatti/jsonb-esit.mjs'
import { raporDenetle } from '../../icerik-hatti/katalog-vitrin-alanlari.mjs'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'

const BETIK = fileURLToPath(import.meta.url)
export const UST_KOD = 'lineo'
export const ONCEKI = { 'vortice-lineo': [28, 32] }
export const HEDEF = { 'vortice-lineo': [28, 30], 'vortice-lineo-es': [34, 36] }
export const GORSEL_SAYFALARI = [28, 29, 30, 34, 35, 36]
const sha = (x) => createHash('sha256').update(x).digest('hex')

/** Paket özeti: yalnız (üst aile kodu, önceki beklenen değerler, hedef değerler); canlıdaki öteki anahtarlara bağlı değildir. */
export const paketOzeti = () => sha(JSON.stringify({ kod: UST_KOD, onceki: ONCEKI, hedef: HEDEF }))

const kayit = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

/**
 * Canlı `icerik` değerinden karar: 'yaz' (yeni icerik döner), 'zaten' (hedefte) ya da 'dur' (önceki değer kilidi: beklenmeyen değer).
 * Yalnız katalogModu.sayfa içindeki HEDEF anahtarları değişir; başka her şey aynen korunur.
 */
export function duzeltmeKarari(icerik) {
  if (!kayit(icerik) || !kayit(icerik.katalogModu) || !kayit(icerik.katalogModu.sayfa)) return { karar: 'dur', sebep: 'icerik.katalogModu.sayfa canlıda yok ya da nesne değil' }
  const sayfa = icerik.katalogModu.sayfa
  const toplam = icerik.katalogModu.toplam
  let degisen = 0
  for (const [k, hedef] of Object.entries(HEDEF)) {
    const simdi = sayfa[k]
    if (jsonbEsit(simdi, hedef)) continue
    const beklenen = ONCEKI[k] // yok ise anahtar canlıda hiç olmamalı
    if (beklenen ? !jsonbEsit(simdi, beklenen) : simdi !== undefined) return { karar: 'dur', sebep: `${k} canlıda beklenmeyen değerde: ${JSON.stringify(simdi)} (beklenen ${JSON.stringify(beklenen ?? 'yok')})` }
    if (typeof toplam === 'number' && hedef.some((n) => n > toplam)) return { karar: 'dur', sebep: `${k} hedefi ${JSON.stringify(hedef)} toplam ${toplam} sayfayı aşıyor` }
    degisen++
  }
  if (!degisen) return { karar: 'zaten' }
  const yeni = { ...icerik, katalogModu: { ...icerik.katalogModu, sayfa: { ...sayfa, ...HEDEF } } }
  return { karar: 'yaz', yeni }
}

/** Geri alma: canlı yazılan değerdeyse yedeğe döner, yedekteyse iş yok, üçüncü değerdeyse DUR. */
export function geriAlmaKarari(canli, yazilan, yedek) {
  if (jsonbEsit(canli, yedek)) return 'is-yok'
  return jsonbEsit(canli, yazilan) ? 'geri-al' : 'dur'
}

/** Yedek bu paketin yedeği mi: iş, kiracı, özet ve satır (yalnız lineo). */
export function yedekDenetle(y, kiraci) {
  const h = []
  if (y?.is !== 'ktl266-lineo-sayfa' || y.kiraci !== kiraci) h.push('yedek dosyası bu iş ya da kiracı için değil')
  if (y?.ozet !== paketOzeti()) h.push('yedek bu paket özetiyle alınmamış')
  if (!Array.isArray(y?.satirlar) || y.satirlar.length !== 1 || y.satirlar[0]?.kod !== UST_KOD || y.satirlar[0]?.kolon !== 'icerik') h.push('yedekte tek satır (lineo icerik) beklenir')
  if (!kayit(y?.satirlar?.[0]?.onceki) || !kayit(y?.satirlar?.[0]?.yazilan)) h.push('yedekte önceki ve yazılan değer nesne olmalı')
  return h
}

/** Yazım sonrası: tablo satır sayısı aynı; hedef dışı her satır ve her kolon aynı; lineo.icerik beklenen değerde. */
export function sonDenetim(once, sonra, beklenenIcerik) {
  const h = []
  const yeni = new Map(sonra.map((s) => [s.id, s]))
  if (once.length !== sonra.length) h.push(`tablo satır sayısı ${once.length} → ${sonra.length}`)
  for (const e of once) {
    const y = yeni.get(e.id)
    if (!y) { h.push(`${e.kod}: satır yok`); continue }
    for (const k of Object.keys(e)) {
      if (k === 'updated_at') continue
      if (e.kod === UST_KOD && k === 'icerik') { if (!jsonbEsit(y.icerik, beklenenIcerik)) h.push('lineo: icerik beklenen değerde değil'); continue }
      if (!jsonbEsit(e[k], y[k])) h.push(`${e.kod}: beklenmeyen değişiklik (${k})`)
    }
  }
  return h
}

const baslikOzeti = (yol) => /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*\r?$/m.exec(readFileSync(yol, 'utf8'))?.[1]

export function yazimOnayi(a, ozet, env = process.env, betikYolu = BETIK) {
  if (!a.yaz) return
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan paket özetini verir)')
  if (a['beklenen-ozet'] !== ozet) throw new Error('YAZIM ONAYI YOK (verilen --beklenen-ozet bu paketin özetiyle eşleşmiyor: onaylanan paket değil)')
  const d = onayDurumu([a['geri-al'] ? '--rollback' : '--apply'], env, undefined, { isNo: betikIsNo(betikYolu) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  if (baslikOzeti(betikYolu) !== ozet) throw new Error('YAZIM ONAYI YOK (başlıktaki OPS-ONAY-MANIFEST-SHA256 paket özetiyle eşleşmiyor)')
}

export function argumanlar(argv) {
  const a = { yaz: false }
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].startsWith('--') ? argv[i].slice(2) : null
    if (ad === 'yaz') { a.yaz = true; continue }
    if (!ad || !['kiraci', 'cikti', 'geri-al', 'beklenen-ozet'].includes(ad)) throw new Error(`bilinmeyen argüman: ${argv[i]}`)
    const d = argv[++i]
    if (!d || d.startsWith('--')) throw new Error(`--${ad} değer ister`)
    a[ad] = d
  }
  return a
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  const { kiraci, cikti, yaz } = a
  const geriAl = a['geri-al']
  if (!kiraci || !cikti) throw new Error('Kullanım: --kiraci <uuid> --cikti <dizin> [yazım bayrağı --beklenen-ozet <sha256> | --geri-al <yedek.json> yazım bayrağı]')
  const ozet = paketOzeti()
  console.log(`Paket özeti (OPS-ONAY-MANIFEST-SHA256): ${ozet}`)
  yazimOnayi(a, ozet)
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json', Range: '0-999' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik, signal: AbortSignal.timeout(30000) })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''} ${g?.details ?? ''}`)
    return g
  }
  const k = encodeURIComponent(kiraci)
  const oku = (tablo) => istek(`${tablo}?select=*&tenant_id=eq.${k}&order=kod`)
  const yukle = (satirlar, kuru) => istek('rpc/katalog_yukle', { method: 'POST', body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: 'katalog_ust_aile', p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }) })

  const once = await oku('katalog_ust_aile')
  const canli = once.find((s) => s.kod === UST_KOD)
  if (!canli) throw new Error(`canlıda ${UST_KOD} üst ailesi yok`)

  let satir
  if (geriAl) {
    const y = JSON.parse(readFileSync(geriAl, 'utf8'))
    const yh = yedekDenetle(y, kiraci)
    if (yh.length) throw new Error(`YEDEK BU PAKETİN YEDEĞİ DEĞİL (geri alma yapılmaz)\n  ${yh.join('\n  ')}`)
    const karar = geriAlmaKarari(canli.icerik, y.satirlar[0].yazilan, y.satirlar[0].onceki)
    if (karar === 'dur') throw new Error('GERİ ALMA KİLİDİ: lineo canlı icerik ne yazılan ne yedek (paketten sonra değişmiş; geri alma yazılmaz)')
    if (karar === 'is-yok') return console.log('Geri alınacak satır yok (canlı zaten yedekteki hâlde).')
    satir = { kod: UST_KOD, icerik: y.satirlar[0].onceki }
  } else {
    const k1 = duzeltmeKarari(canli.icerik)
    if (k1.karar === 'dur') throw new Error(`ÖNCEKİ DEĞER KİLİDİ (yazılmaz): ${k1.sebep}`)
    if (k1.karar === 'zaten') return console.log('Hedef değerler zaten canlıda; hiçbir şey yazılmadı.')
    // Ön koşullar: seri canlıda yayında, sayfa görselleri yayında (HEAD).
    const seri = await istek(`katalog_aile?select=kod,durum&tenant_id=eq.${k}&kod=eq.vortice-lineo-es`)
    if (seri[0]?.durum !== 'yayinda') throw new Error('ÖN KOŞUL: vortice-lineo-es canlıda yayında değil (yazılmaz)')
    for (const n of GORSEL_SAYFALARI) {
      const adres = `https://medya.venthub.com.tr/katalog/lineo/z${n}.jpg`
      const r = await fetch(adres, { method: 'HEAD', signal: AbortSignal.timeout(30000) }).catch(() => null)
      if (!r?.ok) throw new Error(`ÖN KOŞUL: görsel yayında değil (${adres})`)
    }
    satir = { kod: UST_KOD, icerik: k1.yeni }
  }
  console.log(`HEDEF: lineo icerik.katalogModu.sayfa · ${JSON.stringify(geriAl ? 'geri alma' : HEDEF)}`)
  const kuru = await yukle([satir], true)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  const sorun = raporDenetle(kuru, 'icerik', 1)
  if (sorun.length) throw new Error(`KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
  if (!yaz) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')

  mkdirSync(cikti, { recursive: true })
  const damga = new Date().toISOString().replace(/[:.]/g, '-')
  let yedekDosyasi = geriAl
  if (!geriAl) {
    yedekDosyasi = join(cikti, `yedek-ktl266-lineo-sayfa-${damga}.json`)
    writeFileSync(yedekDosyasi, JSON.stringify({ is: 'ktl266-lineo-sayfa', kiraci, ozet, satirlar: [{ tablo: 'katalog_ust_aile', kod: UST_KOD, kolon: 'icerik', onceki: canli.icerik, yazilan: satir.icerik }] }, null, 1))
    console.log(`Yedek: ${yedekDosyasi}`)
  }
  try {
    const r = await yukle([satir], false)
    writeFileSync(join(cikti, `${geriAl ? 'geri-alma' : 'yazim'}-ktl266-lineo-sayfa-${damga}.json`), JSON.stringify(r, null, 1))
    const son = sonDenetim(once, await oku('katalog_ust_aile'), satir.icerik)
    if (son.length) throw new Error(`YAZILDI ama son denetim uyarıyor\n  ${son.join('\n  ')}`)
    console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(r.ozet)} · yalnız lineo icerik.katalogModu.sayfa (ve updated_at) değişti.`)
  } catch (e) {
    throw new Error(`${e.message}\nDİKKAT: satır YAZILMIŞ OLABİLİR. Önce yazım bayrağı olmadan yeniden koşup mevcut değeri okuyun. Geri alma yedeği: ${yedekDosyasi}`)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message, e.cause?.code ?? ''); process.exit(1) })
}
