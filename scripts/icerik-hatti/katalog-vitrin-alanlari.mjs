#!/usr/bin/env node
/**
 * KTL-143/154…157/160: yeni sitenin vitrin alanlarını yazar (her koşuda tek alan); başka hiçbir kolona dokunmaz.
 *   --is logo : katalog_marka.logo_yol (7 marka) + logo dosyalarını R2'ye yükler (venthub-gorsel/marka/…).
 *   --is sira : katalog_kategori.sira (12 ana kategori, prototip sırası). ⚠ `sira` paket yazıcısının kümesine
 *               eklenmeden kuru koşu reddedilir (katalog_tablo_kurali: panel kolonu).
 *
 *   --is marka-ad   : katalog_marka.ad (görünen ad; UnoPIM etiketi, Flexiva prototipten).
 *   --is marka-sira : katalog_marka.sira (prototip sırası). ⚠ `sira` ile aynı koşul: migration gerekir.
 *   --is seri-kapak : katalog_aile.kapak_gorsel_yol (kapağı boş 4 seri; prototipin gösterdiği ilk model fotoğrafı).
 *   --is mekan-hikaye : uygulama_mahal.hikaye_gorsel + hikaye_tam (KTL-172; 3 mahal, prototipin görselleri).
 *   --is kategori-tanim : katalog_kategori.aciklama_tr + aciklama_en (KTL-169, GR-27): yalnız iki dili de boş kategoriye,
 *               prototipin kaynaklı `ne` cümlesi (`--kaynak-dizin`, grup-tanitim dosyası özetle sabit). Dolu tanıma dokunmaz.
 *   --is seri-adi   : katalog_aile.ad_tr + ad_en (yalnız yayındaki ve adı prototipten farklı seriler;
 *               `--kaynak-dizin` prototipin iki veri dosyasını verir, özetleri sabittir). UnoPIM'e dokunmaz.
 *
 * Tek yazım yolu `katalog_yukle` RPC'sidir (karar 413). Varsayılan KURU KOŞU; `--yaz` olmadan ne dosya yüklenir
 * ne satır yazılır. Yazımdan önce yedek dosyası yazılır; geri alma: `--is <…> --geri-al <yedek.json> --yaz`.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/katalog-vitrin-alanlari.mjs --is logo --kiraci <uuid> --cikti <dizin> [--yaz]
 * Ortam: SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL), SUPABASE_SERVICE_ROLE_KEY.
 * `--yaz` + `--is logo` ayrıca oturum açılmış wrangler ister (npx wrangler@4; API anahtarı yoktur).
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { jsonbEsit } from './jsonb-esit.mjs'
import { MARKA_ADLARI, SERI_KAPAKLARI, seriAdlari } from './katalog-m2-paket-kurallar.mjs'

export const MEDYA = 'https://medya.venthub.com.tr'
export const KOVA = 'venthub-gorsel'
export const LOGO_DIZINI = join(homedir(), 'Documents', 'venthub-devir-paketleri', 'ktl155-logo')

/** Prototipin kullandığı dosyalar (templates/_kart/katalog.js MARKA eşlemesi) ve özetleri (surec/bolme-plani.json ile aynı). */
export const LOGOLAR = {
  vortice: ['vortice-yatay.png', '3b4a2d580b7ba61b1564e8b04bf34e0dd1637a49a6a815f26fcf2b715767677c'],
  seat: ['seat.png', '47da9b8418ffa97b403e529c3f3b17acb8036707061ca7989b1cbebd31ae11d5'],
  avens: ['avens.svg', 'd455ba62e8a07f5f0e4d4145a4442b154936df1e327ba9adee27862bdc672079'],
  'nicotra-gebhardt': ['nicotra-gebhardt.webp', 'c431beabec71df21dbaae7ab84fe976f6fe4a44b61c53a520548622b5fe35e69'],
  danfoss: ['danfoss.svg', '1bf6e293d091916f8f23f9564cf0684c629fdde3f549acde93ddbf3b11bae3f3'],
  casals: ['casals.png', '931b9e02bb1b73e14fc0d077709757bd4c8dd9f895568de260525810a74d6e29'],
  flexiva: ['flexiva.png', 'ae18b0ca856063d421060ada5141fb76226233a11e0138586b5d3bac6ad95e21'],
}

