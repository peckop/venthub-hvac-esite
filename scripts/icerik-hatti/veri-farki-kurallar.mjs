/**
 * ÜÇLÜ KARŞILAŞTIRMA ÇEKİRDEĞİ (KTL-189; kural: docs/standards/pim-hatti-standard.md §8 "Veri merkezi").
 * SAF modül: dosya, ağ, veritabanı yok; CLI (`veri-farki-uret.mjs`) girdileri okuyup buraya verir; vitest bozma testiyle kilitler.
 *
 * Üç taraf: İçerik seri tabloları (Design İçerik'in güncel PDF'ten çıkardığı `*-veri-*.json`, `D` nesnesi) ↔ UnoPIM ↔ canlı `katalog_model.teknik`.
 * Karşılaştırma ALAN ADI ve ÖLÇÜM NOKTASI birlikte eşleşince yapılır: ses için "hangi noktada ölçüldü" İçerik tarafında yazılı olmayan
 * değer, eski `noise_level_db_a` alanıyla ASLA eşit sayılmaz (62 modelde yanlış fark ve yanlış "doğru" bu yüzden doğmuştu).
 * Eski özet dosyası (`katalog-2026-10-04.json`), veritabanı dökümleri ve 2020 baskıları değer kaynağı DEĞİLDİR; kaynak yalnız İçerik klasörüdür.
 */

import { ONAYLI_KIRACI } from '../db/product-data/veri-paketi-kurallar.mjs'

export const DURUMLAR = ['tamam', 'kabul_edilen_fark', 'unopim_farkli', 'canli_farkli', 'ikisi_farkli', 'unopim_bos', 'canli_bos', 'ikisi_bos', 'sku_yok']
/** Kırmızı verenler: değer var ve İçerik ile aynı değil. Boşluk bilgi amaçlıdır (ayrı sayılır, çıkışı değiştirmez). */
export const KIRMIZI_DURUMLAR = new Set(['unopim_farkli', 'canli_farkli', 'ikisi_farkli'])

export const ONEKLER = ['VRT-', 'AVE-', 'SEA-', 'NIC-', 'DAN-']

/** Site, ses için bu sırayla ilk dolu alanı okur: apps/site/lib/katalog/sayfa/ses-alani.ts SES_ANAHTARLARI (OPS-802; önce 3 m ses basıncı, eski alan yedek; tür/kasa işi #3267). */
export const SITE_SES_SIRASI = ['noise_lpa_3m_db', 'noise_level_db_a']

/**
 * Ölçüm noktası İçerik'te açıkça yazılı olan ses kaynakları: dosya öneki → İçerik `lp` listesinin hangi noktayı ve hangi alanı temsil ettiği.
 * (KTL-188, 193047 s.34 görüntüsü: İçerik lp = emiş (INTAKE) 3 m serbest alan; gövde Lp ayrı alan `noise_lpa_3m_casing_db`.)
 * Listede olmayan dosyada `lp` karşılaştırılmaz, "ölçüm noktası yazılı değil" diye atlanır: nokta bilinmeden eşit saymak yanlıştır.
 */
export const SES_NOKTALARI = {
  'lineo-veri': { nokta: 'emiş 3 m', alan: 'noise_lpa_3m_db' },
  'lineo-es-veri': { nokta: 'emiş 3 m', alan: 'noise_lpa_3m_db' },
  'lineo-quiet-veri': { nokta: 'emiş 3 m', alan: 'noise_lpa_3m_db' },
  'lineo-quiet-es-veri': { nokta: 'emiş 3 m', alan: 'noise_lpa_3m_db' },
}

export const sayi = (v) => {
  if (v && typeof v === 'object') v = v.amount
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string') { const n = Number(v.trim().replace(',', '.')); return v.trim() !== '' && Number.isFinite(n) ? n : null }
  return null
}
export const esit = (a, b) => a != null && b != null && Math.abs(a - b) <= Math.max(0.051, Math.abs(b) * 0.005)

const enBuyuk = (l) => { const s = (l ?? []).map(sayi).filter((x) => x != null); return s.length ? Math.max(...s) : null }

/** Dosya adı → seri veri dizini anahtarı (`lineo-veri-2026-10-16.json` → `lineo-veri`). */
export const dosyaOneki = (dosya) => dosya.replace(/-\d{4}-\d{2}-\d{2}\.json$/, '').replace(/\.json$/, '')

/** `D` kodu → sku: önce seri-veri-dizin `sku` eşlemesi, yoksa önekli kod (VRT-65155). */
export function skuBul(dizinSku, kod, bilinenSkular) {
  const d = dizinSku?.[kod]
  if (d) return d
  return ONEKLER.map((o) => o + kod).find((s) => bilinenSkular.has(s)) ?? null
}

/**
 * İçerik dosyalarından (model × alan × ölçüm noktası) beklenen değerleri çıkarır.
 * @param {{dosya:string, veri:object}[]} dosyalar
 * @param {Record<string, Record<string,string>>} dizinSku dosya adı → {kod: sku}
 * @param {Set<string>} bilinenSkular UnoPIM ∪ canlı sku kümesi
 */
