/**
 * ALT-261 Dalga 0, parça E: eski adres -> yeni adres 308 haritasını ÜRETİR (elle yazılmaz).
 * Cetvel: docs/standards/adres-semasi-standard.md (A7 eski adres hedefinde sorgu atılır, A9 tek sıçrama 308, A11 önbellek
 * başlığı, §3 eski adresler, A15 yönlenen sabitler), docs/standards/canonical-url-standard.md, plan
 * docs/plans/yeni-site-ortak-temel-2026-12-10.md §2.8 madde 5, K3 (adreslerde esas Vitrin-ERP prototipi).
 *
 * KAYNAKLAR (aynı eski adres için ilk GEÇERLİ hedef kazanır, sıra bu):
 *   0. karar: `KARAR_GIRDILERI` (sahibinin kararı bu dosyaya girdi olarak yazılır; kaynaklarda bulunmayan ya da hedefi
 *      yayında olmayan karar üreticiyi durdurur).
 *   1. adres: prototip `adres.json` `yonlenSabit` çiftleri (prototipin kendi 308 kuralı). Hedefteki `#parça` atılır (haritada
 *      `#` yasak; parça sunucu yönlendirmesiyle taşınmaz, A7). `aile[*].yeniKimlik` (3 kayıt) KULLANILMAZ: o seri adresleri
 *      yeni sitede yaşıyor (200); yaşayan adres yönlendirilemez. `cevir` (eski SKU -> yeni SKU) ve `sorun` adres üretmez:
 *      eski adres listesi yok. `_sayim.yonlendirme` (2396) yalnız SAYIDIR, liste prototipte yoktur (ALT-263, 11 Aralık).
 *   2. alt263: ALT-263 çekişme tablosu (11 Aralık, güncel prototiple türetilmiş). `karar gerek` diyen tür 2/3 satırı
 *      haritaya GİRMEZ, `karar-bekliyor` listesine yazılır (Recep kararı yok).
 *   3. urn157: URN-157 eski-yeni.csv (10 Kasım; sonradan değişen prototip yüzünden BAYAT olabilir). Hedefi güncel adreslerde
 *      yoksa: ALT-263 aynı hedefin yeni adını tek anlamlı gösteriyorsa güncellenir, yoksa `hedefsiz` listesine düşer.
 *
 * HARİTAYA GİRMEYENLER (ayrı dosya, `bekleyenler.ts`): karar bekleyenler; hedefi olmayanlar (410, prototipte karşılığı yok,
 * hedefi bayat kalan); `?sku=` taşıyan model satırları (862): proxy yalnız yola bakar, sorgu anahtara giremez, yol anahtarı
 * ailenin kendi satırıdır (A7: hedefte sorgu yok). Anahtarı yeni sitenin yaşayan adresi olan satır da girmez (yeni adres
 * yönlendirilemez); aynı şekilde panel ve auth kökündeki (`VITRIN_DISI_KOKLER`) anahtar girmez, hedefsiz listesine düşer.
 *
 * Kullanım (ALT-263 tablosu ve prototip klasörü CI'da YOK; betik yerelde koşar, kapı testi çıktıya ve özete bakar):
 *   node apps/site/scripts/yonlendirme-uret.mjs --kaynak <prototip kökü> --alt263 <csv>            # yazar
 *   node apps/site/scripts/yonlendirme-uret.mjs --kaynak <prototip kökü> --alt263 <csv> --kontrol  # yazmaz; bayt bayt kıyaslar
 * Prototip kökü VENTHUB_ADRES_KAYNAK, ALT-263 tablosu VENTHUB_ALT263_TABLO ortam değişkeninden de gelir. URN-157 klasörü ve
 * canlı site haritası görüntüsü depodan okunur.
 *
 * Çıktılar (apps/site/lib/yonlendirme/): harita.ts, bekleyenler.ts, kaynak-ozeti.json. LF satır sonu.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const BU_KLASOR = path.dirname(fileURLToPath(import.meta.url))
const DEPO_KOKU = path.resolve(BU_KLASOR, '../../..')
export const CIKTI_KLASORU = path.resolve(BU_KLASOR, '../lib/yonlendirme')
export const URN_KLASORU = path.join(DEPO_KOKU, 'docs/plans/rec-300-adres-esleme')

/** Prototip kök klasörüne göre adres dosyası. */
export const ADRES_DOSYASI = 'vitrin/assets/veri/adres.json'

