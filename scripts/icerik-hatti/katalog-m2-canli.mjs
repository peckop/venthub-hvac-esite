#!/usr/bin/env node
/**
 * KTL-148 · Gölgede üretilen katalog paketini (paket.json) canlı katalog_* tablolarına katalog_yukle ile yükler.
 * Bayraksız koşu yalnız KURU KOŞUDUR (hiçbir satır yazılmaz). Yazım sahibin "yaz" sözünden sonra OPS tarafından koşulur.
 *
 *   node scripts/icerik-hatti/katalog-m2-canli.mjs --paket <paket.json> --kiraci <uuid> --cikti <klasör> [--yaz] [--devam] [--izinli-hata N] [--parca N]
 *        [--yayinla | --yalniz-yayinla]
 *
 * Yayına alma (görünür yazım): `--yayinla` yüklemeden sonra, `--yalniz-yayinla` yükleme olmadan, taslak satırları üstten alta `durum = yayinda` yapar
 * (yayinPaketi: yalnız veritabanı kuralını sağlayan satırlar; elenenler günlüğe yazılır). `--yaz` olmadan yalnız sayım verir. Bu adım,
 * `katalog_tablo_kurali`nın paket kaynağına `durum` yazma hakkı veren migration'ı (20261215120000) ister; o yoksa önizleme "panel kolonu" hatası verir ve hiçbir şey yazılmaz.
 *
 * Ortam: SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY. Değerler basılmaz.
 *
 * Kuru koşunun sınırı: üst kaydı canlıda henüz olmayan (yalnız pakette olan) satır veritabanında önizlenemez; "sınanmadı" diye
 * sayılır. Bu satırların tam doğrulaması gölge veritabanı koşusudur (katalog-m2-golge.mjs).
 *
 * Kilitler:
 *  - İlk yükleme içindir: katalog_model boş değilse --yaz durur. Yarım kalan yüklemeyi --devam sürdürür; yalnız canlıdaki her
 *    model taslaksa ve pakette varsa izin verir.
 *  - Hatalı ya da üst kaydı bulunamayan satır sayısı --izinli-hata'yı (varsayılan 0) aşarsa o tablo yazılmadan durur.
 *  - Yazımda günlük her parçadan sonra diske yazılır; hata olursa nerede durduğu günlükte kalır.
 *  - Eğri listesi ve atlanan modeller paket üretilirken belirlenir; bu betik paketi değiştirmez.
 *
 * Geri alma: satır silme veritabanında engelli. Yüklenen satırlar durum=taslak doğar, vitrinde görünmez;
 * düzeltme aynı iş anahtarıyla yeniden yüklemedir. Silmek gerekirse ayrı migration (ALTYAPI, sahip onayı).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { slugSonekHatalari } from './katalog-m2-paket-kurallar.mjs'
import { slugCakismaMetni, slugCakismalari } from '../db/product-data/atlandi-denetimi.mjs'

export const KIMLIK_ALANI = {
  katalog_ozellik_grup: 'kod', katalog_ozellik: 'anahtar', katalog_marka: 'kod', katalog_kategori: 'kod', katalog_ust_aile: 'kod', katalog_aile: 'kod',
  katalog_model: 'sku', uygulama_kumesi: 'kod', uygulama_alani: 'kod', uygulama_mahal: 'kod', uygulama_bolumu: 'alan/kod',
}
const PARCA = 100 // 15 Aralık 2026: 400 satırlık model parçası canlıda 8 sn sınırını aştı (57014; gölge 5 kat hızlıydı, ölçüldü); varsayılan 100, --parca ile değişir.
const BAYT = 2_000_000 // RPC çağrı tavanı 4 MB; yarısında kalınır.

/** Satırın iş anahtarı: atıflar üst kaydı bununla gösterir. */
export function isAnahtari(tablo, satir) {
  if (tablo === 'uygulama_bolumu') return `${satir.alan_id?.anahtar?.join('/')}/${satir.kod}`
  return KIMLIK_ALANI[tablo] ? String(satir[KIMLIK_ALANI[tablo]]) : null
}