export function icerikDegerleri(dosyalar, dizinSku, bilinenSkular) {
  const satirlar = []
  const atlanan = { noktaYazilmamis: 0, egridenTuretilmis: 0, uygulanmaz: 0, dNesnesiYok: [] }
  for (const { dosya, veri } of dosyalar) {
    const D = veri?.D
    if (!D || typeof D !== 'object') { atlanan.dNesnesiYok.push(dosya); continue }
    const onek = dosyaOneki(dosya)
    const eslem = dizinSku?.[dosya] ?? dizinSku?.[onek] ?? {}
    const tur = veri?.egriBilgi?.basinc_turu
    const basincAlani = tur === 'statik' ? 'max_static_pressure_pa' : tur === 'toplam' ? 'max_total_pressure_pa' : 'max_pressure_pa'
    for (const [kod, m] of Object.entries(D)) {
      if (!m || typeof m !== 'object') continue
      const sku = skuBul(eslem, kod, bilinenSkular)
      const uyg = new Set(Array.isArray(m.uygulanmaz) ? m.uygulanmaz : [])
      // `ham`: kaynaktaki ham dizi metni (paket alıntısı; KTL-342)
      const ekle = (kural, alan, nokta, anahtar) => { const deger = enBuyuk(m[anahtar]); if (deger != null) satirlar.push({ dosya, kod, sku, kural, alan, nokta, icerik: deger, ham: `${anahtar}=${JSON.stringify(m[anahtar])}` }) }
      if (!uyg.has('q')) ekle('debi', 'max_delivery_m3h', 'en yüksek hız', 'q'); else atlanan.uygulanmaz++
      if (!uyg.has('n')) ekle('devir', 'rpm_max', 'en yüksek hız', 'n'); else atlanan.uygulanmaz++
      if (uyg.has('p')) atlanan.uygulanmaz++
      else if (veri?.turetilen?.[kod]?.p) atlanan.egridenTuretilmis++ // eğriden okunan basınç tablo değeri değildir: karşılaştırılmaz
      else ekle('basinc', basincAlani, 'en yüksek hız', 'p')
      if (!uyg.has('lp') && (m.lp ?? []).length) {
        const sn = SES_NOKTALARI[onek]
        if (sn) ekle('ses', sn.alan, sn.nokta, 'lp'); else atlanan.noktaYazilmamis++
      }
    }
  }
  return { satirlar, atlanan }
}

/**
 * Kabul listesi eşleşmesi: sku, alan ve ÜÇ değerin (İçerik, UnoPIM, canlı) TAMAMI kayıttakiyle aynıysa kayıt döner. Biri değişirse null (satır kırmızı kalır).
 * Kayıtta neden ve kanıt dosyası yoksa kayıt yok sayılır.
 */
export function kabulBul(kabul, satir, unopim, canli) {
  return (kabul ?? []).find((k) => k.sku === satir.sku && k.alan === satir.alan && typeof k.neden === 'string' && k.neden.length >= 20 && typeof k.kanit === 'string' && k.kanit.length > 0
    && k.icerik === satir.icerik && k.unopim === unopim && k.canli === canli) ?? null
}

/** İki yandaki ham `teknik`/`common` nesnesinden alan değerini okur; sku o tarafta yoksa undefined. */
const oku = (taraf, sku, alan) => { const t = taraf.get(sku); return t ? sayi(t[alan]) : undefined }

/**
 * Besleme metnindeki gerilim sayıları ("400 V · 50 Hz" → [400]). Aralıklı yazım ("220–240 V") null döner (hangi gerilimin akımı olduğu belirsiz);
 * akım, frekans ve kutup sayıları ayıklanır.
 */
export function beslemeGerilimleri(metin) {
  if (typeof metin !== 'string' || !metin.trim()) return []
  const s = metin.replace(/\d+(?:[.,]\d+)?\s*A(?![A-Za-z])/g, '').replace(/\d+(?:\s*[/–-]\s*\d+)*\s*Hz/g, '').replace(/\d+(?:\/\d+)?\s*kutup/g, '')
  if (/\d\s*[–-]\s*\d/.test(s)) return null
  if (!/\d\s*V/.test(s)) return [] // "V" yazmayan metindeki sayı gerilim sayılmaz
  return (s.match(/\d+/g) ?? []).map(Number).filter((n) => n >= 5)
}

/**
 * KTL-342 · Akım satırları: föy (teknik-degerler `akim`), yoksa kart-dili model satırı. Akım GERİLİMİYLE birlikte okunur (OPS-869: akım yalnız sayfada görünen
 * voltage_v ile aynı gerilimin değeridir): sayısal `gerilim` (föy, yoksa kart), yoksa beslemede TEK gerilim. Belirsizse `gerilim: null`.
 * @returns {object[]} icerikDegerleri satırlarıyla aynı biçim + { gerilim, kaynakSorunu }
 */