/** Kaynakların tarihi (kaynağın kendi damgası; betiğin koştuğu gün değil, aksi `--kontrol` günlük değişirdi). */
export const KAYNAK_TARIHLERI = Object.freeze({
  urn157: '2026-11-10',
  alt263: '2026-12-11',
  siteHaritasiOnGoruntusu: '2026-11-10',
})

export const KAYNAK_ONCELIGI = Object.freeze(['karar', 'adres', 'alt263', 'urn157'])
const DILLER = ['tr', 'en']

/**
 * KARAR GİRDİLERİ: bekleyen bir satır için sahibinin kararı gelince haritaya BURADAN alınır (harita.ts elle düzenlenmez).
 * Anahtar kaynaklarda (ALT-263 / URN-157) bulunmalı ve hedef yayında olmalı; aksi üretici durur (bayat karar sessiz kalmaz).
 * Kaynak kodu `karar` en yüksek önceliktir. Dayanak `kaynak-ozeti.json`'a yazılır.
 */
export const KARAR_GIRDILERI = Object.freeze([
  {
    eski: '/en/products/vortice-lineo-quiet-sessiz-kanal-fanlari',
    hedef: '/en/products/vortice-lineo-quiet',
    dayanak:
      'OPS 2026-12-11 (PR 2878): ALT-263 önerisi doğru. Ölçüm: prototip seri kaydı modeller 12 = adres.json model aile 12 (vortice-lineo-quiet); _aileler.json seri kimlikleri vortice-lineo-quiet ve vortice-lineo-quiet-es',
  },
  {
    eski: '/tr/products/vortice-lineo-quiet-sessiz-kanal-fanlari',
    hedef: '/tr/urunler/vortice-lineo-quiet',
    dayanak:
      'OPS 2026-12-11 (PR 2878): ALT-263 önerisi doğru. Ölçüm: prototip seri kaydı modeller 12 = adres.json model aile 12 (vortice-lineo-quiet); _aileler.json seri kimlikleri vortice-lineo-quiet ve vortice-lineo-quiet-es',
  },
])

/**
 * Vitrin dışı kök segmentleri (`app/[lang]/(panel)/panel`, oturum `auth`): bu köklerin altındaki yol yeni sitenin kendi
 * rotasıdır ya da olacaktır; eski adres anahtarı OLAMAZ (yönlendirilirse sayfa hiç açılmaz). Kapı testi bu listeyi
 * `app/[lang]` dizininden türeyen köklerle karşılaştırır (yeni vitrin dışı kök eklenip listeye yazılmazsa kırmızı).
 */
export const VITRIN_DISI_KOKLER = Object.freeze(['panel', 'auth'])
const VITRIN_DISI = new RegExp(`^/(?:tr|en)/(?:${VITRIN_DISI_KOKLER.join('|')})(?:/|$)`)

/** Anahtar biçimi: dil önekli, küçük harf ASCII slug'lar (adres şeması A3). */
const ANAHTAR = /^\/(?:tr|en)(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)+$/
const GUVENLI_PARCA = /^[!-~]+$/

export function satirSonuLF(metin) {
  return metin.replace(/\r\n/g, '\n')
}

/** sha256 (hex), satır sonu LF'ye çevrildikten sonra: Windows checkout'u CRLF verse de özet değişmez. */
export function ozetle(metin) {
  return createHash('sha256').update(satirSonuLF(metin), 'utf8').digest('hex')
}

/** Kaynak CSV ayrıştırıcı: tırnaklı alan (`""` kaçışı, alan içi `;` ve satır sonu), BOM ve CRLF. */
export function csvAyristir(metin, ayirac = ';') {
  const satirlar = []
  let satir = []
  let alan = ''
  let tirnak = false
  const govde = metin.replace(/^﻿/, '')
  for (let i = 0; i < govde.length; i++) {
    const c = govde[i]
    if (tirnak) {
      if (c === '"') {
        if (govde[i + 1] === '"') {
          alan += '"'
          i++
        } else {
          tirnak = false
        }
      } else {
        alan += c
      }
    } else if (c === '"') {
      tirnak = true
    } else if (c === ayirac) {
      satir.push(alan)
      alan = ''
    } else if (c === '\n') {
      satir.push(alan.replace(/\r$/, ''))
      satirlar.push(satir)
      satir = []
      alan = ''
    } else {
      alan += c
    }
  }
  if (alan !== '' || satir.length > 0) {
    satir.push(alan.replace(/\r$/, ''))
    satirlar.push(satir)
  }
  return satirlar.filter((s) => !(s.length === 1 && s[0] === ''))
}