/** Çağrı parçaları. Soru-cevap tablosu kategori başına sil-yaz olduğu için bir kategori iki parçaya bölünmez. */
export function parcala(tablo, satirlar, { tavan = PARCA, bayt = BAYT } = {}) {
  const obekler = new Map()
  satirlar.forEach((s, i) => {
    const k = tablo === 'katalog_kategori_sss' ? s.kategori_id : i
    obekler.set(k, [...(obekler.get(k) ?? []), s])
  })
  const parcalar = []
  let parca = []
  let boy = 0
  for (const obek of obekler.values()) {
    const b = Buffer.byteLength(JSON.stringify(obek))
    if (parca.length && (parca.length + obek.length > tavan || boy + b > bayt)) { parcalar.push(parca); parca = []; boy = 0 }
    parca.push(...obek)
    boy += b
  }
  if (parca.length) parcalar.push(parca)
  return parcalar
}

/** Canlıda model varken yazıma izin verilip verilmeyeceği; engel yoksa null. */
export function devamEngeli(mevcut, paket, devam) {
  if (!mevcut.length) return null
  if (!devam) return `katalog_model boş değil (${mevcut.length} model): yarım kalan yüklemeyi sürdürmek için --devam`
  const skular = new Set(paket.filter((t) => t.tablo === 'katalog_model').flatMap((t) => t.satirlar.map((s) => s.sku)))
  const yabanci = mevcut.filter((m) => m.durum !== 'taslak' || !skular.has(m.sku))
  return yabanci.length ? `--devam reddedildi: ${yabanci.length} model taslak değil ya da pakette yok` : null
}

/**
 * KTL-152 düzeltme kipi (--yalniz-guncelle): dolu katalogda YALNIZ mevcut modelleri günceller. Paketteki her model canlıda olmalıdır
 * (yeni model eklenmez); canlıdaki modellerin pakette olması gerekmez (9 taslak model 3. adımda yoktur). Engel yoksa null.
 */
export function guncelleEngeli(mevcut, paket) {
  const canli = new Set(mevcut.map((m) => m.sku))
  const yeni = paket.filter((t) => t.tablo === 'katalog_model').flatMap((t) => t.satirlar.map((s) => s.sku)).filter((s) => !canli.has(s))
  return yeni.length ? `--yalniz-guncelle reddedildi: pakette canlıda olmayan ${yeni.length} model var (ilk: ${yeni.slice(0, 3).join(', ')})` : null
}

/** $ref atıflarını kimlik haritasıyla çözer; null alanlar gönderilmez. */
export function atifCoz(satir, harita) {
  const yeni = {}
  const eksik = []
  const eksikAtif = []
  for (const [k, v] of Object.entries(satir)) {
    if (v && typeof v === 'object' && v.$ref) {
      const id = harita(v.$ref).get(v.anahtar.join('/'))
      if (id) yeni[k] = id
      else {
        eksik.push(`${k}: ${v.$ref} "${v.anahtar.join('/')}" yok`)
        eksikAtif.push({ tablo: v.$ref, anahtar: v.anahtar.join('/') })
      }
    } else if (v !== null) yeni[k] = v
  }
  return { yeni, eksik, eksikAtif }
}

const sonAnahtar = (v) => v?.anahtar?.[v.anahtar.length - 1]

/**
 * Yayına alma adımının satırları (KTL-148, OPS 15 Aralık 2026): yüklenen taslak satırların hangisi görünür (durum = yayinda) yapılabilir.
 * Veritabanı kuralları (katalog_satir_dogrula) önceden uygulanır, çünkü katalog_yukle bir parçada tek hatalı satır varsa hiçbir satırı yazmaz:
 *  - serinin yayına girebilecek en az bir modeli olmalı (uygulama etiketi ZORUNLU DEĞİL: migration 20261215120100 etiket kuralını kaldırır;
 *    etiketsiz seri ürün ağacında görünür, uygulama sayfasında görünmez);
 *  - modelin görseli olmalı ve serisi yayına girebilmeli; görsel, kademe, etiket ve bölüm kalemi ebeveyni yayında olan satıra bağlanır.
 * Dönüş: `paket` (aynı sırada, her satıra `durum: 'yayinda'` eklenmiş), `elenen` (yayına alınmayan satır ve nedeni).
 */