/** Ana kategoriler, prototipin Ürünler menüsü sırasında (kod). Aralıklı sayı: panel araya satır koyabilsin. */
export const KATEGORI_SIRASI = [
  'konut', 'ticari-fan', 'acid-resistant-fans', 'smoke-exhaust-fans', 'jet-fans', 'atex-fans',
  'igk', 'isitici', 'dehumidifiers', 'perde', 'siginak', 'kontrol',
]

/** Markalar, prototipin sırasında (kod); MARKA_ADLARI ile aynı sıra. */
export const MARKA_SIRASI = Object.keys(MARKA_ADLARI)

const TUR = { '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' }
const IS = {
  logo: { tablo: 'katalog_marka', kolon: 'logo_yol' },
  sira: { tablo: 'katalog_kategori', kolon: 'sira' },
  'marka-ad': { tablo: 'katalog_marka', kolon: 'ad' },
  'marka-sira': { tablo: 'katalog_marka', kolon: 'sira' },
  'seri-kapak': { tablo: 'katalog_aile', kolon: 'kapak_gorsel_yol' },
  'seri-adi': { tablo: 'katalog_aile', kolon: ['ad_tr', 'ad_en'] },
  'mekan-hikaye': { tablo: 'uygulama_mahal', kolon: ['hikaye_gorsel', 'hikaye_tam'] },
  'kategori-tanim': { tablo: 'katalog_kategori', kolon: ['aciklama_tr', 'aciklama_en'] },
}

/**
 * KTL-172 · uygulama alanı sayfalarının hikâye görseli ve tam-genişlik bayrağı. Değerler prototipin
 * assets/veri/uygulama-alani.json dosyasından (sha256 f49a4c08…2604a): mahaller[].hikaye.gorsel ve .tam
 * (tam yazılmamışsa false). Üç dosya medya adresinde 22 Aralık'ta HEAD ile 200 döndü. Ofis, Spor ve spa, Banyo,
 * Mutfak, Havuz için kaynak görsel yok: yazılmaz, boş kalır.
 */
export const MEKAN_HIKAYE = {
  'endustriyel-tesis': [`${MEDYA}/mekan/endustriyel-tesis.webp`, false],
  'magaza-avm': [`${MEDYA}/mekan/magaza-avm.webp`, true],
  'bina-girisi': [`${MEDYA}/mekan/bina-girisi.webp`, true],
}
const sha = (b) => createHash('sha256').update(b).digest('hex')
const sec = (satir, kolon) => Object.fromEntries([].concat(kolon).map((k) => [k, satir[k]]))

/** Prototipin sunduğu dosyalarla bayt bayt aynı (16 Aralık 2026, onizleme.venthub.com.tr/vitrin/assets/veri/). */
export const ADLANDIRMA_KAYNAKLARI = {
  katalog: ['katalog-2026-10-04.json', '9a3b3624901dfd5175be25254ca58e87f6a988203678c2ed639b88f4c76c3fbc'],
  kartDili: ['kart-dili-veri-2026-10-23.json', '4cecc4fff4dea0933506d0cbd0f52f9d5020a30adec03134632222234d08b64c'],
}

export function prototipAdlari(dizin, oku = (yol) => readFileSync(yol)) {
  const v = Object.fromEntries(Object.entries(ADLANDIRMA_KAYNAKLARI).map(([ad, [dosya, beklenen]]) => {
    const icerik = oku(join(dizin, dosya))
    if (sha(icerik) !== beklenen) throw new Error(`${dosya}: özet uyuşmuyor; prototipin dosyası değil`)
    return [ad, JSON.parse(icerik.toString('utf8'))]
  }))
  return seriAdlari(v.katalog, v.kartDili)
}

/** KTL-169 (GR-27): prototipin grup tanıtım dosyası (Design-İçerik 2 Kasım 2026); `ne` kaynaklı tanım cümlesidir. */
export const TANITIM_KAYNAGI = ['grup-tanitim-2026-11-02.json', '7507eded48b60db04d0ffa125afebf69de295f736000d60de184603f51b16b1e']

export function prototipTanimlari(dizin, oku = (yol) => readFileSync(yol)) {
  const [dosya, beklenen] = TANITIM_KAYNAGI
  const icerik = oku(join(dizin, dosya))
  if (sha(icerik) !== beklenen) throw new Error(`${dosya}: özet uyuşmuyor; prototipin dosyası değil`)
  return JSON.parse(icerik.toString('utf8')).grup
}