/** Başlık satırı + veri satırları -> nesne dizisi. Başlıkta beklenen sütun yoksa fırlatır (sessiz kayma yok). */
export function csvNesneleri(metin, beklenenSutunlar, ad) {
  const [baslik, ...veri] = csvAyristir(metin)
  if (baslik === undefined) throw new Error(`${ad}: boş dosya`)
  for (const sutun of beklenenSutunlar) {
    if (!baslik.includes(sutun)) throw new Error(`${ad}: "${sutun}" sütunu yok (başlık: ${baslik.join('|')})`)
  }
  return veri.map((satir) => Object.fromEntries(baslik.map((b, i) => [b, satir[i] ?? ''])))
}

function dilOnekiOf(yol) {
  const m = /^\/(tr|en)(?:\/|$)/.exec(yol)
  return m ? m[1] : null
}

/**
 * Prototip adres kümeleri. `tum`: yeni sitenin her adresi (çakışma denetimi için). `yayinda`: hedef olabilecekler;
 * ayrı sayfa çizilmeyenler (`sayfa:false` seri, `yonlen` mekân), modeli olmayan seri ya da aile sayfası (boş sayfaya
 * 308 vermek yumuşak 404 olur) ve şablon (`{no}`) hedef OLAMAZ.
 */
export function adresKumeleri(adres) {
  const tum = new Set()
  const yayinda = new Set()
  const ekle = (uc, yayindaMi) => {
    for (const dil of DILLER) {
      const a = uc[dil]
      if (typeof a !== 'string') continue
      tum.add(a)
      if (yayindaMi && !a.includes('{')) yayinda.add(a)
    }
  }
  for (const uc of Object.values(adres.kok)) ekle(uc, true)
  for (const uc of Object.values(adres.kategori)) ekle(uc, true)
  const modelSayisi = {}
  for (const uc of Object.values(adres.model)) modelSayisi[uc.aile] = (modelSayisi[uc.aile] ?? 0) + 1
  const seriModeli = (kimlik) => modelSayisi[kimlik] ?? 0
  for (const uc of Object.values(adres.aileSayfa)) ekle(uc, uc.seriler.reduce((n, s) => n + seriModeli(s), 0) > 0)
  for (const [kimlik, uc] of Object.entries(adres.aile)) ekle(uc, uc.sayfa !== false && seriModeli(kimlik) > 0)
  for (const uc of Object.values(adres.model)) ekle(uc, true)
  for (const uc of Object.values(adres.uygulama.mekan)) ekle(uc, uc.yonlen === undefined)
  for (const uc of Object.values(adres.uygulama.bina)) ekle(uc, true)
  for (const uc of Object.values(adres.marka)) ekle(uc, true)
  for (const uc of Object.values(adres.rehber)) ekle(uc, true)
  for (const uc of Object.values(adres.sabit)) ekle(uc, true)
  return { tum, yayinda }
}

/** `#parça`yı atar; atılan varsa sayılır (haritada `#` yasak, A7). */
function parcaAt(hedef) {
  const i = hedef.indexOf('#')
  return i === -1 ? { hedef, atildi: false } : { hedef: hedef.slice(0, i), atildi: true }
}

function sirala(a, b) {
  return a < b ? -1 : a > b ? 1 : 0
}

/**
 * Saf birleştirme. Girdi ham kaynak nesneleridir (dosya okuma yok); çıktı harita + bekleyen listeler + sayımlar.
 * @param {{adres: object, urn: Array<Record<string,string>>, alt263: Array<Record<string,string>>, eslesmeyen: Array<{yol: string, neden: string}>, siteHaritasi: string[], kararGirdileri?: ReadonlyArray<{eski: string, hedef: string, dayanak: string}>}} girdi
 */