export function akimDegerleri(teknikDegerler, kartDili, { foy, kart }) {
  const akimOku = (v) => (Array.isArray(v) && v[1] === 'A' ? sayi(v[0]) : null)
  const foyler = teknikDegerler?.d ?? {}
  const kartlar = new Map()
  for (const { sku, nesne } of kartSatirlari(kartDili)) if (!kartlar.has(sku)) kartlar.set(sku, nesne)
  const satirlar = []
  for (const sku of new Set([...Object.keys(foyler), ...kartlar.keys()])) {
    const f = foyler[sku]; const k = kartlar.get(sku)
    const fAkim = akimOku(f?.akim); const kAkim = akimOku(k?.akim)
    const icerik = fAkim ?? kAkim
    if (icerik == null) continue
    const fG = sayi(f?.gerilim?.[0]); const kG = sayi(k?.gerilim?.[0])
    const besleme = f?.besleme?.[0] ?? k?.besleme?.[0]
    const liste = beslemeGerilimleri(besleme)
    let gerilim = null
    if (liste !== null && !(fG != null && kG != null && fG !== kG)) {
      const sayisal = fG ?? kG
      if (sayisal != null) gerilim = !liste.length || liste.includes(sayisal) ? sayisal : null
      else gerilim = liste.length === 1 ? liste[0] : null
    }
    const kaynakSorunu = fAkim != null && kAkim != null && fAkim !== kAkim ? `föy (${fAkim} A) ile kart-dili (${kAkim} A) akımı farklı` : null
    const ham = [`akim=${JSON.stringify((fAkim != null ? f : k).akim)}`, besleme ? `besleme=${JSON.stringify(besleme)}` : null, (fG ?? kG) != null ? `gerilim=${fG ?? kG}` : null].filter(Boolean).join(' ')
    satirlar.push({ dosya: fAkim != null ? foy : kart, kod: sku, sku, kural: 'akim', alan: 'absorbed_current_a', nokta: gerilim == null ? 'gerilim belirsiz' : `${gerilim} V`, icerik, ham, gerilim, kaynakSorunu })
  }
  return satirlar
}

/** Akım satırının gerilim engeli (yoksa null): canlı voltage_v kaynak gerilimiyle aynı olmalı; UnoPIM gerilimi doluysa o da. */
function akimGerilimSorunu(s, unopim, canli) {
  if (s.kaynakSorunu) return s.kaynakSorunu
  if (s.gerilim == null) return 'gerilim farklı: prototipte gerilim belirsiz (aralık, çift gerilim ya da yazılmamış)'
  const v = oku(canli, s.sku, 'voltage_v'); const yedek = oku(canli, s.sku, 'voltage_alt_v')
  if (v == null) return `gerilim farklı: prototip ${s.gerilim} V, canlıda voltage_v boş`
  if (v !== s.gerilim) return `gerilim farklı: prototip ${s.gerilim} V, canlı voltage_v ${v} V${yedek != null ? ` (voltage_alt_v ${yedek} V)` : ''}`
  const u = oku(unopim, s.sku, 'voltage_v')
  if (u != null && u !== s.gerilim) return `gerilim farklı: prototip ${s.gerilim} V, UnoPIM voltage_v ${u} V`
  return null
}

/**
 * Üçlü karşılaştırma. `unopim` ve `canli`: Map<sku, {alan: değer}>.
 * Her satır: İçerik, UnoPIM, canlı değeri; sitenin okuduğu alan ve değer (yalnız ses); durum.
 * `kabul`: gerekçeli kabul edilen fark listesi (veri-farki-istisna.mjs); yalnız tam değer çiftinde kırmızıyı 'kabul_edilen_fark'a çevirir.
 * @param {object[]} satirlar
 * @param {Map<string, object>} unopim
 * @param {Map<string, object>} canli
 * @param {{ siteSesSirasi?: string[], kabul?: object[] }} [secenek]
 */
export function ucluKarsilastir(satirlar, unopim, canli, { siteSesSirasi = SITE_SES_SIRASI, kabul = [] } = {}) {
  const sonuc = []
  for (const s of satirlar) {
    const u = s.sku ? oku(unopim, s.sku, s.alan) : undefined
    const c = s.sku ? oku(canli, s.sku, s.alan) : undefined
    let durum
    if (u === undefined && c === undefined) durum = 'sku_yok'
    else {
      const uTamam = esit(s.icerik, u ?? null); const cTamam = esit(s.icerik, c ?? null)
      const uBos = u == null; const cBos = c == null
      if (uTamam && cTamam) durum = 'tamam'
      else if (uBos && cBos) durum = 'ikisi_bos'
      else if (uBos) durum = cTamam ? 'unopim_bos' : 'ikisi_farkli'
      else if (cBos) durum = uTamam ? 'canli_bos' : 'ikisi_farkli'
      else if (!uTamam && !cTamam) durum = 'ikisi_farkli'
      else durum = uTamam ? 'canli_farkli' : 'unopim_farkli'
    }
    let kabulNeden = null; let kabulKanit = null
    // KTL-320: istisna yalnız kırmızıda değil, boşluk durumlarında da aranır (asıl risk "canlı boş" satırlarıdır: A1'e düşmesin)
    if (durum !== 'tamam' && durum !== 'sku_yok') {
      const k = kabulBul(kabul, s, u ?? null, c ?? null)
      if (k) { durum = 'kabul_edilen_fark'; kabulNeden = k.neden; kabulKanit = k.kanit }
    }
    let siteAlan = null; let siteDeger = null; let siteUyumlu = null
    if (s.kural === 'ses' && s.sku && canli.has(s.sku)) {
      for (const a of siteSesSirasi) { const v = oku(canli, s.sku, a); if (v != null) { siteAlan = a; siteDeger = v; break } }
      siteUyumlu = siteAlan == null ? null : (siteAlan === s.alan || esit(s.icerik, siteDeger))
    }
    // KTL-320: canlıda aynı değer başka adla (basınç: max_pressure_pa ↔ max_static_pressure_pa ↔ max_total_pressure_pa) dolu olabilir; "boş" yanılgısına düşmemek için kaydedilir
    let baskaAlan = null
    if (c == null && s.sku && canli.has(s.sku)) {
      for (const a of (GRUPLAR[s.kural] ?? [])) { if (a === s.alan) continue; const v = oku(canli, s.sku, a); if (v != null) { baskaAlan = { alan: a, deger: v, ayni: esit(s.icerik, v), siteOkur: (SITE_OKUMA[s.kural] ?? []).includes(a) }; break } }
    }
    const gerilimSorunu = s.kural === 'akim' && s.sku ? akimGerilimSorunu(s, unopim, canli) : null
    sonuc.push({ ...s, unopim: u ?? null, canli: c ?? null, durum, kabulNeden, kabulKanit, siteAlan, siteDeger, siteUyumlu, baskaAlan, gerilimSorunu })
  }
  return sonuc
}