export function yayinPaketi(paket) {
  const sat = (ad) => paket.filter((t) => t.tablo === ad).flatMap((t) => t.satirlar)
  const gorselli = new Set(sat('katalog_model_gorsel').map((x) => sonAnahtar(x.model_id)))
  const modelUygun = new Set(sat('katalog_model').filter((m) => gorselli.has(m.sku)).map((m) => m.sku))
  const aileUygun = new Set(sat('katalog_model').filter((m) => modelUygun.has(m.sku)).map((m) => sonAnahtar(m.aile_id)))
  const elenen = []
  const neden = {
    katalog_aile: (s) => (!aileUygun.has(s.kod) ? 'yayına girebilecek modeli yok' : null),
    katalog_aile_uygulama: (s) => (aileUygun.has(sonAnahtar(s.aile_id)) ? null : 'serisi yayına girmiyor'),
    uygulama_bolum_kalemi: (s) => (aileUygun.has(sonAnahtar(s.aile_id)) ? null : 'serisi yayına girmiyor'),
    katalog_kategori_aile_baglanti: (s) => (aileUygun.has(sonAnahtar(s.aile_id)) ? null : 'serisi yayına girmiyor'),
    katalog_model: (s) => (modelUygun.has(s.sku) ? null : 'görseli yok'),
    katalog_model_gorsel: (s) => (modelUygun.has(sonAnahtar(s.model_id)) ? null : 'modeli yayına girmiyor'),
    katalog_model_kademe: (s) => (modelUygun.has(sonAnahtar(s.model_id)) ? null : 'modeli yayına girmiyor'),
  }
  const cikti = paket.map(({ tablo, satirlar }) => ({
    tablo,
    satirlar: satirlar.flatMap((s) => {
      const n = neden[tablo]?.(s) ?? null
      if (n) { elenen.push({ tablo, anahtar: isAnahtari(tablo, s) ?? sonAnahtar(s.model_id) ?? sonAnahtar(s.aile_id) ?? '?', neden: n }); return [] }
      return [{ ...s, durum: 'yayinda' }]
    }),
  }))
  return { paket: cikti, elenen }
}

/**
 * @param {{tablo: string, satirlar: object[]}[]} paket
 * @param {{yukle: (tablo: string, satirlar: object[], kuru: boolean) => Promise<any>,
 *          kimlikler: (tablo: string) => Promise<Map<string, string>>}} kapi
 */