export function haritaKur(girdi) {
  const { adres, urn, alt263, eslesmeyen, siteHaritasi, kararGirdileri = KARAR_GIRDILERI } = girdi
  const { tum, yayinda } = adresKumeleri(adres)
  const kararHaritasi = new Map(kararGirdileri.map((g) => [g.eski, g]))
  const kararKullanilan = new Set()

  // --- ham adaylar -------------------------------------------------------------------------------------------------
  const aday = new Map() // eski -> { adres: [], alt263: [], alt263Bos: [], urn308: [], urn410: [], eslesmeyen: [] }
  const al = (eski) => {
    let k = aday.get(eski)
    if (k === undefined) {
      k = { adres: [], alt263: [], alt263Bos: [], urn308: [], urn410: false, eslesmeyen: false }
      aday.set(eski, k)
    }
    return k
  }

  let parcaAtilan = 0
  const yonlenSabit = Array.isArray(adres.yonlenSabit) ? adres.yonlenSabit : []
  for (const cift of yonlenSabit) {
    const [eski, yeni] = cift
    const { hedef, atildi } = parcaAt(yeni)
    if (atildi) parcaAtilan++
    al(eski).adres.push(hedef)
  }

  let urnSorgulu = 0
  let urn410 = 0
  let urn308 = 0
  for (const s of urn) {
    if (s.eski.includes('?')) {
      urnSorgulu++
      continue
    }
    if (s.kod === '410') {
      urn410++
      al(s.eski).urn410 = true
    } else if (s.kod === '308') {
      urn308++
      al(s.eski).urn308.push({ hedef: s.yeni, gecici: /\[gecici\]/.test(s.not ?? '') })
    } else {
      throw new Error(`URN-157: bilinmeyen kod ${s.kod} (${s.eski})`)
    }
  }

  let alt263Sorgulu = 0
  for (const s of alt263) {
    const eski = s['canlı_adres']
    if (eski.includes('?')) {
      alt263Sorgulu++
      continue
    }
    const yeni = s['yeni_adres']
    const karar = /karar gerek/.test(s['öneri'])
    const turNo = s['tür']
    if (yeni === '') al(eski).alt263Bos.push({ karar, tur: turNo, altTur: s['alt_tür'] })
    else al(eski).alt263.push({ hedef: yeni, karar: karar && (turNo === '2' || turNo === '3'), tur: turNo })
  }

  for (const e of eslesmeyen) al(e.yol).eslesmeyen = true

  // --- URN-157 bayat hedef güncellemesi -----------------------------------------------------------------------------
  // Bayat hedef T_eski için ALT-263 aynı eski adreslerde tek bir T_yeni gösteriyorsa, aynı T_eski'yi taşıyan öteki URN-157
  // satırları (takma ad gibi aynı varlığın adları) da T_yeni olur. Birden çok T_yeni ya da hiç yoksa dokunulmaz.
  const yeniAdlar = new Map()
  for (const [, k] of aday) {
    const gecerliAlt = k.alt263.find((a) => !a.karar && yayinda.has(a.hedef))
    if (gecerliAlt === undefined) continue
    for (const { hedef: eskiHedef } of k.urn308) {
      if (yayinda.has(eskiHedef) || eskiHedef === gecerliAlt.hedef) continue
      const set = yeniAdlar.get(eskiHedef) ?? new Set()
      set.add(gecerliAlt.hedef)
      yeniAdlar.set(eskiHedef, set)
    }
  }
  const hedefGuncelleme = new Map()
  for (const [eskiHedef, set] of yeniAdlar) if (set.size === 1) hedefGuncelleme.set(eskiHedef, [...set][0])

  // --- karar ---------------------------------------------------------------------------------------------------------
  const satirlar = []
  const karar = []
  const hedefsiz = []
  const catismalar = []
  const yeniAdresleCakisan = []
  let guncellenen = 0
  let gecici = 0
  let vitrinDisiAnahtar = 0
  const kaynakSayisi = { karar: 0, adres: 0, alt263: 0, urn157: 0 }
  const hedefsizNedenSayisi = {}

  const anahtarlar = [...aday.keys()].sort(sirala)
  for (const eski of anahtarlar) {
    const k = aday.get(eski)
    if (tum.has(eski)) {
      yeniAdresleCakisan.push(eski)
      continue
    }
    const kararGirdisi = kararHaritasi.get(eski)
    const bekleyen = kararGirdisi === undefined ? k.alt263.find((a) => a.karar) : undefined
    if (bekleyen !== undefined) {
      karar.push([eski, bekleyen.hedef, 'alt263-karar-gerek'])
      continue
    }
    const dil = dilOnekiOf(eski)
    const geceriMi = (hedef) => yayinda.has(hedef) && hedef !== eski && (dil === null || dilOnekiOf(hedef) === dil)
    const adaylar = []
    if (kararGirdisi !== undefined) {
      if (!geceriMi(kararGirdisi.hedef)) throw new Error(`karar girdisi: hedef yayında bir adres değil: ${eski} -> ${kararGirdisi.hedef}`)
      adaylar.push({ kaynak: 'karar', hedef: kararGirdisi.hedef })
    }
    for (const h of k.adres) adaylar.push({ kaynak: 'adres', hedef: h })
    // `gecici`: hedef Design'da henüz karşılık bulmamış, en yakın sayfa yazılmış (ALT-263 tür 1, URN-157 `[gecici]`).
    for (const a of k.alt263) adaylar.push({ kaynak: 'alt263', hedef: a.hedef, gecici: a.tur === '1' })
    for (const { hedef: h, gecici } of k.urn308) {
      const guncel = hedefGuncelleme.get(h)
      adaylar.push(
        guncel !== undefined ? { kaynak: 'urn157', hedef: guncel, gecici, guncellendi: true } : { kaynak: 'urn157', hedef: h, gecici },
      )
    }
    const secilen = KAYNAK_ONCELIGI.map((kaynak) => adaylar.find((c) => c.kaynak === kaynak && geceriMi(c.hedef))).find(
      (c) => c !== undefined,
    )
    if (secilen !== undefined && VITRIN_DISI.test(eski)) {
      // Yeni sitenin panel/oturum köküdür (ya da olacak): hedefi olsa bile anahtar OLAMAZ.
      if (secilen.kaynak === 'karar') throw new Error(`karar girdisi vitrin dışı kökte (panel/auth) anahtar olamaz: ${eski}`)
      hedefsiz.push([eski, 'vitrin-disi-kok'])
      hedefsizNedenSayisi['vitrin-disi-kok'] = (hedefsizNedenSayisi['vitrin-disi-kok'] ?? 0) + 1
      vitrinDisiAnahtar++
      continue
    }
    if (secilen !== undefined) {
      if (!ANAHTAR.test(eski)) throw new Error(`harita anahtarı biçime uymuyor: ${JSON.stringify(eski)}`)
      if (secilen.kaynak === 'karar') kararKullanilan.add(eski)
      satirlar.push([eski, secilen.hedef, secilen.kaynak])
      kaynakSayisi[secilen.kaynak]++
      if (secilen.guncellendi === true) guncellenen++
      if (secilen.gecici === true) gecici++
      const farkli = [...new Set(adaylar.filter((c) => geceriMi(c.hedef) && c.hedef !== secilen.hedef).map((c) => c.hedef))]
      if (farkli.length > 0) catismalar.push([eski, secilen.hedef, farkli.join(',')])
      continue
    }
    const nedenler = []
    if (k.urn410) nedenler.push('urn157-410')
    if (k.alt263Bos.length > 0) nedenler.push(k.alt263Bos.some((b) => b.karar) ? 'alt263-prototipte-yok-karar-gerek' : 'alt263-prototipte-yok')
    if (k.urn308.length > 0 || k.alt263.length > 0 || k.adres.length > 0) nedenler.push('hedef-bayat')
    if (k.eslesmeyen) nedenler.push('urn157-eslesmeyen')
    const neden = nedenler.length > 0 ? nedenler.join('+') : 'kaynakta-hedef-yok'
    hedefsiz.push([eski, neden])
    hedefsizNedenSayisi[neden] = (hedefsizNedenSayisi[neden] ?? 0) + 1
  }

  for (const g of kararGirdileri) {
    if (!kararKullanilan.has(g.eski)) {
      throw new Error(`karar girdisi haritaya girmedi (anahtar kaynaklarda yok ya da yeni sitenin adresi): ${g.eski}`)
    }
  }

  // --- canlı site haritası kapsamı -----------------------------------------------------------------------------------
  const haritaKumesi = new Set(satirlar.map((s) => s[0]))
  const kararKumesi = new Set(karar.map((s) => s[0]))
  const hedefsizKumesi = new Set(hedefsiz.map((s) => s[0]))
  const kapsam = { harita: 0, 'yeni-adres-ayni-yol': 0, karar: 0, hedefsiz: 0 }
  const eksik = []
  for (const yol of siteHaritasi) {
    if (haritaKumesi.has(yol)) kapsam.harita++
    else if (tum.has(yol) || DILLER.some((dil) => yol === `/${dil}`)) kapsam['yeni-adres-ayni-yol']++ // `/tr`: ana sayfa (tohumda kök kaydı yok)
    else if (kararKumesi.has(yol)) kapsam.karar++
    else if (hedefsizKumesi.has(yol)) kapsam.hedefsiz++
    else eksik.push(yol)
  }

  // --- adres.json sayımları ------------------------------------------------------------------------------------------
  const yeniKimlikKayitlari = Object.values(adres.aile).filter((u) => Array.isArray(u.yeniKimlik)).length
  const eskiAdAlani = taraEskiAdAlani(adres)

  const ozet = {
    kaynaklar: {
      // Anahtar adı `prototip` (`adres` DEĞİL): depo döküm kapısı (R1) JSON'daki `adres` etiketini kişisel alan sayar.
      prototip: {
        yonlenSabit: yonlenSabit.length,
        yonlenSabitParcaAtilan: parcaAtilan,
        yeniKimlikKaydi: yeniKimlikKayitlari,
        ceviriSku: Object.keys(adres.cevir ?? {}).length,
        sorun: Array.isArray(adres.sorun) ? adres.sorun.length : 0,
        sayimYonlendirme: adres._sayim?.yonlendirme ?? null,
        vrp37EskiAdAlani: eskiAdAlani.vrp37,
        eskiAlanKimligi: eskiAdAlani.eskiAlan,
      },
      urn157: { satir: urn.length, sorgulu: urnSorgulu, kod308: urn308, kod410: urn410, tarih: KAYNAK_TARIHLERI.urn157 },
      alt263: { satir: alt263.length, sorgulu: alt263Sorgulu, tarih: KAYNAK_TARIHLERI.alt263 },
      siteHaritasi: { yolSayisi: siteHaritasi.length, tarih: KAYNAK_TARIHLERI.siteHaritasiOnGoruntusu },
    },
    sayimlar: {
      harita: satirlar.length,
      haritaKaynaga: kaynakSayisi,
      haritaDile: {
        tr: satirlar.filter((s) => s[0].startsWith('/tr/')).length,
        en: satirlar.filter((s) => s[0].startsWith('/en/')).length,
      },
      urn157HedefiGuncellenen: guncellenen,
      geciciHedefli: gecici,
      karar: karar.length,
      hedefsiz: hedefsiz.length,
      hedefsizNedene: Object.fromEntries(Object.entries(hedefsizNedenSayisi).sort(([a], [b]) => sirala(a, b))),
      yeniAdresleCakisanAnahtar: yeniAdresleCakisan.length,
      vitrinDisiKokAnahtar: vitrinDisiAnahtar,
      kaynakCatismasi: catismalar.length,
    },
    kararGirdileri: kararGirdileri.map((g) => ({ eski: g.eski, hedef: g.hedef, dayanak: g.dayanak })),
    siteHaritasiKapsami: { ...kapsam, eksik: eksik.length },
  }
  return { satirlar, karar, hedefsiz, catismalar, yeniAdresleCakisan, eksik, ozet }
}

