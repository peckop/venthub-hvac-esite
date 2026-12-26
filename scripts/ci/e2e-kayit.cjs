#!/usr/bin/env node
/**
 * e2e-kayit.cjs — E2E Smoke'un anon katalog okumalarını günde bir kez KAYDEDİP sonra OYNATIR (ALT-460 madde 4).
 *
 * NİÇİN: `e2e-smoke.yml` her koşuda (günde ~onlarca) canlı Supabase'e bağlanır; `next build` (statik üretim) ve `next start` anon
 * katalog tablolarını (`/rest/v1/...`) baştan okur. Aynı yanıtlar günde bir kez kaydedilirse diğer koşular canlıya bu okumalar için
 * gitmez. Kapı GEVŞEMEZ: testler, beklentiler ve derleme aynıdır; yalnız aynı anon GET'in yanıtı canlı yerine kayıttan gelir.
 *
 * İKİ KİP (önceden `karar` alt komutuyla seçilir, çıktı `kip`):
 *   kaydet  kayıt yok / bayat (> 36 saat) / bozuk, ya da zamanlı ve elle koşu: HER ŞEY canlıdan okunur (bugünkü davranış) ve anon GET
 *           yanıtları diske yazılır. Koşu yeşil bitince `muhur` kaydı damgalar, iş akışı Actions önbelleğine yazar.
 *   oynat   taze kayıt var: anon GET yanıtı kayıtta varsa kayıttan döner. Kayıtta YOKSA (PR bir sorguyu değiştirdi) canlıya gidilir ve
 *           sayılır (`ozet`); sessiz atlama yok.
 *
 * NEYİ OYNATIR (hepsi birden): GET/HEAD · Supabase kökeni · `/rest/v1/` · yetki başlığı yok ya da anon anahtar. Kullanıcı jetonlu
 * (admin, sepet, ödeme), `/auth/`, `/storage/`, `/functions/` ve yazma isteklerine HİÇ dokunulmaz. Yalnız 2xx yanıt kaydedilir.
 *
 * KULLANIM
 *   --require ile ön yükleme (Node işlemleri: next build, next start): E2E_KAYIT_KIP=kaydet|oynat, E2E_KAYIT_DIZIN=<dizin>
 *   node scripts/ci/e2e-kayit.cjs karar <dizin> [azami_saat]   → kip, neden (GITHUB_OUTPUT) ve gerekirse dizini temizler
 *   node scripts/ci/e2e-kayit.cjs muhur <dizin>                → kayıt sayısı > 0 ise manifest.json yazar (muhurlu=true|false)
 *   node scripts/ci/e2e-kayit.cjs ozet  <dizin>                → kayıttan/canlıdan sayısı (GITHUB_STEP_SUMMARY)
 */
'use strict'