/** Özet sayıları ve kırmızı listesi. Kırmızı: değer farkı, site okuma uyumsuzluğu. */
export function ozetle(sonuc) {
  const sayim = Object.fromEntries(DURUMLAR.map((d) => [d, 0]))
  for (const r of sonuc) sayim[r.durum]++
  const siteUyumsuz = sonuc.filter((r) => r.siteUyumlu === false)
  const kirmizi = sonuc.filter((r) => KIRMIZI_DURUMLAR.has(r.durum))
  return { toplam: sonuc.length, sayim, kabul: sayim.kabul_edilen_fark, kirmizi: kirmizi.length, siteUyumsuz: siteUyumsuz.length, kirmiziSatirlar: kirmizi, siteUyumsuzSatirlar: siteUyumsuz }
}

/**
 * İçerik klasörü bütünlüğü: klasör yoksa, özet (sha256) listesi yoksa, listedeki dosya yoksa ya da özeti tutmuyorsa İHLAL.
 * @param {{klasorVar:boolean, ozet:Record<string,string>|null, dosyalar:Map<string,string|null>}} g dosyalar: göreli yol → bulunan sha256 (yoksa null)
 */
export function klasorKontrol(g) {
  const ihlal = []
  if (!g.klasorVar) return ['İçerik klasörü yok: değer kaynağı olmadan karşılaştırma yapılamaz']
  if (!g.ozet || !Object.keys(g.ozet).length) return ['İçerik klasöründe sha256 özet listesi yok ya da boş']
  for (const [yol, beklenen] of Object.entries(g.ozet)) {
    const bulunan = g.dosyalar.get(yol)
    if (bulunan == null) ihlal.push(`dosya yok: ${yol}`)
    else if (bulunan !== beklenen) ihlal.push(`özet tutmuyor: ${yol} (beklenen ${beklenen.slice(0, 12)}, bulunan ${bulunan.slice(0, 12)})`)
  }
  for (const yol of g.dosyalar.keys()) if (!(yol in g.ozet)) ihlal.push(`özette olmayan dosya: ${yol}`)
  return ihlal
}

/**
 * BOZMA: İçerik beklenen değerlerinden belirtilen kuralı (ya da hepsini) eskiye çevirir (örnek: ses değerini 2020 baskısındaki gibi değiştirir).
 * Kontrol bunu yakalamıyorsa kör demektir.
 */
export function bozmaUygula(satirlar, kural) {
  return satirlar.map((s) => ((kural == null || s.kural === kural) ? { ...s, icerik: s.icerik * 1.2 + 10 } : s)) // tolerans (yüzde 0,5) kadar küçük bozma kör noktadır: gerçekten farklı değer üret
}

/* ------------------------------------------------------------------------------------------------------------------------------
 * KTL-320 (KTL-306 D3a ilk dilim) · FARK SINIFLAMASI. Saf: dosya yazmaz (paket kurucu aşağıda, KTL-342; dosyayı yalnız CLI yazar).
 * Kural (Recep K1, 23 Aralık; OPS B1, 25 Aralık): değer İçerik/prototip ile UnoPIM'de aynıysa ya da yalnız birinde varsa yazılabilir (A1);
 * çelişirse yazılmaz ve listelenir. Canlı doluysa ve farklıysa B'dir: yalnız UnoPIM ile kaynak tam aynı değerdeyse paket adayı olur (KTL-342), ötekilere dokunulmaz.
 * Elenmiş/silinmiş hücre ve istisna A1'e düşmez.
 * ---------------------------------------------------------------------------------------------------------------------------- */

export const SINIFLAR = ['A1', 'A2', 'GOSTERILMIYOR', 'B', 'C', 'E', 'UNOPIM_FARKLI', 'UNOPIM_BOS', 'ZATEN_AYNI']