export async function paketiYukle(paket, kapi, { yaz = false, izinliHata = 0, kaydet = () => {}, parca: parcaBoyu = PARCA, sonekIzni = false } = {}) {
  if (!Number.isInteger(parcaBoyu) || parcaBoyu < 1 || parcaBoyu > 500) throw new Error("--parca 1 ile 500 arasında tam sayı olmalı")
  if (!Number.isInteger(izinliHata) || izinliHata < 0) throw new Error('--izinli-hata sıfır ya da pozitif tam sayı olmalı')
  // sonekIzni YALNIZ KTL-152 düzeltmesinin 1. adımı içindir: yayındaki satır önce taslağa çekilirken eski (sonekli) slug değişmeden taşınır,
  // çünkü yayındaki satırın slug'ı değiştirilemez (cetvel §4). 2. adımda slug soneksiz yazılır.
  const sonekli = sonekIzni ? [] : slugSonekHatalari(paket)
  if (sonekli.length) throw new Error(`KTL-152: model slug'ı adres sonekiyle (ayırıcı + sku) bitemez (${sonekli.length} alan, ilk: ${sonekli.slice(0, 3).join(', ')})`)
  const rapor = []
  const hatalar = []
  const paketteki = new Map() // tablo → paketin önceki adımlarında hatasız geçen iş anahtarları
  for (const { tablo, satirlar } of paket) {
    const oz = { tablo, gelen: satirlar.length, sinanmadi: 0, atif_yok: 0, hata: 0, ekle: 0, guncelle: 0, degismez: 0, atlandi: 0 }
    rapor.push(oz)
    const say = (r) => { oz.ekle += r.ozet?.ekle ?? 0; oz.guncelle += r.ozet?.guncelle ?? 0; oz.degismez += r.ozet?.degismez ?? 0; oz.atlandi += r.ozet?.atlandi ?? 0 }
    try {
      const gerekli = new Set(satirlar.flatMap((s) => Object.values(s).filter((v) => v?.$ref).map((v) => v.$ref)))
      const haritalar = new Map()
      for (const t of gerekli) haritalar.set(t, await kapi.kimlikler(t))
      // katalog_ozellik.grup atıf değil, metin kodlu yabancı anahtardır; kuru koşuda grup henüz yazılmamış olabilir.
      const canliGrup = !yaz && tablo === 'katalog_ozellik' ? await kapi.kimlikler('katalog_ozellik_grup') : null
      const temiz = []
      const ham = new Map()
      const gecerli = []
      // KTL-402: panel satırıyla aynı slug'ı farklı kodla gönderen satır partiyi slug tekillik hatasıyla düşürür; veritabanına gitmeden adıyla elenir.
      const cakisan = new Set()
      if (kapi.slugKayitlari && (tablo === 'katalog_aile' || tablo === 'katalog_model')) {
        const c = slugCakismalari(satirlar, await kapi.slugKayitlari(tablo))
        for (const x of c) cakisan.add(x.anahtar)
        if (c.length) hatalar.push({ tablo, hatalar: c.map(slugCakismaMetni) })
        oz.hata += cakisan.size
      }
      for (const satir of satirlar) {
        if (cakisan.has(isAnahtari(tablo, satir))) continue
        const { yeni, eksik, eksikAtif } = atifCoz(satir, (t) => haritalar.get(t))
        const grupBekliyor = canliGrup && !canliGrup.has(satir.grup) && paketteki.get('katalog_ozellik_grup')?.has(satir.grup)
        if (grupBekliyor) { oz.sinanmadi++; gecerli.push(satir) }
        else if (!eksik.length) { temiz.push(yeni); ham.set(yeni, satir) }
        else if (!yaz && eksikAtif.every((e) => paketteki.get(e.tablo)?.has(e.anahtar))) { oz.sinanmadi++; gecerli.push(satir) }
        else { oz.atif_yok++; hatalar.push({ tablo, hatalar: eksik }) }
      }
      // Önce tablonun tamamı önizlenir; rapor en çok 50 hatalı satır döndürdüğü için temiz kalana dek yinelenir.
      const gecen = []
      for (let parca of parcala(tablo, temiz, { tavan: parcaBoyu })) {
        while (parca.length) {
          const r = await kapi.yukle(tablo, parca, true)
          const kotu = new Set()
          ;(r.satirlar || []).forEach((x, n) => {
            if (!x.hatalar?.length) return
            const sira = Number.isInteger(x.sira) ? x.sira - 1 : n
            kotu.add(sira)
            hatalar.push({ tablo, satir: parca[sira]?.sku ?? parca[sira]?.kod, hatalar: x.hatalar })
          })
          if (!kotu.size) {
            if (r.ozet?.hata) throw new Error(`önizleme ${r.ozet.hata} hata bildirdi ama satır vermedi`)
            if (!yaz) say(r)
            break
          }
          oz.hata += kotu.size
          parca = parca.filter((_, n) => !kotu.has(n))
        }
        gecen.push(parca)
        gecerli.push(...parca.map((s) => ham.get(s)))
      }
      if (!paketteki.has(tablo)) paketteki.set(tablo, new Set())
      for (const satir of gecerli) paketteki.get(tablo).add(isAnahtari(tablo, satir))
      if (!yaz) continue
      if (hatalar.length > izinliHata) return { rapor, hatalar, durdu: `${tablo}: hata ${hatalar.length} > izinli ${izinliHata}` }
      for (const parca of gecen) {
        if (!parca.length) continue
        const r = await kapi.yukle(tablo, parca, false)
        if (r.ozet?.hata) return { rapor, hatalar, durdu: `${tablo}: yazımda ${r.ozet.hata} hata` }
        say(r)
        kaydet({ rapor, hatalar, durdu: null, bitti: false })
      }
    } catch (e) {
      if (!yaz) throw e
      return { rapor, hatalar, durdu: `${tablo}: ${e.message}` }
    }
  }
  return { rapor, hatalar, durdu: null }
}

