#!/usr/bin/env node
/**
 * KTL-176: iki serinin (vortice-lineo-quiet, vortice-vort-commercial-in-line-circular) `katalog_aile.seri_kaydi` jsonb alanını
 * yazar: seri sayfasındaki Hangisi / Yapı / Aksesuar / Ayrıntı / SSS bölümleri. Kaynak: prototip dosyaları
 * (`veri/seri-kaydi-<kod>.json`, kök anahtar = aile kodu). Başka tabloya ve başka kolona dokunmaz.
 *
 * ÖN KOŞUL: ALTYAPI'nın migration'ı (katalog_aile.seri_kaydi) canlıda olmalı. Kolon yokken betik kuru koşuyu BAŞLATMAZ ve
 * nedenini yazar. Tek yazım yolu `katalog_yukle` RPC'sidir (karar 413); varsayılan KURU KOŞU, `--yaz` yalnız OPS'ta.
 *
 * GÖRSEL YOLLARI: prototipte `gorsel/...` göreli yolu duran görseller medyaya (https://medya.venthub.com.tr/...) yüklenmeden
 * canlıda kırık olur. Göreli yol `GORSEL_ADRESI` ile medya adresine çevrilir ve adresin medyada gerçekten var olduğu HEAD ile
 * denetlenir (yükleme: seri-gorsel-r2-yukle.mjs). Çevrilemeyen ya da henüz yüklenmemiş görselin kendisi `--yaz`da kayıttan ÇIKARILIR
 * (görselli dizi öğesi diziden, görselli alan nesneden; paket reddedilmez); kuru koşu hangilerinin atlanacağını listeler.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/katalog-seri-kaydi.mjs --kiraci <uuid> --cikti <dizin> [--yaz] [--geri-al <yedek.json>]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { nesneVarMi, SERI_GORSELLERI, TABAN } from './seri-gorsel-r2-yukle.mjs'
import { jsonbEsit } from './jsonb-esit.mjs'
import { atlandiDurdur, atlandiHatalari } from '../db/product-data/atlandi-denetimi.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const TABLO = 'katalog_aile'
export const KOLON = 'seri_kaydi'
export const AILELER = ['vortice-lineo-quiet', 'vortice-vort-commercial-in-line-circular']
export const MEDYA = 'https://medya.venthub.com.tr'
/** Göreli prototip yolu → medya adresi. Dosya yüklenip adresi doğrulanınca buraya yazılır (şimdilik boş: görseller yüklenmedi). */
export const GORSEL_ADRESI = Object.fromEntries(SERI_GORSELLERI.map((g) => [g.goreli, TABAN + g.anahtar]))

export const veriOku = (kod, dizin = join(BURASI, 'veri')) => {
  const d = JSON.parse(readFileSync(join(dizin, `seri-kaydi-${kod}.json`), 'utf8'))
  if (!d[kod] || typeof d[kod] !== 'object') throw new Error(`${kod}: kök anahtar bulunamadı`)
  return d[kod]
}

/** `gorsel` yalnız DİZGE olduğunda yol sayılır (KTL-190 `kesit.gorsel`); `bloklar[].gorsel` nesnedir ve içindeki `src` zaten taranır. */
const GORSEL_ANAHTARLARI = new Set(['src', 'dosya', 'gorsel'])
/** Kayıttaki tüm görsel yolu alanlarını gezer; her biri için (yol) döner. */
export function gorselYollari(o, cikti = []) {
  if (Array.isArray(o)) o.forEach((x) => gorselYollari(x, cikti))
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) {
    if (GORSEL_ANAHTARLARI.has(k) && typeof v === 'string') cikti.push(v)
    else gorselYollari(v, cikti)
  }
  return cikti
}

/**
 * Göreli yolları tabloyla medya adresine çevirir; çevrilemeyenleri döner. `yuklu`: medyada gerçekten bulunan adresler (null = denetleme).
 * `atla` açıksa çevrilemeyen görselin kendisi kayıttan çıkarılır (görselli dizi öğesi diziden, görselli alan nesneden); başka alan değişmez.
 */