/**
 * Prototipin GÖSTERDİĞİ (sku, kural) kümesi: alan sözlüğündeki değer sırası "föy (teknik-degerler) › kart-dili model satırı › veritabanı" (teknik-alanlar
 * `_db`). Seri dosyasının D tablosu bir gösterim kaynağı DEĞİLDİR (eğri ve seri tablosu). Kural adları sözlüğün `k` alanıdır (debi, basinc, devir, ses).
 * @param {{d?: Record<string, Record<string, unknown>>}} teknikDegerler teknik-degerler-*.json
 * @param {{dal?: Record<string, Record<string, unknown[][]>>}} kartDili kart-dili-modeller-*.json
 * @returns {Set<string>} `${sku}|${kural}`
 */
export function gosterilenKume(teknikDegerler, kartDili) {
  const kume = new Set()
  const KURALLAR = ['debi', 'basinc', 'devir', 'ses', 'akim']
  for (const [sku, alanlar] of Object.entries(teknikDegerler?.d ?? {})) {
    for (const k of KURALLAR) if (alanlar?.[k] != null) kume.add(`${sku}|${k}`)
  }
  for (const grup of Object.values(kartDili?.dal ?? {})) {
    for (const seri of Object.values(grup ?? {})) {
      for (const satir of seri ?? []) {
        const sku = satir?.[1]
        const nesne = satir?.[satir.length - 1]
        if (typeof sku !== 'string' || typeof nesne !== 'object' || nesne === null || Array.isArray(nesne)) continue
        for (const k of KURALLAR) if (nesne[k] != null) kume.add(`${sku}|${k}`)
      }
    }
  }
  return kume
}

/** Sitenin okuduğu alan belli olan kurallar (debi, devir, basınç, ses, akım). Ses yalnız ölçüm noktası yazılı kaynakta üretilir (`SES_NOKTALARI`). */
export const SITE_ALANI_BELLI = new Set(['debi', 'devir', 'basinc', 'ses', 'akim'])

/**
 * Sitenin okuma sırası (apps/site/lib/katalog/sayfa/model-sayfasi.ts DEBI_ANAHTARLARI / BASINC_ANAHTARLARI; KTL-321 ölçümü: nominal_* alanları
 * sayfada GÖRÜNÜR, max_total_pressure_pa görünmez). Aynı bilgi bu alanlardan birinde dolu ise başka alana yazmak çift değer üretir (A2).
 */
export const SITE_OKUMA = {
  debi: ['max_delivery_m3h', 'nominal_delivery_m3h'],
  devir: ['rpm_max'],
  basinc: ['max_static_pressure_pa', 'nominal_static_pressure_pa', 'max_pressure_pa'],
  ses: ['noise_lpa_3m_db', 'noise_level_db_a'],
  akim: ['absorbed_current_a', 'max_current_a'], // apps/site/lib/katalog/sayfa/kart-ozellikleri.ts `akim`
}
const GRUPLAR = {
  debi: SITE_OKUMA.debi,
  devir: SITE_OKUMA.devir,
  basinc: [...SITE_OKUMA.basinc, 'max_total_pressure_pa'],
  ses: ['noise_lpa_3m_db'],
  akim: SITE_OKUMA.akim,
}

/**
 * Üçlü karşılaştırma sonucundan hücre sınıfı çıkarır. `elenmis`: Set('sku.alan') (denetim izinde silinmiş, hariç dosyalarında elenmiş);
 * `null` ise küme YOK demektir ve A1 ÜRETİLMEZ (güvenli yön: elenmiş değerin geri gelmesi bu aracın en büyük riski, plan red-team K2).
 * @returns {{sinif: string, sebep: string|null}}
 */
export function sinifla(r, { elenmis = null, gosterilen = null } = {}) {
  if (r.durum === 'sku_yok') return { sinif: 'C', sebep: 'sku canlıda ve UnoPIM\'de yok' }
  if (r.durum === 'kabul_edilen_fark') return { sinif: 'E', sebep: r.kabulNeden }
  if (r.durum === 'tamam') return { sinif: 'ZATEN_AYNI', sebep: null }
  if (r.durum === 'unopim_bos') return { sinif: 'UNOPIM_BOS', sebep: 'canlı İçerik ile aynı, UnoPIM boş (UnoPIM eksiği; bu akış UnoPIM\'e yazmaz)' }
  if (r.durum === 'unopim_farkli') return { sinif: 'UNOPIM_FARKLI', sebep: 'canlı İçerik ile aynı, UnoPIM farklı (UnoPIM düzeltmesi Design İçerik\'e not)' }
  if (r.canli != null) return { sinif: 'B', sebep: 'canlı dolu ve İçerik değerinden farklı (satır satır liste; yalnız UnoPIM = kaynak ise paket adayı, ötekilere dokunulmaz)' }
  // canlı boş: canli_bos | ikisi_bos | ikisi_farkli (UnoPIM dolu ve çelişiyor)
  if (r.baskaAlan) return { sinif: 'A2', sebep: `canlıda başka adla dolu: ${r.baskaAlan.alan}=${r.baskaAlan.deger} (${r.baskaAlan.ayni ? 'İçerik ile aynı' : 'İçerik\'ten farklı'}); yeni alana yazmak çift değer üretir${r.baskaAlan.siteOkur === false ? '; SİTE BU ALANI OKUMAZ (sayfada görünmez), taşıma kararı gerekir' : ''}` }
  if (r.durum === 'ikisi_farkli') return { sinif: 'A2', sebep: 'UnoPIM ile İçerik çelişiyor (yazılmaz, listelenir)' }
  if (r.gerilimSorunu) return { sinif: 'A2', sebep: r.gerilimSorunu }
  if (!SITE_ALANI_BELLI.has(r.kural)) return { sinif: 'A2', sebep: 'sitenin okuduğu alan belli değil' }
  if (r.kural === 'ses' && r.siteUyumlu === false) return { sinif: 'A2', sebep: 'site bu ses alanından önce başka alanı okuyor' }
  if (elenmis == null) return { sinif: 'A2', sebep: 'elenmiş/silinmiş hücre kümesi verilmedi: A1 üretilmez' }
  if (elenmis.has(`${r.sku}.${r.alan}`)) return { sinif: 'A2', sebep: 'elenmiş ya da denetim izinde silinmiş hücre' }
  // `gosterilen` verildiyse (prototip kaynağı): prototip bu hücreyi ekranda göstermiyorsa sitede de eksik sayılmaz; yazılmaz (OPS kararı 25 Aralık)
  if (gosterilen != null && !gosterilen.has(`${r.sku}|${r.kural}`)) return { sinif: 'GOSTERILMIYOR', sebep: 'prototip bu değeri göstermiyor (föy ve kart-dili satırında yok; yalnız eğri/seri tablosunda): A1 değil, yazılmaz' }
  return { sinif: 'A1', sebep: r.durum === 'ikisi_bos' ? 'yalnız İçerik\'te değer var' : 'İçerik ile UnoPIM aynı' }
}