function restKapisi(adres, anahtar, kiraci) {
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  async function iste(yol, secenek = {}) {
    const r = await fetch(`${adres}/rest/v1/${yol}`, { ...secenek, headers: { ...baslik, ...secenek.headers } })
    const metin = await r.text()
    if (!r.ok) throw new Error(`${yol.split('?')[0]} ${r.status}: ${metin.slice(0, 4000)}`)
    return metin ? JSON.parse(metin) : null
  }
  async function hepsi(yol) {
    const cikti = []
    for (let bas = 0; ; bas += 1000) {
      const parca = await iste(yol, { headers: { Range: `${bas}-${bas + 999}` } })
      cikti.push(...parca)
      if (parca.length < 1000) return cikti
    }
  }
  return {
    yukle: (tablo, satirlar, kuru) => iste('rpc/katalog_yukle', {
      method: 'POST',
      body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: tablo, p_satirlar: satirlar, p_kaynak: 'unopim_paketi', p_kuru_kosu: kuru }),
    }),
    async kimlikler(tablo) {
      const alan = KIMLIK_ALANI[tablo]
      if (!alan) throw new Error(`atıf anahtarı bilinmiyor: ${tablo}`)
      const sec = tablo === 'uygulama_bolumu' ? 'id,kod,uygulama_alani(kod)' : `id,${alan}`
      const satirlar = await hepsi(`${tablo}?select=${sec}&tenant_id=eq.${kiraci}&order=id`)
      return new Map(satirlar.map((s) => [tablo === 'uygulama_bolumu' ? `${s.uygulama_alani.kod}/${s.kod}` : String(s[alan]), s.id]))
    },
    slugKayitlari: async (tablo) => {
      const alan = tablo === 'katalog_model' ? 'sku' : 'kod'
      const satirlar = await hepsi(`${tablo}?select=${alan},slug_tr,slug_en,kaynak&tenant_id=eq.${kiraci}&order=id`)
      return satirlar.map((s) => ({ anahtar: String(s[alan]), slug_tr: s.slug_tr, slug_en: s.slug_en, kaynak: s.kaynak }))
    },
    modeller: () => hepsi(`katalog_model?select=sku,durum&tenant_id=eq.${kiraci}&order=sku`),
  }
}