export function gorselleriCoz(kayit, tablo = GORSEL_ADRESI, { yuklu = null, atla = false } = {}) {
  const cozulemeyen = []
  const COZ = Symbol('atla')
  const coz = (v) => {
    if (v.startsWith(`${MEDYA}/`)) return yuklu && !yuklu.has(v) ? null : v
    const adres = tablo[v]
    return adres && (!yuklu || yuklu.has(adres)) ? adres : null
  }
  const gez = (o) => {
    if (Array.isArray(o)) return o.map(gez).filter((x) => x !== COZ)
    if (o && typeof o === 'object') {
      const cikti = {}
      for (const [k, v] of Object.entries(o)) {
        if (GORSEL_ANAHTARLARI.has(k) && typeof v === 'string') {
          const adres = coz(v)
          if (adres) { cikti[k] = adres; continue }
          cozulemeyen.push(v)
          if (atla) return COZ
          cikti[k] = v
        } else {
          const g = gez(v)
          if (g === COZ) { if (!atla) cikti[k] = v; continue }
          cikti[k] = g
        }
      }
      return cikti
    }
    return o
  }
  const sonuc = gez(kayit)
  return { kayit: sonuc === COZ ? null : sonuc, cozulemeyen }
}

export const BOLUMLER = ['ozet', 'hangisi', 'bloklar', 'sss', 'kullanim']

/**
 * KTL-184: seri_kaydi nesnesinin İSTEĞE BAĞLI bölümleri (yeni kolon yok; zorunlu BOLUMLER'e girmez, yoksa hata vermez).
 *  - `iddia`: seri kısa iddia cümlesi, `{tr, en}` (tek cümle, ör. "Sessiz çalışan, karma akışlı kanal fanı").
 *  - `aksesuar`: `{kaynak?: {tr,en}, ogeler: [{b: {tr,en}, t: {tr,en}}]}`; `ogeler` boş olamaz. Biçim bloklar[].ogeler ile aynıdır;
 *    prototipte aynı içerik "Aksesuarlar" bloğundadır, ayrı bölüm yalnız sayfanın aksesuar şeridi için kullanılır.
 *  - `kesit` (KTL-190): yapı kesiti görseli ve üzerindeki işaretler: `{baslik?: {tr,en}, gorsel, alt: {tr,en}, isaretler: [{x, y, ad: {tr,en}, aciklama: {tr,en}}]}`.
 *    `gorsel` prototip yolu ("gorsel/…png") ya da medya adresidir; çözülmeyen görselin kendisi `--yaz`da kayıttan çıkarılır (bölüm olarak atlanır).
 *    `x`, `y` görsel üzerinde yüzdedir (0-100). `isaretler` boş olamaz.
 *  - `ozetMetin` (KTL-192): prototipteki seri özet paragrafı ve sınır cümlesi: `{metin: {tr,en}, sinir?: {tr,en}}`; `ozet` (ölçü tablosu) dizisinden ayrıdır.
 * Biçim bozuksa paket reddedilir (kuru koşudan önce).
 */
