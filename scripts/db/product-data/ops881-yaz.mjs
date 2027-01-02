#!/usr/bin/env node
/**
 * OPS-881 (kart KTL-262): 41 kataloğun `katalogModu` kaydı. Üst ailesi olan 13 katalogda `katalog_ust_aile.icerik.katalogModu`, ailesiz 28 tek seride
 * `katalog_aile.seri_kaydi.katalogModu` (biçim Lineo OPS-825 ile aynı). Yalnız boş anahtar: katalogModu dolu satıra, `icerik`i boş üst aileye (önce OPS-880 yazılmalı)
 * ve zemin görselleri henüz yayında olmayan hedefe dokunulmaz, listelenir. Canlı değer korunur, yalnız `katalogModu` eklenir. Kurallar `ops881-kurallar.mjs`.
 * Zemin görselleri `katalog-modu-gorsel-r2-yukle.mjs` ile yüklenir (aynı onay no); YAZIM görsellerden SONRA koşulur, yazımda eksik görsel DUR demektir.
 *
 * OPS-ONAY-NO: 881
 * OPS-ONAY-MANIFEST-SHA256: 935e915b0b5f66f66c71dcd65f16f195095dfce946b88bcdc2cf5024e617a043
 * KAYNAK-DIZIN-SHA256: 1af071098f72838373da60e15dc00bad7259620c6fe60cb0693cf5ab9bc22f41
 * HARIC-SHA256: f2e025c7a9800d9bf885ddc7a02fe8316be3fd5a782782a4d62e411cb82cb5f2
 *
 * Tek canlı yazım yolu `katalog_yukle` RPC'sidir (karar 413). Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra.
 * Yazımdan önce yedek yazılır; geri alma: `--geri-al <yedek.json>` + yazım bayrağı.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ops881-yaz.mjs --kiraci <uuid> --kaynak <aile dizini> --cikti <dizin>
 *        [yazım bayrağı --beklenen-ozet <sha256> | --geri-al <yedek.json> yazım bayrağı]
 * Ortam: SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL), SUPABASE_SERVICE_ROLE_KEY.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { jsonbEsit } from '../../icerik-hatti/jsonb-esit.mjs'
import { raporDenetle } from '../../icerik-hatti/katalog-vitrin-alanlari.mjs'
import { LISTE_YOLU, listeOku, listeOzeti, nesneVarMi } from '../../icerik-hatti/katalog-modu-gorsel-r2-yukle.mjs'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { dizinOzeti, geriAlmaKarari, katalogModuKur, kilit, kmIhlalleri, paketOzeti, sha, yedekDenetle, yeniKolon } from './ops881-kurallar.mjs'

const BETIK = fileURLToPath(import.meta.url)
const HARIC_YOLU = join(BETIK, '..', 'ops881-haric.json')
const DEGERLI = ['kiraci', 'kaynak', 'cikti', 'geri-al', 'beklenen-ozet']
const TABLOLAR = { UST: { tablo: 'katalog_ust_aile', kolon: 'icerik' }, TEK: { tablo: 'katalog_aile', kolon: 'seri_kaydi' } }
export const ATLANAN_KATALOG = ['lineo']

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

/**
 * Kaynak dizinden hedefleri kurar. `liste` görsel listesinden gelen katalog adları (Lineo hariç); `ustKodlar` canlıdaki üst aile kodları.
 * Hariç dosyası: { giris: { "<katalog>": "<sebep>" } } — doğruluk kapısından geçemeyen giriş bloğu yazılmaz (alan isteğe bağlıdır).
 */