/**
 * Prototipteki "eski ad" alanları: VRP-37 (iptal edildi, OPS 11 Aralık) alanı kullanılmaz; kaç tane olduğu sayılır.
 * `eski_alan` başka şeydir (uygulama alanının eski kimliği, adres değil); ayrı sayılır.
 */
function taraEskiAdAlani(adres) {
  const sonuc = { vrp37: 0, eskiAlan: 0 }
  const gez = (o) => {
    if (Array.isArray(o)) o.forEach(gez)
    else if (o !== null && typeof o === 'object') {
      for (const [k, v] of Object.entries(o)) {
        if (k === 'eski_alan') sonuc.eskiAlan++
        else if (/^(?:eski|onceki)(?:Ad|Adi|Slug|Seri|Kimlik)?$/i.test(k)) sonuc.vrp37++
        gez(v)
      }
    }
  }
  gez(adres)
  return sonuc
}

// --- çıktı yazımı -----------------------------------------------------------------------------------------------------

function tirnakla(dizge) {
  if (!GUVENLI_PARCA.test(dizge) || dizge.includes("'") || dizge.includes('\\')) {
    throw new Error(`çıktıya yazılamayan dizge: ${JSON.stringify(dizge)}`)
  }
  return `'${dizge}'`
}

export function haritaMetni(satirlar) {
  const govde = satirlar.map(([eski, yeni, kaynak]) => `  [${tirnakla(eski)}, ${tirnakla(yeni)}, ${tirnakla(kaynak)}],`).join('\n')
  return `/**
 * ÜRETİLMİŞ DOSYA, elle düzenlenmez: \`node apps/site/scripts/yonlendirme-uret.mjs --kaynak <prototip kökü> --alt263 <csv>\`.
 * Eski adres -> yeni adres 308 haritası (ALT-261 Dalga 0 parça E). Anahtar: dil önekli eski yol (sorgu ve sondaki \`/\` yok);
 * hedef: yeni sitenin yayında bir adresi, sorgusuz (adres şeması A7). Üç kaynak ve öncelik sırası: betiğin başlığı.
 * Kapı: INV-ADRES-HARITA-1 (\`harita.test.ts\`). Sayılar ve kaynak özetleri: \`kaynak-ozeti.json\`.
 */
export type HaritaKaynagi = 'karar' | 'adres' | 'alt263' | 'urn157'
export type HaritaSatiri = readonly [eski: string, yeni: string, kaynak: HaritaKaynagi]

export const HARITA_SATIRLARI: readonly HaritaSatiri[] = [
${govde}
]
`
}