/** @returns {{ satirlar: object[], sayim: Record<string, number> }} */
export function siniflaTum(sonuc, secenek = {}) {
  const sayim = Object.fromEntries(SINIFLAR.map((s) => [s, 0]))
  const satirlar = sonuc.map((r) => { const s = sinifla(r, secenek); sayim[s.sinif]++; return { ...r, sinif: s.sinif, sebep: s.sebep } })
  return { satirlar, sayim }
}

/** D sınıfı: canlıda sitenin okuduğu bir grupta değer var ama İçerik satırı (aynı sku ve grup) yok. Asla dokunulmaz, yalnız listelenir. */
export function yalnizCanlida(satirlar, canli) {
  const var_ = new Set(satirlar.filter((s) => s.sku).map((s) => `${s.sku}|${s.kural}`))
  const liste = []
  for (const [sku, t] of canli) {
    for (const [kural, alanlar] of Object.entries(GRUPLAR)) {
      // akım yalnız kaynakta akım okunduysa listelenir (--icerik düzeninde akım okunmaz, "kaynakta yok" yanıltır)
      if (var_.has(`${sku}|${kural}`) || (kural === 'akim' && !satirlar.some((s) => s.kural === 'akim'))) continue
      const dolu = alanlar.filter((a) => sayi(t?.[a]) != null)
      if (dolu.length) liste.push({ sku, kural, alanlar: dolu, canli: dolu.map((a) => sayi(t[a])) })
    }
  }
  return liste
}

/* ------------------------------------------------------------------------------------------------------------------------------
 * KTL-342 · FARK SATIRLARINDAN PAKET. Saf kurucu: dosya yazmaz. Pakete yalnız iki tür girer: (a) A1 (canlı boş, `beklenen_eski: null`),
 * (b) canlı DOLU ama UnoPIM ile kaynak AYNI değerde ve canlıdan farklı (`beklenen_eski` = canlıdaki değer). Ötekiler rapora "elle bakılacak" düşer.
 * ---------------------------------------------------------------------------------------------------------------------------- */

/** Kural → karşılaştırılan hedef alanlar (icerikDegerleri'nin ürettiği adlar). Rapor kapsamı buradan türer. */
export const KURAL_ALANLARI = {
  debi: ['max_delivery_m3h'],
  devir: ['rpm_max'],
  basinc: ['max_static_pressure_pa', 'max_total_pressure_pa', 'max_pressure_pa'],
  ses: ['noise_lpa_3m_db'],
  akim: ['absorbed_current_a'],
}

/**
 * Paketin alan kuralları (sabit tablo; paket kuralı gevşetemez). Sınırlar emsal yazıcı ve paketlerden: debi ktl278, devir ktl270/278,
 * statik basınç ktl278, max_pressure ktl323. Emsali OLMAYAN iki sınır bu araçta konuldu: max_total_pressure_pa (statikle aynı) ve
 * noise_lpa_3m_db (1-120 dB). Tabloda olmayan alan paket ÜRETMEZ.
 */
export const PAKET_ALAN_KURALLARI = {
  max_delivery_m3h: { tur: 'sayi', min: 1, max: 500000 },
  rpm_max: { tur: 'sayi', min: 100, max: 20000 },
  max_static_pressure_pa: { tur: 'sayi', min: 1, max: 20000 },
  max_total_pressure_pa: { tur: 'sayi', min: 1, max: 20000 },
  max_pressure_pa: { tur: 'sayi', min: 1, max: 5000 },
  noise_lpa_3m_db: { tur: 'sayi', min: 1, max: 120 },
  absorbed_current_a: { tur: 'sayi', min: 0.01, max: 500 }, // ktl305 paketi
}