async function main() {
  const arg = (ad) => { const i = process.argv.indexOf(`--${ad}`); return i > -1 ? process.argv[i + 1] : undefined }
  const paketYolu = arg('paket')
  const kiraci = arg('kiraci')
  const cikti = arg('cikti')
  const yaz = process.argv.includes('--yaz')
  const yalnizYayin = process.argv.includes('--yalniz-yayinla')
  const yayinla = yalnizYayin || process.argv.includes('--yayinla')
  const izinliHata = Number(arg('izinli-hata') ?? 0)
  const parca = Number(arg("parca") ?? PARCA)
  const sonekIzni = process.argv.includes('--eski-slug-izni') // yalnız KTL-152 1. adımı (modeli taslağa çek, eski slug aynen)
  if (!paketYolu || !/^[0-9a-f-]{36}$/.test(kiraci || '') || !cikti) throw new Error('--paket, --kiraci <uuid> ve --cikti zorunlu')
  const adres = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!adres || !anahtar) throw new Error('SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY ortamda olmalı')
  const kapi = restKapisi(adres, anahtar, kiraci)
  const paket = JSON.parse(readFileSync(paketYolu, 'utf8'))
  if (yaz && !yalnizYayin) {
    const mevcut = await kapi.modeller()
    const engel = process.argv.includes('--yalniz-guncelle') ? guncelleEngeli(mevcut, paket) : devamEngeli(mevcut, paket, process.argv.includes('--devam'))
    if (engel) throw new Error(engel)
  }
  mkdirSync(cikti, { recursive: true })
  const damga = new Date().toISOString().replace(/[:.]/g, '-')
  let basarisiz = false
  const bitir = (ad, sonuc, dosya, sinanmadiYaz) => {
    for (const r of sonuc.rapor) console.log(JSON.stringify(r))
    const sinanmadi = sonuc.rapor.reduce((t, r) => t + r.sinanmadi, 0)
    const atlandi = sonuc.rapor.reduce((t, r) => t + (r.atlandi ?? 0), 0)
    if (atlandi) { console.log(`ATLANDI ${atlandi} satır: panel kaynaklı satır paketle ezilmedi (KTL-402); paket eksik uygulandı`); basarisiz = true }
    if (sinanmadiYaz && sinanmadi) console.log(`SINANMADI ${sinanmadi} satır: üst kaydı yalnız pakette, canlıda önizlenemedi (tam doğrulama gölge koşusunda)`)
    const hatali = sonuc.hatalar.length > izinliHata
    console.log(`${ad} · hata ${sonuc.hatalar.length} · ${sonuc.durdu ? `DURDU: ${sonuc.durdu}` : hatali ? 'HATALI SATIR VAR' : 'tamamlandı'} · günlük ${dosya}`)
    if (sonuc.durdu || hatali) basarisiz = true
  }
  if (!yalnizYayin) {
    const dosya = join(cikti, `${yaz ? 'yazim' : 'kuru'}-gunlugu-${damga}.json`)
    const kaydet = (sonuc) => writeFileSync(dosya, JSON.stringify(sonuc, null, 1))
    const sonuc = await paketiYukle(paket, kapi, { yaz, izinliHata, kaydet, parca, sonekIzni })
    kaydet(sonuc)
    bitir(yaz ? 'YAZIM' : 'KURU KOŞU', sonuc, dosya, true)
  }
  if (yayinla && !basarisiz) {
    const y = yayinPaketi(paket)
    const dosya = join(cikti, `yayin-gunlugu-${damga}.json`)
    const sayim = y.paket.map((t) => `${t.tablo} ${t.satirlar.length}`).join(' · ')
    console.log(`YAYINA ALINACAK: ${sayim}`)
    const nedenSayim = y.elenen.reduce((t, e) => ({ ...t, [`${e.tablo}: ${e.neden}`]: (t[`${e.tablo}: ${e.neden}`] ?? 0) + 1 }), {})
    console.log(`YAYINA ALINMAYAN ${y.elenen.length} satır ${JSON.stringify(nedenSayim)}`)
    writeFileSync(join(cikti, `yayina-alinmayan-${damga}.json`), JSON.stringify(y.elenen, null, 1))
    if (!yaz) console.log('YAYIN ÖNİZLEMESİ yalnız sayımdır: ebeveyn satırlar yayında olmadan alt satırlar önizlenemez; yazım sırasıyla (üstten alta) yapılır')
    else {
      const kaydet = (sonuc) => writeFileSync(dosya, JSON.stringify(sonuc, null, 1))
      const sonuc = await paketiYukle(y.paket, kapi, { yaz, izinliHata, kaydet, parca })
      kaydet(sonuc)
      bitir('YAYINA ALMA', sonuc, dosya, false)
    }
  } else if (yayinla) console.log('YAYINA ALMA ATLANDI: yükleme adımı başarısız')
  if (basarisiz) process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(2) })
}