export function bekleyenlerMetni(karar, hedefsiz) {
  const kararGovde = karar.map(([eski, aday, neden]) => `  [${tirnakla(eski)}, ${tirnakla(aday)}, ${tirnakla(neden)}],`).join('\n')
  const hedefsizGovde = hedefsiz.map(([eski, neden]) => `  [${tirnakla(eski)}, ${tirnakla(neden)}],`).join('\n')
  return `/**
 * ÜRETİLMİŞ DOSYA, elle düzenlenmez (\`scripts/yonlendirme-uret.mjs\`). Haritaya GİRMEYEN eski adresler.
 * - KARAR_BEKLIYOR: [eski, aday hedef, neden]. Aday hedef bir öneridir, karar gelene dek yönlendirme YOK.
 * - HEDEFSIZ: [eski, neden]. Neden kodları: urn157-410 (URN-157'de 410), alt263-prototipte-yok (prototipte karşılığı yok),
 *   alt263-prototipte-yok-karar-gerek, hedef-bayat (kaynak hedefi güncel adreslerde yok), urn157-eslesmeyen (URN-157
 *   eslesmeyen.txt), vitrin-disi-kok (anahtar yeni sitenin panel/auth kökünde: hedefi olsa da anahtar olamaz),
 *   kaynakta-hedef-yok.
 */
export type KararBekleyen = readonly [eski: string, adayHedef: string, neden: string]
export type HedefsizAdres = readonly [eski: string, neden: string]

export const KARAR_BEKLIYOR: readonly KararBekleyen[] = [
${kararGovde}
]

export const HEDEFSIZ: readonly HedefsizAdres[] = [
${hedefsizGovde}
]
`
}