/**
 * Prototipin EKRANDA gösterdiği değer: föy (teknik-degerler), yoksa kart-dili model satırı. Anahtar `sku|kural`, değer sayı ya da null (sayı değil).
 * @returns {Map<string, {deger: number|null, kaynak: 'foy'|'kart'}>}
 */
export function gosterilenDegerler(teknikDegerler, kartDili) {
  const harita = new Map()
  const koy = (sku, nesne, kaynak) => {
    for (const k of Object.keys(KURAL_ALANLARI)) {
      if (nesne?.[k] == null || harita.has(`${sku}|${k}`)) continue
      harita.set(`${sku}|${k}`, { deger: sayi(Array.isArray(nesne[k]) ? nesne[k][0] : nesne[k]), kaynak })
    }
  }
  for (const [sku, alanlar] of Object.entries(teknikDegerler?.d ?? {})) koy(sku, alanlar, 'foy')
  for (const { sku, nesne } of kartSatirlari(kartDili)) koy(sku, nesne, 'kart')
  return harita
}

/** Kart-dili model satırları: `{sku, nesne}` (satırın son öğesi değer nesnesidir). */
function* kartSatirlari(kartDili) {
  for (const grup of Object.values(kartDili?.dal ?? {})) {
    for (const seri of Object.values(grup ?? {})) {
      for (const satir of seri ?? []) {
        const sku = satir?.[1]
        const nesne = satir?.[satir.length - 1]
        if (typeof sku !== 'string' || typeof nesne !== 'object' || nesne === null || Array.isArray(nesne)) continue
        yield { sku, nesne }
      }
    }
  }
}

const bosDeger = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')

/**
 * Sınıflanmış satırlardan paket satırları ve "elle bakılacak" listesi.
 * @param {object[]} siniflar siniflaTum(...).satirlar
 * @param {{ canli: Map<string, object>, elenmis: Set<string>|null, gosterilen: Map<string, {deger: number|null}>|null }} g
 */
export function paketSatirlari(siniflar, { canli, elenmis, gosterilen }) {
  const elle = []
  const adaylar = []
  const degerler = new Map() // sku.alan → kaynak değerleri (dosyalar arası çelişki)
  for (const r of siniflar) {
    if (r.sku) (degerler.get(`${r.sku}.${r.alan}`) ?? degerler.set(`${r.sku}.${r.alan}`, []).get(`${r.sku}.${r.alan}`)).push(r.icerik)
  }
  const elleEkle = (r, sebep) => elle.push({ dosya: r.dosya, sku: r.sku, alan: r.alan, sinif: r.sinif, sebep, icerik: r.icerik, unopim: r.unopim, canli: r.canli })
  for (const r of siniflar) {
    if (r.sinif === 'A2' || r.sinif === 'UNOPIM_FARKLI') { elleEkle(r, r.sebep); continue }
    if (r.sinif !== 'A1' && r.sinif !== 'B') continue
    let eski = null
    if (r.sinif === 'B') {
      if (r.gerilimSorunu) { elleEkle(r, r.gerilimSorunu); continue }
      if (r.durum !== 'canli_farkli') { elleEkle(r, r.unopim == null ? 'canlı dolu-farklı, yalnız kaynakta değer (UnoPIM boş)' : 'canlı dolu-farklı ve UnoPIM kaynakla aynı değil'); continue }
      // Dolu hücre ezilecek: iki kaynak "tolerans içinde" değil, AYNI değer olmalı
      if (r.unopim !== r.icerik) { elleEkle(r, `UnoPIM (${r.unopim}) ile kaynak (${r.icerik}) tam aynı değil`); continue }
      eski = canli.get(r.sku)?.[r.alan]
    }
    if (!PAKET_ALAN_KURALLARI[r.alan]) throw new Error(`PAKET ÜRETİLEMEZ: "${r.alan}" alanının sabit kuralı yok (PAKET_ALAN_KURALLARI)`)
    const kural = PAKET_ALAN_KURALLARI[r.alan]
    const gos = gosterilen?.get(`${r.sku}|${r.kural}`)
    const ham = canli.get(r.sku)?.[r.alan]
    const ciftAd = (GRUPLAR[r.kural] ?? []).find((a) => a !== r.alan && !bosDeger(canli.get(r.sku)?.[a]))
    let sebep = null
    if (!/^[A-Z]{3}-[A-Za-z0-9-]+$/.test(r.sku)) sebep = 'sku biçimi pakette kabul edilmiyor'
    else if (elenmis == null || elenmis.has(`${r.sku}.${r.alan}`)) sebep = 'elenmiş ya da denetim izinde silinmiş hücre (ya da elenmiş küme yok)'
    else if (degerler.get(`${r.sku}.${r.alan}`).some((v) => !esit(v, r.icerik))) sebep = 'kaynak dosyaları aynı hücre için farklı değer veriyor'
    else if (ciftAd) sebep = `çift ad: canlıda ${ciftAd} alanı da dolu`
    else if (gos && gos.deger !== r.icerik) sebep = `prototipin gösterdiği değer (${gos.deger}) seri tablosundakinden (${r.icerik}) farklı`
    else if (!gos) sebep = 'prototip bu değeri föy ya da kart-dili satırında göstermiyor'
    else if (r.sinif === 'A1' && !bosDeger(ham)) sebep = `canlıda sayıya çevrilemeyen değer var: ${JSON.stringify(ham)}`
    else if (r.icerik < kural.min || r.icerik > kural.max) sebep = `değer izinli aralık [${kural.min}, ${kural.max}] dışında`
    if (sebep) { elleEkle(r, sebep); continue }
    adaylar.push({ r, eski })
  }
  // Aynı hücre iki dosyadan gelirse tek satır; aynı sku'da aynı kuralın iki ayrı alanı (çift ad) paket dışı
  const tekil = new Map()
  for (const a of adaylar) if (!tekil.has(`${a.r.sku}.${a.r.alan}`)) tekil.set(`${a.r.sku}.${a.r.alan}`, a)
  const satirlar = []
  const dosyalar = new Set()
  for (const { r, eski } of tekil.values()) {
    if ([...tekil.values()].some((x) => x.r.sku === r.sku && x.r.kural === r.kural && x.r.alan !== r.alan)) { elleEkle(r, 'çift ad: aynı model için aynı büyüklük iki ayrı alan adıyla çıkıyor'); continue }
    dosyalar.add(r.dosya)
    satirlar.push({
      tablo: 'katalog_model',
      anahtar: r.sku,
      hucre: `teknik.${r.alan}`,
      beklenen_eski: eski,
      yeni: r.icerik,
      kaynak: `prototip ${r.dosya} [${r.kod}] ${r.kural} (${r.nokta}); ${r.sinif === 'B' ? 'UnoPIM ile aynı, canlı farklı' : r.sebep}`,
      alinti: r.ham ?? `${r.kural}=${r.icerik}`,
    })
  }
  return { satirlar, elle, dosyalar }
}