export const ISTEGE_BAGLI_BOLUMLER = ['aksesuar', 'iddia', 'kesit', 'ozetMetin']
const ikiDil = (v) => v && typeof v === 'object' && ['tr', 'en'].every((d) => typeof v[d] === 'string' && v[d].trim())
export function istegeBagliDenetle(k) {
  const h = []
  if (k.iddia !== undefined && !ikiDil(k.iddia)) h.push('iddia: {tr, en} dolu iki metin olmalı')
  if (k.aksesuar !== undefined) {
    const a = k.aksesuar
    if (!a || typeof a !== 'object' || !Array.isArray(a.ogeler) || !a.ogeler.length) h.push('aksesuar: ogeler dolu dizi olmalı')
    else {
      if (a.kaynak !== undefined && !ikiDil(a.kaynak)) h.push('aksesuar.kaynak: {tr, en} olmalı')
      a.ogeler.forEach((o, i) => { if (!ikiDil(o?.b) || !ikiDil(o?.t)) h.push(`aksesuar.ogeler[${i}]: b ve t {tr, en} olmalı`) })
    }
  }
  if (k.ozetMetin !== undefined) {
    const o = k.ozetMetin
    if (!o || typeof o !== 'object' || Array.isArray(o)) h.push('ozetMetin: nesne olmalı')
    else {
      if (!ikiDil(o.metin)) h.push('ozetMetin.metin: {tr, en} dolu iki metin olmalı')
      if (o.sinir !== undefined && !ikiDil(o.sinir)) h.push('ozetMetin.sinir: {tr, en} olmalı')
    }
  }
  if (k.kesit !== undefined) {
    const s = k.kesit
    if (!s || typeof s !== 'object' || Array.isArray(s)) h.push('kesit: nesne olmalı')
    else {
      if (s.baslik !== undefined && !ikiDil(s.baslik)) h.push('kesit.baslik: {tr, en} olmalı')
      if (typeof s.gorsel !== 'string' || !s.gorsel.trim()) h.push('kesit.gorsel: dolu dizge olmalı')
      if (!ikiDil(s.alt)) h.push('kesit.alt: {tr, en} dolu iki metin olmalı')
      if (!Array.isArray(s.isaretler) || !s.isaretler.length) h.push('kesit.isaretler: dolu dizi olmalı')
      else {
        s.isaretler.forEach((i, n) => {
          const yuzde = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100
          if (!yuzde(i?.x) || !yuzde(i?.y)) h.push(`kesit.isaretler[${n}]: x ve y 0-100 arası sayı olmalı`)
          if (!ikiDil(i?.ad) || !ikiDil(i?.aciklama)) h.push(`kesit.isaretler[${n}]: ad ve aciklama {tr, en} olmalı`)
        })
      }
    }
  }
  return h
}

/** Pakete girecek satırlar: aile kodu → seri_kaydi. Zorunlu bölümler yoksa durur. */
export function satirlariKur(aileKimlikleri, okuyucu = veriOku, tablo = GORSEL_ADRESI, gorselSecenek = {}) {
  const eksik = AILELER.filter((k) => !aileKimlikleri[k])
  if (eksik.length) throw new Error(`canlıda olmayan aile: ${eksik.join(', ')}`)
  const cozulemeyen = []
  const satirlar = AILELER.map((kod) => {
    const k = okuyucu(kod)
    const yok = BOLUMLER.filter((b) => !Array.isArray(k[b]) || !k[b].length)
    if (yok.length) throw new Error(`${kod}: boş ya da eksik bölüm: ${yok.join(', ')}`)
    const bozuk = istegeBagliDenetle(k)
    if (bozuk.length) throw new Error(`${kod}: ${bozuk.join('; ')}`)
    const c = gorselleriCoz(k, tablo, gorselSecenek)
    cozulemeyen.push(...c.cozulemeyen.map((y) => `${kod}: ${y}`))
    return { kod, [KOLON]: c.kayit }
  })
  return { satirlar, cozulemeyen }
}