export function ozetMetni(ozet, cikti) {
  return `${JSON.stringify({ _not: 'ÜRETİLMİŞ DOSYA (scripts/yonlendirme-uret.mjs); elle düzenlenmez. Kaynak sha256 değerleri LF satır sonuyla hesaplanır.', ...ozet, cikti }, null, 2)}\n`
}

// --- dosya girişi / çıkışı --------------------------------------------------------------------------------------------

function oku(yol) {
  if (!existsSync(yol)) throw new Error(`kaynak yok: ${yol}`)
  return readFileSync(yol, 'utf8')
}

function argDegeri(argv, ad, ortam) {
  const i = argv.indexOf(ad)
  if (i !== -1) return argv[i + 1]
  return process.env[ortam]
}

/** Kaynakları okur, üretir, çıktı metinlerini döndürür (yazmaz). */
export function uret({ adresYolu, alt263Yolu, urnKlasoru = URN_KLASORU }) {
  const adresMetni = oku(adresYolu)
  const alt263Metni = oku(alt263Yolu)
  const urnMetni = oku(path.join(urnKlasoru, 'eski-yeni.csv'))
  const eslesmeyenMetni = oku(path.join(urnKlasoru, 'eslesmeyen.txt'))
  const siteHaritasiMetni = oku(path.join(urnKlasoru, 'canli-site-haritasi-2026-11-10.txt'))

  const adres = JSON.parse(adresMetni)
  const urn = csvNesneleri(urnMetni, ['eski', 'yeni', 'kod', 'tur', 'kaynak'], 'URN-157 eski-yeni.csv')
  const alt263 = csvNesneleri(alt263Metni, ['tür', 'alt_tür', 'canlı_adres', 'yeni_adres', 'öneri'], 'ALT-263 tablosu')
  const eslesmeyen = satirSonuLF(eslesmeyenMetni)
    .split('\n')
    .filter((s) => s.trim() !== '')
    .map((s) => {
      const [yol = '', , neden = ''] = s.split('\t')
      return { yol, neden }
    })
  const siteHaritasi = satirSonuLF(siteHaritasiMetni)
    .split('\n')
    .map((s) => s.trim())
    .filter((s) => s !== '')

  const sonuc = haritaKur({ adres, urn, alt263, eslesmeyen, siteHaritasi })
  const harita = haritaMetni(sonuc.satirlar)
  const bekleyenler = bekleyenlerMetni(sonuc.karar, sonuc.hedefsiz)
  const ozet = {
    ...sonuc.ozet,
    kaynaklar: {
      prototip: { ...sonuc.ozet.kaynaklar.prototip, dosya: ADRES_DOSYASI, sha256: ozetle(adresMetni) },
      urn157: { ...sonuc.ozet.kaynaklar.urn157, dosya: 'docs/plans/rec-300-adres-esleme/eski-yeni.csv', sha256: ozetle(urnMetni) },
      alt263: { ...sonuc.ozet.kaynaklar.alt263, dosya: 'alt263-cekisme-tablosu.csv (depo dışı; tıklama sütunları depoya girmez)', sha256: ozetle(alt263Metni) },
      siteHaritasi: {
        ...sonuc.ozet.kaynaklar.siteHaritasi,
        dosya: 'docs/plans/rec-300-adres-esleme/canli-site-haritasi-2026-11-10.txt',
        sha256: ozetle(siteHaritasiMetni),
      },
    },
  }
  const cikti = { 'harita.ts': ozetle(harita), 'bekleyenler.ts': ozetle(bekleyenler) }
  return { sonuc, dosyalar: { 'harita.ts': harita, 'bekleyenler.ts': bekleyenler, 'kaynak-ozeti.json': ozetMetni(ozet, cikti) } }
}