/** Paket nesnesi (var olan paketler/*.json biçimi). Sayımlar ve hedef satırlardan hesaplanır. */
export function paketKur({ ad, onayNo, aciklama, kaynakDosyalar, satirlar }) {
  const alan_kurallari = {}
  const beklenen_sayim = {}
  for (const s of satirlar) {
    const anahtar = `${s.tablo}.${s.hucre}`
    alan_kurallari[anahtar] = { ...PAKET_ALAN_KURALLARI[s.hucre.split('.')[1]] }
    beklenen_sayim[anahtar] = (beklenen_sayim[anahtar] ?? 0) + 1
  }
  return { paket: ad, onay_no: String(onayNo), kiraci: ONAYLI_KIRACI, aciklama, kaynak_dosyalar: kaynakDosyalar, alan_kurallari, beklenen_sayim, beklenen_hedef: new Set(satirlar.map((s) => `${s.tablo}/${s.anahtar}`)).size, satirlar }
}

/**
 * Rapora kapsam: hangi alanlar karşılaştırıldı, hangileri (canlıda, UnoPIM'de, prototipte var olup araç kuralında olmayan) karşılaştırılmadı.
 * Kapsam dışı fark sessiz kalmasın diye kurallardan ve girdilerin kendi anahtarlarından türetilir.
 */
export function alanKapsami({ unopim, canli, teknikDegerler = null, kartDili = null, dosyalar = [] }) {
  const karsilastirilan = [...new Set(Object.values(KURAL_ALANLARI).flat())].sort()
  const hedef = new Set(karsilastirilan)
  const disinda = (taraf) => [...new Set([...taraf.values()].flatMap((t) => Object.keys(t ?? {})))].filter((a) => !hedef.has(a)).sort()
  const proto = new Set()
  const kuralAdlari = new Set(Object.keys(KURAL_ALANLARI))
  for (const t of Object.values(teknikDegerler?.d ?? {})) for (const k of Object.keys(t ?? {})) if (!kuralAdlari.has(k)) proto.add(`föy/kart:${k}`)
  for (const { nesne } of kartSatirlari(kartDili)) for (const k of Object.keys(nesne)) if (!kuralAdlari.has(k)) proto.add(`föy/kart:${k}`)
  for (const { veri } of dosyalar) for (const m of Object.values(veri?.D ?? {})) for (const k of Object.keys(m ?? {})) if (!['q', 'n', 'p', 'lp', 'uygulanmaz'].includes(k)) proto.add(`seri tablosu:${k}`)
  return { karsilastirilan_alanlar: karsilastirilan, karsilastirilmayan_alanlar: { canli: disinda(canli), unopim: disinda(unopim), prototip: [...proto].sort() } }
}

/** Toplam kapısı: sınıf sayımlarının toplamı kaynak satır sayısına eşit olmalı (boş çıktı ve sessiz düşme KIRMIZI). */
export function toplamKontrol(sayim, kaynakSatir) {
  const toplam = Object.values(sayim).reduce((a, b) => a + b, 0)
  const ihlal = []
  if (kaynakSatir === 0) ihlal.push('kaynak satır sayısı 0: boş çıktı kırmızıdır')
  if (toplam !== kaynakSatir) ihlal.push(`sınıf toplamı ${toplam}, kaynak satır ${kaynakSatir}`)
  return ihlal
}