const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const AZAMI_SAAT_VARSAYILAN = 36
/** Yanıttan atılan başlıklar: gövde çözülmüş gelir, bu başlıklar artık yanlış olur. */
const ATILAN_BASLIKLAR = new Set(['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'set-cookie', 'keep-alive'])
/** Anahtara giren istek başlıkları: yanıtı değiştirenler (PostgREST şema profili, sayım, aralık). */
const ANAHTAR_BASLIKLARI = ['accept', 'accept-profile', 'prefer', 'range', 'range-unit']

function kayitDizini(dizin) {
  return path.join(dizin, 'kayit')
}

function sha(metin) {
  return crypto.createHash('sha256').update(metin).digest('hex')
}

/** İstek anahtarı: yöntem + tam adres + yanıtı etkileyen başlıklar. Aynı istek aynı anahtar; sırası/büyük harf etkisiz. */
function anahtarUret(yontem, adres, basliklar) {
  const secilen = ANAHTAR_BASLIKLARI.map((ad) => `${ad}=${basliklar.get(ad) ?? ''}`)
  return sha(JSON.stringify([yontem.toUpperCase(), adres, secilen]))
}

function girdiAyrinti(girdi, secenek) {
  const istek = typeof Request !== 'undefined' && girdi instanceof Request ? girdi : null
  const adres = istek ? istek.url : String(girdi instanceof URL ? girdi.href : girdi)
  const yontem = String(secenek?.method ?? istek?.method ?? 'GET').toUpperCase()
  const basliklar = new Headers(secenek?.headers ?? (istek ? istek.headers : undefined))
  return { adres, yontem, basliklar }
}

/** Bu istek anon katalog okuması mı? (kök, yol, yöntem ve yetki). Dışarıdan alınan her değer dar karşılaştırılır. */
function anonOkumaMi({ adres, yontem, basliklar }, supabaseUrl, anonAnahtar) {
  if (!supabaseUrl || !anonAnahtar) return false
  if (yontem !== 'GET' && yontem !== 'HEAD') return false
  let url
  let kok
  try {
    url = new URL(adres)
    kok = new URL(supabaseUrl)
  } catch {
    return false
  }
  if (url.origin !== kok.origin) return false
  if (!url.pathname.startsWith('/rest/v1/')) return false
  const yetki = basliklar.get('authorization')
  if (yetki && yetki !== `Bearer ${anonAnahtar}`) return false
  const apikey = basliklar.get('apikey')
  if (apikey && apikey !== anonAnahtar) return false
  return true
}

function dosyaYolu(dizin, anahtar) {
  return path.join(kayitDizini(dizin), `${anahtar}.json`)
}

function kayitYaz(dizin, anahtar, yanit, govdeBuf) {
  const basliklar = {}
  yanit.headers.forEach((deger, ad) => {
    if (!ATILAN_BASLIKLAR.has(ad.toLowerCase())) basliklar[ad] = deger
  })
  const icerik = JSON.stringify({ durum: yanit.status, basliklar, govde: govdeBuf.toString('base64') })
  fs.mkdirSync(kayitDizini(dizin), { recursive: true })
  const hedef = dosyaYolu(dizin, anahtar)
  const gecici = `${hedef}.${process.pid}.tmp`
  fs.writeFileSync(gecici, icerik)
  fs.renameSync(gecici, hedef) // aynı anahtarı yazan iki süreç birbirini bozmaz: aynı içerik, atomik yer değiştirme
}

function kayitOku(dizin, anahtar) {
  const yol = dosyaYolu(dizin, anahtar)
  if (!fs.existsSync(yol)) return null
  let o
  try {
    o = JSON.parse(fs.readFileSync(yol, 'utf8'))
  } catch (hata) {
    throw new Error(`e2e-kayit: kayıt dosyası bozuk (${path.basename(yol)}): ${hata.message}; kayıt silinip yeniden üretilmeli`)
  }
  if (typeof o?.durum !== 'number' || typeof o?.govde !== 'string') throw new Error(`e2e-kayit: kayıt dosyası biçimi geçersiz (${path.basename(yol)})`)
  return o
}

function yanitKur(o, yontem) {
  const govde = yontem === 'HEAD' || o.durum === 204 ? null : Buffer.from(o.govde, 'base64')
  return new Response(govde, { status: o.durum, headers: o.basliklar })
}

/** Sayacı artırır ve (varsa) yazım kancasını çağırır. */
function say(ayar, ad) {
  ayar.sayac[ad] += 1
  if (typeof ayar.degisti === 'function') ayar.degisti()
}

/**
 * fetch sarmalayıcısı. `asil` gerçek fetch, `ayar` {kip, dizin, supabaseUrl, anonAnahtar, sayac}. Sınanabilir olsun diye dışa açıktır.
 */
function sarmala(asil, ayar) {
  return async function e2eKayitFetch(girdi, secenek) {
    const ayrinti = girdiAyrinti(girdi, secenek)
    if (!anonOkumaMi(ayrinti, ayar.supabaseUrl, ayar.anonAnahtar)) return asil(girdi, secenek)
    const anahtar = anahtarUret(ayrinti.yontem, ayrinti.adres, ayrinti.basliklar)
    if (ayar.kip === 'oynat') {
      const o = kayitOku(ayar.dizin, anahtar)
      if (o) {
        say(ayar, 'kayittan')
        return yanitKur(o, ayrinti.yontem)
      }
      say(ayar, 'canli')
      return asil(girdi, secenek)
    }
    // kaydet: canlıdan oku, 2xx ise yaz
    const yanit = await asil(girdi, secenek)
    say(ayar, 'canli')
    if (yanit.ok) {
      const buf = Buffer.from(await yanit.clone().arrayBuffer())
      kayitYaz(ayar.dizin, anahtar, yanit, buf)
      say(ayar, 'kaydedilen')
    }
    return yanit
  }
}

function sayacYaz(dizin, sayac) {
  try {
    fs.mkdirSync(dizin, { recursive: true })
    const hedef = path.join(dizin, `sayac-${process.pid}.json`)
    const gecici = `${hedef}.tmp`
    fs.writeFileSync(gecici, JSON.stringify(sayac))
    fs.renameSync(gecici, hedef) // atomik: yarım dosya okunmaz
  } catch {
    // sayaç yalnız ölçümdür; yazılamazsa test akışı bozulmaz
  }
}

/**
 * Sayaç yazımı `exit`e BAĞLI DEĞİL: `next build` işçileri ve `next start` sinyalle öldürülünce `exit` hiç ateşlenmez (ALT-460 m4, CI ölçümü:
 * kayıt 258 yanıt yazılmış, özet 0 süreç). İlk değişimde hemen yazılır, sonrasında en fazla ~250 ms'de bir (senkron, atomik); SIGKILL en çok son
 * 250 ms'lik değişimi kaybettirir. `exit`te yine son bir yazım vardır.
 */
function sayacKanca(dizin, sayac, aralikMs = 250) {
  let son = 0
  let zamanlayici = null
  return () => {
    const simdi = Date.now()
    if (simdi - son >= aralikMs) {
      son = simdi
      sayacYaz(dizin, sayac)
      return
    }
    if (zamanlayici) return
    zamanlayici = setTimeout(() => {
      zamanlayici = null
      son = Date.now()
      sayacYaz(dizin, sayac)
    }, aralikMs - (simdi - son))
    zamanlayici.unref()
  }
}

function yukle() {
  const kip = process.env.E2E_KAYIT_KIP
  const dizin = process.env.E2E_KAYIT_DIZIN
  if (!kip || !dizin) return // etkinleştirilmedi: hiçbir şey değişmez
  if (kip !== 'kaydet' && kip !== 'oynat') throw new Error(`e2e-kayit: E2E_KAYIT_KIP "${kip}" geçersiz (kaydet | oynat)`)
  if (typeof globalThis.fetch !== 'function') return
  const sayac = { kayittan: 0, canli: 0, kaydedilen: 0 }
  const ayar = {
    kip,
    dizin: path.resolve(dizin),
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anonAnahtar: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    sayac,
  }
  ayar.degisti = sayacKanca(ayar.dizin, sayac)
  globalThis.fetch = sarmala(globalThis.fetch.bind(globalThis), ayar)
  // Yüklendiğinin günlükten görünmesi için tek satır (sır yok: anahtar ve adres basılmaz).
  process.stderr.write(`[e2e-kayit] kip=${kip} dizin=${ayar.dizin} pid=${process.pid}\n`)
  process.on('exit', () => {
    if (sayac.kayittan + sayac.canli + sayac.kaydedilen > 0) sayacYaz(ayar.dizin, sayac)
  })
}

function cikti(ad, deger) {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${ad}=${deger}\n`)
  process.stdout.write(`${ad}=${deger}\n`)
}

function manifestYolu(dizin) {
  return path.join(dizin, 'manifest.json')
}

/** Kip kararı. `zorla` (zamanlı/elle koşu) ya da kayıt yok/bayat/bozuk ise kaydet; taze ise oynat. */
function karar(dizin, azamiSaat, simdi, zorla) {
  if (zorla) return { kip: 'kaydet', neden: 'zamanlı ya da elle koşu: kayıt yenilenir' }
  const yol = manifestYolu(dizin)
  if (!fs.existsSync(yol)) return { kip: 'kaydet', neden: 'kayıt yok' }
  let m
  try {
    m = JSON.parse(fs.readFileSync(yol, 'utf8'))
  } catch {
    return { kip: 'kaydet', neden: 'manifest bozuk' }
  }
  const t = Date.parse(m?.olusturma)
  if (!Number.isFinite(t)) return { kip: 'kaydet', neden: 'manifest tarihi okunamadı' }
  const yasSaat = (simdi - t) / 3_600_000
  if (yasSaat < -0.1) return { kip: 'kaydet', neden: 'manifest tarihi gelecekte' }
  if (yasSaat > azamiSaat) return { kip: 'kaydet', neden: `kayıt bayat (${yasSaat.toFixed(1)} saat > ${azamiSaat})` }
  if (!(m.kayit_sayisi > 0)) return { kip: 'kaydet', neden: 'manifest kayıt sayısı sıfır' }
  return { kip: 'oynat', neden: `kayıt taze (${yasSaat.toFixed(1)} saat, ${m.kayit_sayisi} yanıt)` }
}

function kayitSay(dizin) {
  const d = kayitDizini(dizin)
  return fs.existsSync(d) ? fs.readdirSync(d).filter((a) => a.endsWith('.json')).length : 0
}

function main(argv) {
  const [komut, dizinHam, ek] = argv
  if (!komut || !dizinHam) throw new Error('kullanım: e2e-kayit.cjs karar|muhur|ozet <dizin> [azami_saat]')
  const dizin = path.resolve(dizinHam)
  if (komut === 'karar') {
    const azami = Number(ek ?? AZAMI_SAAT_VARSAYILAN)
    if (!(azami > 0)) throw new Error(`geçersiz azami saat: ${ek}`)
    const zorla = process.env.E2E_KAYIT_ZORLA === '1'
    const k = karar(dizin, azami, Date.now(), zorla)
    if (!/e2e-kayit/.test(path.basename(dizin))) throw new Error(`güvenlik: dizin adı "e2e-kayit" içermiyor, silinmez: ${dizin}`)
    if (k.kip === 'kaydet') fs.rmSync(dizin, { recursive: true, force: true }) // bayat/yarım kayıt yeni kayda karışmasın
    else if (fs.existsSync(dizin)) {
      // önceki koşunun sayaçları bu koşunun özetine karışmasın
      for (const a of fs.readdirSync(dizin)) if (/^sayac-\d+\.json$/.test(a)) fs.rmSync(path.join(dizin, a))
    }
    cikti('kip', k.kip)
    cikti('neden', k.neden)
    process.stdout.write(`::notice title=e2e-kayit::kip=${k.kip}: ${k.neden}\n`)
    return
  }
  if (komut === 'muhur') {
    // Önbellek anahtarı DEĞİŞMEZDİR: kaydet kipi yeni benzersiz anahtar verir; oynat kipi geri yüklenen anahtarı verir (zaten var, kopya yazılmaz).
    if (process.env.E2E_KAYIT_KIP !== 'kaydet') {
      const geri = process.env.E2E_KAYIT_GERI_YUKLENEN
      if (!geri) throw new Error('e2e-kayit: oynat kipinde geri yüklenen önbellek anahtarı yok (cache-matched-key boş)')
      cikti('anahtar', geri)
      cikti('muhurlu', 'false') // oynat kipinde mevcut manifest AYNEN kalır (tarihi yenilenmez: bayatlama sayacı sıfırlanmaz)
      return
    }
    const yeni = process.env.E2E_KAYIT_YENI_ANAHTAR
    if (!yeni) throw new Error('e2e-kayit: kaydet kipinde yeni önbellek anahtarı verilmedi (E2E_KAYIT_YENI_ANAHTAR)')
    cikti('anahtar', yeni)
    if (!/e2e-kayit/.test(path.basename(dizin))) throw new Error(`güvenlik: dizin adı "e2e-kayit" içermiyor: ${dizin}`)
    const n = kayitSay(dizin)
    if (n === 0) {
      // Boş kayıt önbelleğe girmesin: bugünün anahtarını boş bir kayıtla kilitlemek sonraki koşuları kayıtsız bırakırdı.
      fs.rmSync(dizin, { recursive: true, force: true })
      cikti('muhurlu', 'false')
      process.stdout.write('::warning title=e2e-kayit::kayıt dizini boş, damgalanmadı ve önbelleğe girmeyecek (anon katalog okuması yakalanmadı)\n')
      return
    }
    fs.mkdirSync(dizin, { recursive: true })
    fs.writeFileSync(manifestYolu(dizin), JSON.stringify({ olusturma: new Date().toISOString(), kayit_sayisi: n }))
    cikti('muhurlu', 'true')
    return
  }
  if (komut === 'ozet') {
    const toplam = { kayittan: 0, canli: 0, kaydedilen: 0 }
    const dosyalar = fs.existsSync(dizin) ? fs.readdirSync(dizin).filter((a) => /^sayac-\d+\.json$/.test(a)) : []
    for (const d of dosyalar) {
      try {
        const o = JSON.parse(fs.readFileSync(path.join(dizin, d), 'utf8'))
        for (const k of Object.keys(toplam)) toplam[k] += Number(o[k]) || 0
      } catch {
        // bozuk sayaç ölçümden düşer
      }
    }
    // Dizin doluluğu sayaçtan BAĞIMSIZ ölçülür: 'kaydedilen 0' sayaç kaybı mı, dizin de mi boş (ön yükleme hiç devreye girmedi) ayırt edilsin.
    const kdir = kayitDizini(dizin)
    const kdosya = fs.existsSync(kdir) ? fs.readdirSync(kdir).filter((a) => a.endsWith('.json')) : []
    let bayt = 0
    for (const d of kdosya) bayt += fs.statSync(path.join(kdir, d)).size
    const satir = `e2e-kayit: anon katalog okuması kayıttan ${toplam.kayittan}, canlıdan ${toplam.canli}, kaydedilen ${toplam.kaydedilen} (${dosyalar.length} süreç); dizin: ${kdosya.length} dosya, ${bayt} bayt`
    process.stdout.write(`${satir}\n`)
    // Oynat kipinde HİÇ kayıttan okuma yoksa sarmalayıcı devreye girmemiş olabilir: yeşil kalıp sessiz geçmesin.
    if (process.env.E2E_KAYIT_KIP === 'oynat' && toplam.kayittan === 0) process.stdout.write('::warning title=e2e-kayit::oynat kipinde kayıttan okunan anon yanıt YOK: ön yükleme devreye girmemiş ya da tüm sorgular kayıtta eksik olabilir\n')
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${satir}\n`)
    return
  }
  throw new Error(`bilinmeyen alt komut: ${komut}`)
}

if (require.main === module) {
  try {
    main(process.argv.slice(2))
  } catch (hata) {
    process.stderr.write(`${hata.message}\n`)
    process.exit(1)
  }
} else {
  yukle()
}

module.exports = { sayacKanca, anahtarUret, anonOkumaMi, girdiAyrinti, sarmala, karar, kayitSay, kayitOku, kayitYaz }