function ana(argv) {
  const kaynakKoku = argDegeri(argv, '--kaynak', 'VENTHUB_ADRES_KAYNAK')
  const alt263Yolu = argDegeri(argv, '--alt263', 'VENTHUB_ALT263_TABLO')
  if (kaynakKoku === undefined || alt263Yolu === undefined) {
    process.stderr.write('Kullanım: node apps/site/scripts/yonlendirme-uret.mjs --kaynak <prototip kökü> --alt263 <csv> [--kontrol]\n')
    return 2
  }
  const { sonuc, dosyalar } = uret({ adresYolu: path.join(kaynakKoku, ADRES_DOSYASI), alt263Yolu })
  if (argv.includes('--kontrol')) {
    const farkli = Object.entries(dosyalar).filter(([ad, metin]) => {
      const yol = path.join(CIKTI_KLASORU, ad)
      return !existsSync(yol) || satirSonuLF(readFileSync(yol, 'utf8')) !== metin
    })
    if (farkli.length > 0) {
      process.stderr.write(`FARKLI: ${farkli.map(([ad]) => ad).join(', ')} (betiği --kontrol olmadan koşturun)\n`)
      return 1
    }
    process.stdout.write(`Tamam: çıktı kaynaklarla bayt bayt aynı (harita ${sonuc.satirlar.length} satır).\n`)
    return 0
  }
  for (const [ad, metin] of Object.entries(dosyalar)) writeFileSync(path.join(CIKTI_KLASORU, ad), metin, 'utf8')
  process.stdout.write(`${JSON.stringify(sonuc.ozet, null, 2)}\n`)
  if (sonuc.eksik.length > 0) process.stdout.write(`UYARI: site haritasında karşılığı olmayan ${sonuc.eksik.length} adres: ${sonuc.eksik.join(' ')}\n`)
  return 0
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = ana(process.argv.slice(2))
}
