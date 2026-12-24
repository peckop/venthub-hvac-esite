/**
 * ÜÇLÜ KARŞILAŞTIRMA ÇEKİRDEĞİ (KTL-189; kural: docs/standards/pim-hatti-standard.md §8 "Veri merkezi").
 * SAF modül: dosya, ağ, veritabanı yok; CLI (`icerik-uclu-kontrol.mjs`) girdileri okuyup buraya verir; vitest bozma testiyle kilitler.
 *
 * Üç taraf: İçerik seri tabloları (Design İçerik'in güncel PDF'ten çıkardığı `*-veri-*.json`, `D` nesnesi) ↔ UnoPIM ↔ canlı `katalog_model.teknik`.
 * Karşılaştırma ALAN ADI ve ÖLÇÜM NOKTASI birlikte eşleşince yapılır: ses için "hangi noktada ölçüldü" İçerik tarafında yazılı olmayan
 * değer, eski `noise_level_db_a` alanıyla ASLA eşit sayılmaz (62 modelde yanlış fark ve yanlış "doğru" bu yüzden doğmuştu).
 * Eski özet dosyası (`katalog-2026-10-04.json`), veritabanı dökümleri ve 2020 baskıları değer kaynağı DEĞİLDİR; kaynak yalnız İçerik klasörüdür.
 */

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
      const ekle = (kural, alan, nokta, deger) => { if (deger != null) satirlar.push({ dosya, kod, sku, kural, alan, nokta, icerik: deger }) }
      if (!uyg.has('q')) ekle('debi', 'max_delivery_m3h', 'en yüksek hız', enBuyuk(m.q)); else atlanan.uygulanmaz++
      if (!uyg.has('n')) ekle('devir', 'rpm_max', 'en yüksek hız', enBuyuk(m.n)); else atlanan.uygulanmaz++
      if (uyg.has('p')) atlanan.uygulanmaz++
      else if (veri?.turetilen?.[kod]?.p) atlanan.egridenTuretilmis++ // eğriden okunan basınç tablo değeri değildir: karşılaştırılmaz
      else ekle('basinc', basincAlani, 'en yüksek hız', enBuyuk(m.p))
      if (!uyg.has('lp') && (m.lp ?? []).length) {
        const sn = SES_NOKTALARI[onek]
        if (sn) ekle('ses', sn.alan, sn.nokta, enBuyuk(m.lp)); else atlanan.noktaYazilmamis++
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
 * Üçlü karşılaştırma. `unopim` ve `canli`: Map<sku, {alan: değer}>.
 * Her satır: İçerik, UnoPIM, canlı değeri; sitenin okuduğu alan ve değer (yalnız ses); durum.
 * `kabul`: gerekçeli kabul edilen fark listesi (icerik-uclu-kabul.mjs); yalnız tam değer çiftinde kırmızıyı 'kabul_edilen_fark'a çevirir.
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
    if (KIRMIZI_DURUMLAR.has(durum)) {
      const k = kabulBul(kabul, s, u ?? null, c ?? null)
      if (k) { durum = 'kabul_edilen_fark'; kabulNeden = k.neden; kabulKanit = k.kanit }
    }
    let siteAlan = null; let siteDeger = null; let siteUyumlu = null
    if (s.kural === 'ses' && s.sku && canli.has(s.sku)) {
      for (const a of siteSesSirasi) { const v = oku(canli, s.sku, a); if (v != null) { siteAlan = a; siteDeger = v; break } }
      siteUyumlu = siteAlan == null ? null : (siteAlan === s.alan || esit(s.icerik, siteDeger))
    }
    sonuc.push({ ...s, unopim: u ?? null, canli: c ?? null, durum, kabulNeden, kabulKanit, siteAlan, siteDeger, siteUyumlu })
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