const bosMetin = (v) => v === null || v === undefined || String(v).trim() === ''

/**
 * Yalnız iki dili de BOŞ olan kategori ve prototipte iki dilde kaynaklı `ne` cümlesi bulunan kategori yazılır.
 * Dolu tanımın üstüne yazılmaz; prototipten farklı dolu tanımlar `catismalar` olarak ayrıca döner (karar verilmez).
 */
export function tanimHedefleri(mevcut, grup) {
  const hedef = []
  const catisma = []
  for (const s of mevcut) {
    const ne = grup[s.kod]?.ne
    if (!ne?.tr || !ne?.en) continue
    if (bosMetin(s.aciklama_tr) && bosMetin(s.aciklama_en)) hedef.push({ kod: s.kod, aciklama_tr: ne.tr, aciklama_en: ne.en })
    else if (s.aciklama_tr !== ne.tr || s.aciklama_en !== ne.en) catisma.push({ kod: s.kod, canli_tr: s.aciklama_tr, prototip_tr: ne.tr })
  }
  return { hedef, catisma }
}

/** Yalnız yayındaki ve adı prototipten farklı seriler; prototipte adı olmayan dil mevcut değerinde kalır. */
export function adHedefleri(mevcut, adlar) {
  return mevcut.filter((s) => s.durum === 'yayinda' && adlar[s.kod]).flatMap((s) => {
    const ad_tr = adlar[s.kod].tr ?? s.ad_tr
    const ad_en = adlar[s.kod].en ?? s.ad_en
    return ad_tr === s.ad_tr && ad_en === s.ad_en ? [] : [{ kod: s.kod, ad_tr, ad_en }]
  })
}

/**
 * Logo dosyalarını okur, özetini sabitle karşılaştırır, içerik adresli anahtar üretir.
 * @param {string} dizin
 * @param {(yol: string) => Buffer} [oku]
 */
export function logoPlani(dizin, oku = (yol) => readFileSync(yol)) {
  return Object.entries(LOGOLAR).map(([kod, [dosya, beklenen]]) => {
    const yerel = join(dizin, dosya)
    const icerik = oku(yerel)
    const ozet = sha(icerik)
    if (ozet !== beklenen) throw new Error(`${dosya}: özet uyuşmuyor (${ozet.slice(0, 12)} ≠ ${beklenen.slice(0, 12)}); yüklenmez`)
    const uzanti = extname(dosya)
    const anahtar = `marka/${kod}-${ozet.slice(0, 16)}${uzanti}`
    return { kod, yerel, ozet, bayt: icerik.length, anahtar, tur: TUR[uzanti], url: `${MEDYA}/${anahtar}` }
  })
}

/** Yazılacak satırlar: yalnız iş anahtarı (kod) ve hedef kolon. */
export function hedefSatirlar(is, { plan, yedek, mevcut, adlar, grup } = {}) {
  if (yedek) return yedek.satirlar.map((s) => ({ kod: s.kod, ...sec(s, IS[is].kolon) }))
  if (is === 'seri-adi') return adHedefleri(mevcut, adlar)
  if (is === 'kategori-tanim') return tanimHedefleri(mevcut, grup).hedef
  if (is === 'logo') return plan.map((p) => ({ kod: p.kod, logo_yol: p.url }))
  if (is === 'seri-kapak') return Object.entries(SERI_KAPAKLARI).map(([kod, url]) => ({ kod, kapak_gorsel_yol: url }))
  if (is === 'mekan-hikaye') return Object.entries(MEKAN_HIKAYE).map(([kod, [hikaye_gorsel, hikaye_tam]]) => ({ kod, hikaye_gorsel, hikaye_tam }))
  if (is === 'marka-ad') return MARKA_SIRASI.map((kod) => ({ kod, ad: MARKA_ADLARI[kod] }))
  if (is === 'marka-sira') return MARKA_SIRASI.map((kod, i) => ({ kod, sira: (i + 1) * 10 }))
  return KATEGORI_SIRASI.map((kod, i) => ({ kod, sira: (i + 1) * 10 }))
}