export function paketKur(dizin, liste, ustKodlar, haric) {
  const aileMetin = readFileSync(join(dizin, '_aileler.json'), 'utf8')
  const aileler = JSON.parse(aileMetin)
  const dosyalar = [{ ad: '_aileler.json', metin: aileMetin }]
  const hedefler = []
  const uyari = []
  const hata = []
  const adlar = [...new Set(liste.map((s) => s.katalog))].filter((k) => !ATLANAN_KATALOG.includes(k)).sort()
  for (const ad of adlar) {
    const trMetin = readFileSync(join(dizin, `${ad}.tr.json`), 'utf8')
    const enMetin = readFileSync(join(dizin, `${ad}.en.json`), 'utf8')
    dosyalar.push({ ad: `${ad}.tr.json`, metin: trMetin }, { ad: `${ad}.en.json`, metin: enMetin })
    const satir = aileler.find((x) => x[0] === ad)
    if (!satir) { hata.push(`${ad}: _aileler.json'da yok`); continue }
    const harita = Object.fromEntries(satir[3].map(([kod, slug]) => [slug, kod]))
    const trK = JSON.parse(trMetin).katalog
    const enK = JSON.parse(enMetin).katalog
    const { km, uyari: u, hata: h } = katalogModuKur(ad, trK, enK, harita)
    uyari.push(...u)
    hata.push(...h)
    if (!km) continue
    if (haric.giris?.[ad]) { delete km.giris; uyari.push(`${ad}: giris hariç (${haric.giris[ad]})`) }
    hata.push(...kmIhlalleri(km).map((x) => `${ad}: ${x}`))
    const sayfaSayisi = liste.filter((s) => s.katalog === ad).length
    if (km.toplam < sayfaSayisi) hata.push(`${ad}: toplam ${km.toplam}, yüklenen sayfa ${sayfaSayisi}`)
    const ust = ustKodlar.has(ad)
    if (!ust && satir[3].length !== 1) { hata.push(`${ad}: üst ailesi yok ve ${satir[3].length} seri var (tek seri beklenir)`); continue }
    hedefler.push({ ad, tur: ust ? 'UST' : 'TEK', ...TABLOLAR[ust ? 'UST' : 'TEK'], kod: ust ? ad : satir[3][0][0], km })
  }
  return { hedefler, dosyalar, uyari, hata }
}