/** Kuru koşu raporu: yalnız 2 satır, 0 hata, silme/ekleme yok, hedef dışı kolon yok. */
export function raporDenetle(rapor, adet) {
  const h = []
  const o = rapor.ozet ?? {}
  if (!rapor.ok || o.hata) {
    for (const s of rapor.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== adet) h.push(`satır sayısı ${o.toplam}, beklenen ${adet}`)
  h.push(...atlandiHatalari(o))
  if (o.sil) h.push(`${o.sil} satır siliniyor`)
  if (o.ekle) h.push(`${o.ekle} satır ekleniyor (yalnız güncelleme beklenir)`)
  for (const s of rapor.satirlar ?? []) {
    const fazla = Object.keys(s.fark ?? {}).filter((k) => k !== KOLON && k !== 'kod')
    if (fazla.length) h.push(`satır ${s.sira}: hedef dışı kolon değişiyor: ${fazla.join(', ')}`)
  }
  return h
}

const DEGERLI = ['kiraci', 'cikti', 'geri-al']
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

async function main() {
  const a = argumanlar(process.argv.slice(2))
  const { kiraci, cikti, yaz } = a
  if (!kiraci || !cikti) throw new Error('Kullanım: --kiraci <uuid> --cikti <dizin> [--yaz] [--geri-al <yedek.json>]')
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik, signal: AbortSignal.timeout(20000) })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''}`)
    return g
  }
  const yukle = (satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: TABLO, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })
  const kodlar = AILELER.join(',')
  try { await istek(`${TABLO}?select=${KOLON}&limit=1`) } catch (e) {
    throw new Error(`${TABLO}.${KOLON} kolonu canlıda yok (ALTYAPI migration'ı uygulanmadı): kuru koşu başlatılmadı. ${e.message}`)
  }
  const oku = () => istek(`${TABLO}?select=id,kod,${KOLON}&tenant_id=eq.${encodeURIComponent(kiraci)}&kod=in.(${kodlar})`)
  const once = await oku()
  const kimlik = Object.fromEntries(once.map((x) => [x.kod, x.id]))
  const geriAl = a['geri-al']
  let satirlar
  let cozulemeyen = []
  if (geriAl) {
    const y = JSON.parse(readFileSync(geriAl, 'utf8'))
    if (y.tablo !== TABLO || y.kiraci !== kiraci || !Array.isArray(y.satirlar)) throw new Error('yedek dosyası bu iş ya da kiracı için değil')
    satirlar = y.satirlar.map((s) => ({ kod: s.kod, [KOLON]: s[KOLON] ?? null }))
  } else {
    const yuklu = new Set()
    for (const adres of Object.values(GORSEL_ADRESI)) if (await nesneVarMi(adres.slice(TABAN.length))) yuklu.add(adres)
    ;({ satirlar, cozulemeyen } = satirlariKur(kimlik, veriOku, GORSEL_ADRESI, { yuklu, atla: true }))
  }

  console.log(`${geriAl ? 'GERİ ALMA' : 'HEDEF'}: ${TABLO}.${KOLON} · ${satirlar.length} satır · ${yaz ? 'YAZIM' : 'KURU KOŞU'}`)
  if (cozulemeyen.length) console.log(`UYARI: ${cozulemeyen.length} görsel medyada yok ya da adresi çevrilemedi; kayıttan ÇIKARILDI (kuru koşu ve yazım aynı yükü taşır):\n  ${cozulemeyen.join('\n  ')}`)
  const kuru = await yukle(satirlar, true)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  const sorun = raporDenetle(kuru, satirlar.length)
  if (sorun.length) throw new Error(`KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
  if (!yaz) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')

  mkdirSync(cikti, { recursive: true })
  const damga = new Date().toISOString().replace(/[:.]/g, '-')
  const yedek = join(cikti, `yedek-${TABLO}-${KOLON}-${damga}.json`)
  if (!geriAl) writeFileSync(yedek, JSON.stringify({ tablo: TABLO, kiraci, satirlar: once }, null, 1))
  console.log(geriAl ? 'Geri alma: yedek yeniden yazılmadı.' : `Yedek: ${yedek}`)
  const r = await yukle(satirlar, false)
  writeFileSync(join(cikti, `yazim-${TABLO}-${KOLON}-${damga}.json`), JSON.stringify(r, null, 1))
  const sonra = await oku()
  const yanlis = satirlar.filter((s) => !jsonbEsit(sonra.find((x) => x.kod === s.kod)?.[KOLON], s[KOLON]))
  if (yanlis.length) throw new Error(`YAZILDI ama ${yanlis.length} satır istenen değerde değil (yedek: ${yedek})`)
  atlandiDurdur(r.ozet)
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(r.ozet)}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