/** Yedek bu işin, bu kiracının ve bu kolonun olmalı: üç kip aynı tabloyu kullanır, yanlış yedek sessizce boş geri alma olurdu. */
export function yedekDenetle(yedek, { tablo, kolon, kiraci }) {
  if (yedek.tablo !== tablo || yedek.kiraci !== kiraci) throw new Error('yedek dosyası bu iş ya da kiracı için değil')
  if (!yedek.satirlar?.length || yedek.satirlar.some((s) => !s.kod || [].concat(kolon).some((k) => !(k in s)))) {
    throw new Error(`yedek dosyası ${kolon} kolonunun yedeği değil`)
  }
}

/** Kuru koşu raporu yalnız hedef kolonu, yalnız mevcut satırda değiştiriyor olmalı. */
export function raporDenetle(rapor, kolon, adet) {
  const h = []
  const o = rapor.ozet ?? {}
  if (!rapor.ok || o.hata) {
    for (const s of rapor.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== adet) h.push(`satır sayısı ${o.toplam}, beklenen ${adet}`)
  if (o.ekle) h.push(`${o.ekle} satır EKLENİYOR (yalnız güncelleme beklenir)`)
  if (o.sil) h.push(`${o.sil} satır siliniyor`)
  for (const s of rapor.satirlar ?? []) {
    const fazla = Object.keys(s.fark ?? {}).filter((k) => ![].concat(kolon).includes(k))
    if (fazla.length) h.push(`satır ${s.sira}: hedef dışı kolon değişiyor: ${fazla.join(', ')}`)
  }
  return h
}

/** Yazım sonrası: hedef kolon istenen değerde; updated_at dışında hiçbir kolon ve hiçbir diğer satır değişmemiş. */
export function sonDenetim(once, sonra, hedef, kolon) {
  const h = []
  const yeni = new Map(sonra.map((s) => [s.id, s]))
  const kolonlar = [].concat(kolon)
  const istenen = new Map(hedef.map((s) => [s.kod, s]))
  if (once.length !== sonra.length) h.push(`tablo satır sayısı ${once.length} → ${sonra.length}`)
  for (const e of once) {
    const y = yeni.get(e.id)
    if (!y) { h.push(`${e.kod}: satır yok`); continue }
    for (const k of Object.keys(e)) {
      if (k === 'updated_at' || (kolonlar.includes(k) && istenen.has(e.kod))) continue
      if (!jsonbEsit(e[k], y[k])) h.push(`${e.kod}: beklenmeyen değişiklik (${k})`)
    }
    for (const k of istenen.has(e.kod) ? kolonlar : []) if (y[k] !== istenen.get(e.kod)[k]) h.push(`${e.kod}: ${k} yazılmamış`)
  }
  return h
}

const DEGERLI = ['is', 'kiraci', 'cikti', 'geri-al', 'logo-dizin', 'kaynak-dizin']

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

async function main() {
  const a = argumanlar(process.argv.slice(2))
  const { is, kiraci, cikti, yaz } = a
  const geriAl = a['geri-al']
  if (!IS[is] || !kiraci || !cikti) throw new Error('Kullanım: --is logo|sira|marka-ad|marka-sira|seri-kapak|seri-adi|mekan-hikaye|kategori-tanim (+ --kaynak-dizin) --kiraci <uuid> --cikti <dizin> [--yaz] [--geri-al <yedek.json>]')
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const { tablo, kolon } = IS[is]
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''} ${g?.details ?? ''}`)
    return g
  }
  const oku = () => istek(`${tablo}?select=*&tenant_id=eq.${encodeURIComponent(kiraci)}&order=kod`)
  const yukle = (satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: tablo, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })

  const yedekGirdi = geriAl ? JSON.parse(readFileSync(geriAl, 'utf8')) : undefined
  if (yedekGirdi) yedekDenetle(yedekGirdi, { tablo, kolon, kiraci })
  const plan = is === 'logo' && !geriAl ? logoPlani(a['logo-dizin'] ?? LOGO_DIZINI) : undefined
  if (is === 'seri-adi' && !geriAl && !a['kaynak-dizin']) throw new Error('--is seri-adi için --kaynak-dizin gerekli')
  const adlar = is === 'seri-adi' && !geriAl ? prototipAdlari(a['kaynak-dizin']) : undefined
  if (is === 'kategori-tanim' && !geriAl && !a['kaynak-dizin']) throw new Error('--is kategori-tanim için --kaynak-dizin gerekli')
  const grup = is === 'kategori-tanim' && !geriAl ? prototipTanimlari(a['kaynak-dizin']) : undefined
  const once = await oku()
  const hedef = hedefSatirlar(is, { plan, yedek: yedekGirdi, mevcut: once, adlar, grup })
  if (grup) {
    const { catisma } = tanimHedefleri(once, grup)
    for (const c of catisma) console.log(`  ÇATIŞMA (yazılmaz): ${c.kod} canlıda dolu tanım var; prototip cümlesi farklı`)
    for (const s of once) if (s.kademe === 1 && !grup[s.kod]?.ne?.tr && !s.aciklama_tr) console.log(`  KAYNAKSIZ (yazılmaz): ${s.kod} prototipte kaynaklı tanım yok`)
  }
  if (!hedef.length) return console.log('Fark yok; hiçbir şey yazılmadı.')
  const mevcut = new Map(once.map((s) => [s.kod, s]))
  const yok = hedef.filter((s) => !mevcut.has(s.kod)).map((s) => s.kod)
  if (yok.length) throw new Error(`canlıda olmayan kod: ${yok.join(', ')}`)

  console.log(`${geriAl ? 'GERİ ALMA' : 'HEDEF'}: ${tablo}.${[].concat(kolon).join('+')} · ${hedef.length} satır · ${yaz ? 'YAZIM' : 'KURU KOŞU'}`)
  for (const s of hedef) for (const k of [].concat(kolon)) console.log(`  ${s.kod}.${k}: ${JSON.stringify(mevcut.get(s.kod)[k])} → ${JSON.stringify(s[k])}`)
  for (const p of plan ?? []) console.log(`  dosya ${p.anahtar} · ${p.bayt} bayt · ${p.tur}`)

  const kuru = await yukle(hedef, true)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  const sorun = raporDenetle(kuru, kolon, hedef.length)
  if (sorun.length) throw new Error(`KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
  if (!yaz) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı ve yüklenmedi.')
  // Hedef zaten yazılıysa yeni yedek alınmaz: aksi hâlde yeni değerler "eski" diye kaydedilir.
  if (kuru.ozet.degismez === hedef.length) return console.log('Hedef değerler zaten canlıda; yedek alınmadı, hiçbir şey yazılmadı.')

  mkdirSync(cikti, { recursive: true })
  const damga = new Date().toISOString().replace(/[:.]/g, '-')
  const yedekDosyasi = join(cikti, `yedek-${tablo}-${[].concat(kolon).join('+')}-${damga}.json`)
  writeFileSync(yedekDosyasi, JSON.stringify({ tablo, kiraci, satirlar: hedef.map((s) => ({ kod: s.kod, ...sec(mevcut.get(s.kod), kolon) })) }, null, 1))
  console.log(`Yedek: ${yedekDosyasi}`)

  // Önce dosyalar; her biri medya adresinden geri okunup özeti doğrulanmadan satır yazılmaz.
  for (const p of plan ?? []) {
    const geriOku = async () => {
      const r = await fetch(p.url, { cache: 'no-store' })
      return r.ok ? sha(Buffer.from(await r.arrayBuffer())) : null
    }
    execFileSync('npx', ['--yes', 'wrangler@4', 'r2', 'object', 'put', `${KOVA}/${p.anahtar}`, '--file', `"${p.yerel}"`, '--remote', '--content-type', p.tur], { stdio: 'inherit', shell: true })
    const gelen = await geriOku()
    if (gelen !== p.ozet) throw new Error(`${p.url}: geri okuma ${gelen ? 'özet uyuşmuyor' : 'başarısız'}; satır yazılmadı`)
    console.log(`  yüklendi ve geri okundu: ${p.anahtar}`)
  }

  let r
  let son
  try {
    r = await yukle(hedef, false)
    writeFileSync(join(cikti, `yazim-${tablo}-${damga}.json`), JSON.stringify(r, null, 1))
    son = sonDenetim(once, await oku(), hedef, kolon)
  } catch (e) {
    throw new Error(`${e.message}\nDİKKAT: satırlar YAZILMIŞ OLABİLİR. Önce --yaz olmadan yeniden koşup mevcut değerleri okuyun. Geri alma yedeği: ${yedekDosyasi}`)
  }
  if (son.length) throw new Error(`YAZILDI ama son denetim uyarıyor (yedek: ${yedekDosyasi})\n  ${son.join('\n  ')}`)
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(r.ozet)} · yalnız ${[].concat(kolon).join(' ve ')} (ve updated_at) değişti.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