/** Yazım sonrası: satır sayısı aynı; hedef dışındaki her satır birebir aynı; hedeflerde yalnız ilgili kolon (ve updated_at) değişti, beklenen değerde. */
export function sonDenetim(once, sonra, yazilan, kolon) {
  const h = []
  const yeni = new Map(sonra.map((s) => [s.id, s]))
  const beklenen = new Map(yazilan.map((x) => [x.kod, x.deger]))
  if (once.length !== sonra.length) h.push(`tablo satır sayısı ${once.length} → ${sonra.length}`)
  for (const e of once) {
    const y = yeni.get(e.id)
    if (!y) { h.push(`${e.kod}: satır yok`); continue }
    for (const k of Object.keys(e)) {
      if (k === 'updated_at') continue
      if (beklenen.has(e.kod) && k === kolon) { if (!jsonbEsit(y[k], beklenen.get(e.kod))) h.push(`${e.kod}: ${kolon} beklenen değerde değil`); continue }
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
  const listeMetin = readFileSync(LISTE_YOLU, 'utf8')
  const listeSha = listeOzeti(listeMetin)
  const liste = listeOku(listeMetin)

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
  const oku = (tablo) => istek(`${tablo}?select=*&tenant_id=eq.${encodeURIComponent(kiraci)}&order=kod`)
  const yukle = (tablo, satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: tablo, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })

  const onceTablo = { katalog_ust_aile: await oku('katalog_ust_aile'), katalog_aile: await oku('katalog_aile') }
  const ustKodlar = new Set(onceTablo.katalog_ust_aile.map((s) => s.kod))
  const { hedefler, dosyalar, uyari, hata } = paketKur(resolve(kaynak), liste, ustKodlar, haric)
  if (hata.length) throw new Error(`PAKET TUTARSIZ\n  ${hata.join('\n  ')}`)
  for (const u of uyari) console.log(`  UYARI: ${u}`)
  const kaynakSha = dizinOzeti(dosyalar)
  const ozet = paketOzeti(hedefler, kaynakSha, listeSha)
  console.log(`Kaynak dizin sha256: ${kaynakSha}\nHariç dosyası sha256: ${haricSha}\nGörsel liste sha256: ${listeSha}\nPaket özeti (OPS-ONAY-MANIFEST-SHA256): ${ozet}`)
  yazimOnayi(a, ozet, kaynakSha, haricSha)

  const yedekGirdi = geriAl ? JSON.parse(readFileSync(geriAl, 'utf8')) : undefined
  if (yedekGirdi) {
    const yh = yedekDenetle(yedekGirdi, kiraci)
    if (yh.length) throw new Error(`YEDEK BU PAKETİN YEDEĞİ DEĞİL (geri alma yapılmaz)\n  ${yh.join('\n  ')}`)
  }

  // Görsel kapısı: her hedefin tüm sayfa görselleri yayında mı (HEAD).
  const yayinda = new Map()
  const eksikSay = async (ad) => {
    let eksik = 0
    for (const s of liste.filter((x) => x.katalog === ad)) {
      if (!yayinda.has(s.adres)) yayinda.set(s.adres, await nesneVarMi(s.adres))
      if (!yayinda.get(s.adres)) eksik++
    }
    return eksik
  }

  const plan = []
  const atlanan = []
  const ihlal = []
  for (const h of hedefler) {
    const eksik = geriAl ? 0 : await eksikSay(h.ad)
    const k = kilit(h.tur, onceTablo[h.tablo], h.kod, eksik)
    if (k.karar === 'dur') ihlal.push(`${h.kod}: ${k.sebep}`)
    else if (k.karar === 'atla') atlanan.push(`${h.kod} (${h.tur}): ${k.sebep}`)
    else plan.push(h)
  }
  if (ihlal.length) throw new Error(`ÖNCEKİ DEĞER KİLİDİ (hiçbiri yazılmaz)\n  ${ihlal.join('\n  ')}`)
  console.log(`HEDEF ${hedefler.length} katalog (UST ${hedefler.filter((x) => x.tur === 'UST').length}, TEK ${hedefler.filter((x) => x.tur === 'TEK').length}) · yazılacak ${geriAl ? '(geri alma)' : plan.length} · atlanan ${atlanan.length}`)
  for (const x of atlanan) console.log(`  ATLANDI: ${x}`)
  if (yaz && !geriAl && atlanan.some((x) => /görsel|yayında değil/.test(x))) throw new Error('YAZIM DURDURULDU: zemin görselleri henüz yayında değil (önce görseller yüklenmeli)')

  const satirKur = (x) => {
    const canli = onceTablo[x.tablo].find((s) => s.kod === x.kod)
    return { kod: x.kod, [x.kolon]: yeniKolon(canli[x.kolon], x.km) }
  }
  // Kuru koşuda ön koşullar (880 yazılmış, görseller yayında) henüz sağlanmamış olabilir; RPC biçim denetimi yine de yapılsın diye
  // hedefler bu iki koşul yok sayılarak simüle edilir (yazım bayrağıyla koşulda simülasyon YOK, gerçek kilit geçerli).
  const simule = !yaz && !geriAl ? hedefler.filter((h) => kilit(h.tur, onceTablo[h.tablo].map((s) => ({ ...s, icerik: s.icerik ?? {} })), h.kod, 0).karar === 'yaz') : plan
  if (!yaz && !geriAl) console.log(`SİMÜLASYON (yalnız kuru koşu): ön koşullar yok sayılırsa ${simule.length} hedef yazılabilir`)
  const gruplar = { katalog_ust_aile: [], katalog_aile: [] }
  if (geriAl) {
    for (const s of yedekGirdi.satirlar) {
      const h = hedefler.find((x) => x.tablo === s.tablo && x.kod === s.kod)
      if (!h) throw new Error(`GERİ ALMA: ${s.kod} bu paketin hedefi değil`)
      const canli = onceTablo[s.tablo].find((x) => x.kod === s.kod)?.[s.kolon]
      const karar = geriAlmaKarari(canli, yeniKolon(s.onceki, h.km), s.onceki)
      if (karar === 'dur') throw new Error(`GERİ ALMA KİLİDİ: ${s.kod} canlı ${s.kolon} ne yazılan ne yedek (paketten sonra değişmiş; geri alma yazılmaz)`)
      if (karar === 'geri-al') gruplar[s.tablo].push({ kod: s.kod, [s.kolon]: s.onceki })
    }
  } else for (const x of simule) gruplar[x.tablo].push(satirKur(x))
  const toplamSatir = gruplar.katalog_ust_aile.length + gruplar.katalog_aile.length
  if (!toplamSatir) return console.log(geriAl ? 'Geri alınacak satır yok.' : 'Yazılacak hedef yok (hepsi atlandı).')

  for (const [tablo, satirlar] of Object.entries(gruplar)) {
    if (!satirlar.length) continue
    const kolon = tablo === 'katalog_ust_aile' ? 'icerik' : 'seri_kaydi'
    const kuru = await yukle(tablo, satirlar, true)
    console.log(`RPC kuru koşu ${tablo}: ${JSON.stringify(kuru.ozet)}`)
    const sorun = raporDenetle(kuru, kolon, satirlar.length)
    if (sorun.length) throw new Error(`KURU KOŞU REDDEDİLDİ (${tablo})\n  ${sorun.join('\n  ')}`)
  }
  if (!yaz) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')

  mkdirSync(cikti, { recursive: true })
  const damga = new Date().toISOString().replace(/[:.]/g, '-')
  let yedekDosyasi
  if (geriAl) {
    yedekDosyasi = geriAl
    console.log(`GERİ ALMA: yedek ${geriAl}; yeni yedek alınmaz.`)
  } else {
    yedekDosyasi = join(cikti, `yedek-ops881-${damga}.json`)
    const satirlar = plan.map((x) => ({ tablo: x.tablo, kod: x.kod, kolon: x.kolon, onceki: onceTablo[x.tablo].find((s) => s.kod === x.kod)[x.kolon] ?? null }))
    writeFileSync(yedekDosyasi, JSON.stringify({ is: 'ops881', kiraci, ozet, satirlar }, null, 1))
    console.log(`Yedek: ${yedekDosyasi}`)
  }
  const sonuclar = {}
  try {
    for (const [tablo, satirlar] of Object.entries(gruplar)) {
      if (!satirlar.length) continue
      const kolon = tablo === 'katalog_ust_aile' ? 'icerik' : 'seri_kaydi'
      sonuclar[tablo] = await yukle(tablo, satirlar, false)
      const sonra = await oku(tablo)
      const son = sonDenetim(onceTablo[tablo], sonra, satirlar.map((s) => ({ kod: s.kod, deger: s[kolon] })), kolon)
      if (son.length) throw new Error(`YAZILDI ama son denetim uyarıyor (${tablo})\n  ${son.join('\n  ')}`)
    }
  } catch (e) {
    throw new Error(`${e.message}\nDİKKAT: satırlar YAZILMIŞ OLABİLİR. Önce yazım bayrağı olmadan yeniden koşup mevcut değeri okuyun. Geri alma yedeği: ${yedekDosyasi}`)
  }
  writeFileSync(join(cikti, `${geriAl ? 'geri-alma' : 'yazim'}-ops881-${damga}.json`), JSON.stringify(sonuclar, null, 1))
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(Object.fromEntries(Object.entries(sonuclar).map(([t, s]) => [t, s.ozet])))} · yalnız katalogModu (ve updated_at) değişti.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message, e.cause?.code ?? ''); process.exit(1) })
}
