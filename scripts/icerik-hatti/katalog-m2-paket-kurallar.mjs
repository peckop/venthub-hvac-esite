/**
 * KTL-141 · Design kaynak dosyaları + UnoPIM ürünleri → katalog_* paket satırları (saf kurallar, ağ yok).
 * Cetvel: docs/standards/pim-hatti-standard.md §3 (yazıcı kümesi) ve §3b (eşleme). Paket `durum` ve kiracı TAŞIMAZ
 * (durum panel kolonu; her satır taslak doğar). Kimlik atıfları `{ $ref: 'tablo', anahtar: [...] }` biçimindedir;
 * yükleyici bunları veritabanı kimliğine çevirir.
 */

import { modelSoneki } from './adres-haritasi-kurallar.mjs'

export const MEDYA = /^https:\/\/medya\.venthub\.com\.tr\/[^\s"'()<>\\]+$/
export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

export const ref = (tablo, ...anahtar) => ({ $ref: tablo, anahtar })
const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
const ya = (v) => (bos(v) ? null : v)
export const sonParca = (yol) => (bos(yol) ? null : String(yol).split('/').filter(Boolean).pop())

/**
 * KTL-152: Design adresleri model slug'ının sonuna `-p-<küçük harf sku>` ekler (`...-260m3h-p-vrt-17160`);
 * şema (ifade indeksi `slug || '-p-' || lower(sku)`) ve vitrin kodu soneksiz slug bekler. Sonek burada soyulur.
 */
export const modelSlug = (yol, sku) => {
  const s = sonParca(yol)
  if (s === null) return null
  const sonek = modelSoneki(sku)
  return s.endsWith(sonek) ? s.slice(0, -sonek.length) : s
}

/** Paket kapısı: katalog_model slug'ı `-p-<küçük harf sku>` ile bitemez. Dönüş: hatalı satırların sku listesi. */
export function slugSonekHatalari(paket) {
  const hatali = []
  for (const { tablo, satirlar } of paket) {
    if (tablo !== 'katalog_model') continue
    for (const s of satirlar) {
      const sonek = modelSoneki(s.sku)
      for (const alan of ['slug_tr', 'slug_en']) {
        if (typeof s[alan] === 'string' && s[alan].endsWith(sonek)) hatali.push(`${s.sku}.${alan}`)
      }
    }
  }
  return hatali
}

const TEKNIK_DISI = /^(sku|url_key|image|brand|vat_rate_percent|list_price_.*|adres_.*|gallery.*|image_alt.*)$/

/** UnoPIM değerleri + özellik sözlüğü → katalog_model.teknik. Dönüş: { teknik, notlar }. */
export function teknikDonustur(common, ozellik) {
  const teknik = {}
  const notlar = []
  for (const [k, v] of Object.entries(common || {})) {
    if (TEKNIK_DISI.test(k) || bos(v)) continue
    let d = v
    if (typeof v === 'object' && !Array.isArray(v) && 'amount' in v) d = Number(v.amount)
    else if (v === 'true' || v === 'false') d = v === 'true'
    else if (typeof v === 'string' && ozellik[k]?.bicim === 'say' && /^-?\d+(\.\d+)?$/.test(v)) d = Number(v)
    if (typeof d === 'number' && !Number.isFinite(d)) { notlar.push(`${k}: sayı değil`); continue }
    teknik[k] = d
  }
  return { teknik, notlar }
}

/** Sözlük: grup, özellik, değer satırları. `ek` = paketin eklediği anahtarlar (eğri etiketi). */
export function sozlukSatirlari(sozluk, ek = {}) {
  const grup = Object.entries(sozluk.grup).map(([kod, [tr, en]], i) => ({ kod, etiket_tr: tr, etiket_en: en, sira: i, kaynak: 'design-ozellik-sozlugu' }))
  const ozellik = Object.entries({ ...sozluk.ozellik, ...ek }).map(([anahtar, o]) => ({
    anahtar, etiket_tr: o.tr, etiket_en: ya(o.en), grup: o.grup, birim: ya(o.birim), sira: o.sira ?? null, bicim: ya(o.bicim), kaynak: 'design-ozellik-sozlugu',
  }))
  const deger = []
  for (const [anahtar, kume] of [['discharge_type', sozluk.atis], ['wiring', sozluk.kablo]]) {
    for (const [i, [kod, [tr, en]]] of Object.entries(Object.entries(kume || {}))) {
      deger.push({ ozellik_id: ref('katalog_ozellik', anahtar), kod, etiket_tr: tr, etiket_en: en, sira: Number(i), kaynak: 'design-ozellik-sozlugu' })
    }
  }
  return { grup, ozellik, deger }
}

/**
 * Görünen marka adı (KTL-156). Kaynak: UnoPIM `brand` seçeneklerinin en_US etiketi (16 Aralık okuması); Flexiva UnoPIM'de yok,
 * adı prototipten (templates/_kart/katalog.js MARKA). Paket yeniden yüklenince canlı ad küçük harfli koda dönmesin diye burada.
 */
export const MARKA_ADLARI = {
  vortice: 'Vortice',
  seat: 'SEAT',
  avens: 'AVenS',
  'nicotra-gebhardt': 'Nicotra Gebhardt',
  danfoss: 'Danfoss',
  casals: 'Casals',
  flexiva: 'Flexiva',
}

export function markaSatirlari(katalog, adres, markaBilgi) {
  return katalog.marka.map((m) => {
    const kod = m.id
    const b = markaBilgi.bilgi?.[kod]
    const al = (ad) => b?.satir?.find((s) => s[0] === ad)?.[1]
    const mensei = al('Menşei')
    const yil = Number(al('Kuruluş'))
    return {
      kod, ad: MARKA_ADLARI[kod] || adres.marka?.[kod]?.ad || adres.marka?.[kod]?.tr?.ad || kod, slug: kod,
      mensei_tr: ya(mensei), mensei_en: ya(mensei ? markaBilgi.en?.[mensei] : null),
      kurulus_yili: Number.isInteger(yil) && yil > 0 ? yil : null,
      merkez: ya(al('Merkez')), grup: ya(al('Grup')), web_url: ya(b?.web), kaynak: 'design-marka-bilgi',
    }
  })
}

/**
 * Yeni kategori ağacı (katalog-grup): grup = kademe 1, tür = kademe 2. Sayfası olmayan düğüm baslik=true.
 * Aynı türün ikinci grubu ve `baglanti` listesindeki türler kategori bağına, seriler seri bağına girer.
 */
export function kategoriSatirlari(grupDosyasi, adres, katalog) {
  const kademe1 = []
  const kademe2 = new Map()
  const baglanti = []
  const aileBaglanti = []
  const atlanan = []
  const aileKategori = new Map()
  const kart = (id) => adres.kategori?.[id]
  const satir = (id, ad, kademe, ust) => {
    const a = kart(id)
    const eski = katalog.dal?.[id]
    return {
      kod: id, kademe, ust_id: ust ? ref('katalog_kategori', ust) : null, baslik: !a, slug_tr: sonParca(a?.tr), slug_en: sonParca(a?.en),
      ad_tr: ya(ad?.tr) || ya(a?.ad?.tr) || ya(eski?.ad) || id, ad_en: ya(ad?.en) || ya(a?.ad?.en) || ya(eski?.en),
      aciklama_tr: ya(eski?.ac?.tr), aciklama_en: ya(eski?.ac?.en),
      gorsel_yol: eski?.g && MEDYA.test(eski.g) ? eski.g : null, kaynak: 'design-katalog-grup',
    }
  }
  const ata = (aileKodu, kategori) => {
    if (!aileKategori.has(aileKodu)) aileKategori.set(aileKodu, kategori)
    else if (aileKategori.get(aileKodu) !== kategori) aileBaglanti.push({ kategori_id: ref('katalog_kategori', kategori), aile_id: ref('katalog_aile', aileKodu), kaynak: 'design-katalog-grup' })
  }
  const gruplar = [...grupDosyasi.grup].sort((a, b) => (a.sira ?? 0) - (b.sira ?? 0))
  gruplar.forEach((g) => {
    kademe1.push(satir(g.id, g.ad, 1, null))
    for (const s of g.seri || []) ata(s.id, g.id)
    for (const t of g.tur || []) {
      if (!kademe2.has(t.id)) kademe2.set(t.id, satir(t.id, t.ad, 2, g.id))
      else baglanti.push({ kategori_id: ref('katalog_kategori', t.id), ebeveyn_id: ref('katalog_kategori', g.id), kaynak: 'design-katalog-grup' })
      for (const s of t.seri || []) ata(s.id, t.id)
    }
  })
  for (const g of gruplar) {
    for (const b of kart(g.id)?.baglanti || []) {
      if (kademe2.has(b)) {
        if (kademe2.get(b).ust_id.anahtar[0] !== g.id && !baglanti.some((x) => x.kategori_id.anahtar[0] === b && x.ebeveyn_id.anahtar[0] === g.id)) {
          baglanti.push({ kategori_id: ref('katalog_kategori', b), ebeveyn_id: ref('katalog_kategori', g.id), kaynak: 'design-adres' })
        }
      } else if (kademe1.some((k) => k.kod === b)) {
        // Hedef kendisi 1. kademe grup: veritabanı kademe+1 ister, kategori bağı kurulamaz (Design'a bildirilir).
        atlanan.push({ anahtar: `${g.id} → ${b}`, neden: 'bağlantı hedefi 1. kademe grup: kategori bağı kurulamaz' })
      } else aileBaglanti.push({ kategori_id: ref('katalog_kategori', g.id), aile_id: ref('katalog_aile', b), kaynak: 'design-adres' })
    }
  }
  return { kademe1, kademe2: [...kademe2.values()], baglanti, aileBaglanti, aileKategori, atlanan }
}

export function ustAileSatirlari(adres, markalar) {
  const markaKodu = (ad) => markalar.find((m) => m.ad.toLowerCase() === String(ad).toLowerCase())?.kod || String(ad).toLowerCase()
  return Object.entries(adres.aileSayfa).map(([kod, u]) => ({
    kod, marka_id: ref('katalog_marka', markaKodu(u.marka)), ad: u.ad, slug_tr: sonParca(u.tr), slug_en: sonParca(u.en), kaynak: 'design-adres',
  }))
}

/**
 * KTL-143: Design'da kapağı olmayan seriler. Prototip bu serilerin kartında ilk modelin fotoğrafını gösterir;
 * paket yeniden yüklenince canlı kapak boşa dönmesin diye burada.
 */
export const SERI_KAPAKLARI = {
  'vortice-k-range': 'https://medya.venthub.com.tr/vortice-k-range/VRT-10204.webp',
  'vortice-platt': 'https://medya.venthub.com.tr/vortice-platt/VRT-12108.webp',
  'vortice-penta': 'https://medya.venthub.com.tr/vortice-penta/VRT-12103.webp',
  'avens-qe-b-kasa': 'https://medya.venthub.com.tr/avens-qe-b-kasa/AVE-11560.webp',
}

/**
 * KTL-160: seri adı, prototipin kuralıyla (templates/_kart/katalog.js `seriAd` + `markaOn`; OPS-763: ölçüt prototip):
 * kart-dili-veri seri.ad/en, yoksa katalogdaki sAd/sAdEn; sondaki "Serisi/Series" atılır; ad markayla
 * başlamıyorsa marka öne yazılır. Kaynakta kısa ad yoksa o dil için null (çağıran mevcut adı korur).
 */
export function seriAdlari(katalog, kartDili) {
  const kart = new Map()
  for (const k of kartDili.kok) for (const d of k.dal) for (const s of d.seri || []) kart.set(s.f, s)
  const terim = (s) => s.replace(/Radyal \(Santrifüj\) Fanlar/g, 'Radyal Fanlar')
  const sonuc = {}
  for (const [kod, a] of Object.entries(katalog.aile)) {
    const s = kart.get(kod)
    const marka = s?.marka || MARKA_ADLARI[a.m] || a.m
    const tam = (ham) => {
      if (!ham) return null
      const ad = String(ham).replace(/\s+(serisi|series)$/i, '')
      const k = ad.toLocaleLowerCase('tr')
      const m = String(marka).toLocaleLowerCase('tr')
      return k === m || k.startsWith(`${m} `) ? ad : `${marka} ${ad}`
    }
    const tr = s?.ad ?? a.sAd
    sonuc[kod] = { tr: tam(tr ? terim(tr) : null), en: tam(s?.en ?? a.sAdEn ?? a.sAd) }
  }
  return sonuc
}

export function aileSatirlari(katalog, adres, aileKategori, kartDili) {
  const adlar = kartDili ? seriAdlari(katalog, kartDili) : {}
  const satirlar = []
  const atlanan = []
  for (const [kod, a] of Object.entries(katalog.aile)) {
    const adr = adres.aile?.[kod]
    const kategori = aileKategori.get(kod) || a.d || a.k
    if (!adr) { atlanan.push({ anahtar: kod, neden: 'adres.json içinde seri adresi yok' }); continue }
    satirlar.push({
      kod, marka_id: ref('katalog_marka', a.m), kategori_id: ref('katalog_kategori', kategori),
      ust_aile_id: adr.aile ? ref('katalog_ust_aile', adr.aile) : null, seri_kodu: ya(a.kod), ad_tr: adlar[kod]?.tr ?? a.ad, ad_en: adlar[kod]?.en ?? ya(a.en),
      slug_tr: sonParca(adr.tr), slug_en: sonParca(adr.en), aciklama_tr: ya(a.ac), aciklama_en: ya(a.ace),
      kapak_gorsel_yol: a.g && MEDYA.test(a.g) ? a.g : SERI_KAPAKLARI[kod] ?? null, kaynak: 'design-katalog',
    })
  }
  return { satirlar, atlanan }
}

export function modelSatirlari(urunler, katalog, adres, ozellik, gizliEgri = new Set()) {
  const satirlar = []
  const atlanan = []
  const kademeler = []
  for (const u of urunler) {
    const k = katalog.urun[u.sku]
    if (!k) { atlanan.push({ anahtar: u.sku, neden: 'Design kataloğunda ve adres.json içinde yok (sonradan açılan)' }); continue }
    const c = u.values.common
    const dil = u.values.channel_locale_specific?.default || {}
    const adr = adres.model?.[u.sku]
    const ortak = { ...c }
    const egriGecerli = c.pq_curve && ['kitapcik_tablo', 'kitapcik_grafik', 'turetilmis'].includes(c.pq_curve_kaynak) && !gizliEgri.has(u.sku)
    if (!egriGecerli) { delete ortak.pq_curve; delete ortak.pq_curve_kaynak; delete ortak.pq_curve_kaynak_ref }
    const { teknik } = teknikDonustur(ortak, ozellik)
    satirlar.push({
      sku: u.sku, aile_id: ref('katalog_aile', k.f), ad_tr: dil.tr_TR?.name || k.a, ad_en: ya(dil.en_US?.name),
      kisa_aciklama_tr: ya(k.b?.tr), kisa_aciklama_en: ya(k.b?.en), slug_tr: modelSlug(adr?.tr, u.sku), slug_en: modelSlug(adr?.en, u.sku),
      teknik, kaynak: 'unopim',
    })
    if (egriGecerli) {
      let nokta = null
      try { nokta = JSON.parse(c.pq_curve) } catch { nokta = null }
      if (nokta) {
        kademeler.push({
          model_id: ref('katalog_model', u.sku), kademe_no: 1, egri_pq: nokta,
          kaynak: { tur: c.pq_curve_kaynak, ref: c.pq_curve_kaynak_ref || null },
        })
      }
    }
  }
  return { satirlar, atlanan, kademeler }
}

export function gorselSatirlari(modelSkulari, katalog) {
  const satirlar = []
  const atlanan = []
  for (const sku of modelSkulari) {
    const u = katalog.urun[sku]
    const seri = (u.gs?.length ? [].concat(u.gs) : katalog.aile[u.f]?.g ? [katalog.aile[u.f].g] : [])
    const gorulen = new Set()
    let sira = 0
    for (const [liste, tur] of [[u.g || [], 'model'], [seri, 'seri']]) {
      for (const yol of liste) {
        if (gorulen.has(yol)) continue
        gorulen.add(yol)
        if (!MEDYA.test(yol)) { atlanan.push({ anahtar: sku, neden: `medya dışı görsel yolu: ${yol}` }); continue }
        satirlar.push({ model_id: ref('katalog_model', sku), yol, foto_turu: tur, sira: sira++, kaynak: 'design-katalog' })
      }
    }
  }
  return { satirlar, atlanan }
}

export function sssSatirlari(sss, kategoriKodlari) {
  const satirlar = []
  const atlanan = []
  for (const [kategori, liste] of Object.entries(sss)) {
    if (kategori.startsWith('_')) continue
    if (!kategoriKodlari.has(kategori)) { atlanan.push({ anahtar: kategori, neden: `SSS kategorisi ağaçta yok (${liste.length} soru)` }); continue }
    liste.forEach((q, i) => satirlar.push({
      kategori_id: ref('katalog_kategori', kategori), sira: i, soru_tr: q.s.tr, soru_en: ya(q.s.en), cevap_tr: q.c.tr, cevap_en: ya(q.c.en),
      kaynak: 'design-grup-sss',
    }))
  }
  return { satirlar, atlanan }
}

/** Uygulama alanları, bölümler, bölüm kalemleri, seri etiketleri, mekân ve bina sayfaları. */
// Onaylı adres düzeltmesi (OPS kararı, 14 Aralık 2026): sığınak mekân sayfasının EN adresi uygulama alanıyla
// aynıydı. Yalnız Design değeri hâlâ çakışan eski değerse uygulanır; kaynak düzelince kendiliğinden etkisiz kalır.
const MAHAL_ADRES_EN = { siginak: { eski: '/en/application/shelter-ventilation', yeni: '/en/application/shelter-room-ventilation' } }
const mahalAdresEn = (kod, deger) => (MAHAL_ADRES_EN[kod]?.eski === deger ? MAHAL_ADRES_EN[kod].yeni : deger)

export function uygulamaSatirlari(uyg, etiket, aileKodlari, mekanGorsel = {}, aileKategori = new Map()) {
  const kume = []
  const alan = []
  const bolum = []
  const kalem = []
  const aileUyg = []
  const mahal = []
  const parca = []
  const atlanan = []
  const kumeOf = new Map()
  for (const [kod, k] of Object.entries(uyg.kumeler || {})) {
    kume.push({ kod, anahtar: ya(k.anahtar), onay: ya(k.onay), notu: ya(k.not), kaynak: 'design-uygulama-alani' })
    for (const a of k.alanlar || []) kumeOf.set(a, kod)
  }
  const alanKodlari = new Set(uyg.alanlar.map((a) => a.id))
  for (const a of uyg.alanlar) {
    alan.push({
      kod: a.id, kume_id: kumeOf.has(a.id) ? ref('uygulama_kumesi', kumeOf.get(a.id)) : null, sira: a.sira ?? null,
      ad_tr: a.ad.tr, ad_en: ya(a.ad.en), adres_tr: ya(a.adres?.tr), adres_en: ya(a.adres?.en), onay: ya(a.onay), kaynak: 'design-uygulama-alani',
    })
    ;(a.bolumler || []).forEach((b, i) => {
      // KTL-162: prototipte bölümün içeriği = (kural.tur ∩ açık seri etiketi) ∪ icerik − cikar. `icerik` girişi çıplak
      // tür kodu (o türün tüm serileri), `tür:seri` ya da seri kodu; `cikar` girişi de `tür:seri` yazılabilir.
      const girisler = (b.icerik || []).map(String)
      const cikan = new Set((b.cikar || []).map((x) => String(x).split(':').pop()))
      const ciplakTur = girisler.filter((g) => !g.includes(':') && !aileKodlari.has(g))
      const etiketliKural = !!b.kural?.etiket
      // Kuralı olmayan bölümde kapsam `icerik` türleridir; etiket yok, türün tüm serileri girer.
      const tur = b.kural?.tur?.length ? b.kural.tur : etiketliKural ? [] : ciplakTur
      bolum.push({
        alan_id: ref('uygulama_alani', a.id), kod: b.id, sira: i, ad_tr: b.ad.tr, ad_en: ya(b.ad.en), kural_etiket: ya(b.kural?.etiket),
        kural_tur: tur.length ? tur : null, ana_sayfa: !!b.anaSayfa, kaynak: 'design-uygulama-alani',
      })
      const dahil = new Set(girisler.map((g) => (g.includes(':') ? g.split(':')[1] : g)).filter((g) => aileKodlari.has(g)))
      // Etiketli bölümde çıplak türün, açık etiketle kurala girmeyen serileri tek tek yazılır (yoksa bölümde görünmez).
      if (etiketliKural) {
        for (const aileKodu of aileKodlari) {
          const kategori = aileKategori.get(aileKodu)
          if (!ciplakTur.includes(kategori)) continue
          if (tur.includes(kategori) && etiket.seri?.[aileKodu]?.includes(b.kural.etiket)) continue
          dahil.add(aileKodu)
        }
      }
      const yaz = (aileKodu, haric) => kalem.push({ bolum_id: ref('uygulama_bolumu', a.id, b.id), aile_id: ref('katalog_aile', aileKodu), haric, kaynak: 'design-uygulama-alani' })
      for (const aileKodu of dahil) if (!cikan.has(aileKodu)) yaz(aileKodu, false)
      for (const aileKodu of cikan) if (aileKodlari.has(aileKodu)) yaz(aileKodu, true)
    })
  }
  for (const [aileKodu, alanlar] of Object.entries(etiket.seri || {})) {
    if (!aileKodlari.has(aileKodu)) { atlanan.push({ anahtar: aileKodu, neden: 'uygulama etiketi olan seri paket serilerinde yok' }); continue }
    for (const a of alanlar) {
      if (!alanKodlari.has(a)) { atlanan.push({ anahtar: `${aileKodu}:${a}`, neden: 'uygulama alanı yok' }); continue }
      aileUyg.push({ aile_id: ref('katalog_aile', aileKodu), alan_id: ref('uygulama_alani', a), kaynak: 'design-seri-uygulama-etiket' })
    }
  }
  // KTL-148 (OPS, 15 Aralık 2026): açık seri etiketi (seri-uygulama-etiket.json) olmayan seriye, uygulama bölümlerinin kuralından etiket türetilir.
  // Seri bölümün `icerik` listesinde geçiyorsa (ya da kuralında etiket OLMAYAN bölümün `kural.tur` kategorisindeyse) alan etiketi olur; bölümün `cikar` listesindeki seri
  // hariçtir. Açık etiketi olan seriye dokunulmaz (açık etiket kuralı ezer). Yayına geçen her serinin en az bir etiketi olmalıdır (veritabanı kuralı).
  const acikEtiketli = new Set(aileUyg.map((x) => x.aile_id.anahtar[0]))
  const turetilen = new Set()
  for (const a of uyg.alanlar) {
    for (const b of a.bolumler || []) {
      // `icerik` girişi üç biçimde: çıplak tür kodu (o türün tüm serileri), `tür:seri` (yalnız o seri) ya da çıplak seri kodu.
      const girisler = (b.icerik || []).map(String)
      // KTL-163: etiketli kural `tür ∩ açık etiket` demektir; türün tamamına alan etiketi vermek (ATEX olmayan fana ATEX) yanlıştır.
      const turler = new Set([...(b.kural?.etiket ? [] : b.kural?.tur || []), ...girisler.filter((g) => !g.includes(':'))])
      const icerik = new Set(girisler.map((g) => (g.includes(':') ? g.split(':')[1] : g)))
      const haric = new Set((b.cikar || []).map((x) => String(x).split(':').pop()))
      for (const aileKodu of aileKodlari) {
        if (acikEtiketli.has(aileKodu) || haric.has(aileKodu)) continue
        if (!turler.has(aileKategori.get(aileKodu)) && !icerik.has(aileKodu)) continue
        if (turetilen.has(`${aileKodu}:${a.id}`)) continue
        turetilen.add(`${aileKodu}:${a.id}`)
        aileUyg.push({ aile_id: ref('katalog_aile', aileKodu), alan_id: ref('uygulama_alani', a.id), kaynak: 'design-uygulama-kural' })
      }
    }
  }
  const bolumAnahtar = new Set(bolum.map((b) => `${b.alan_id.anahtar[0]}/${b.kod}`))
  for (const m of uyg.mahaller || []) {
    const h = m.hikaye || {}
    mahal.push({
      kod: m.id, tip: m.tip, ad_tr: m.ad.tr, ad_en: ya(m.ad.en), mekanlar: m.mekanlar?.length ? m.mekanlar : null,
      baslik_tr: ya(m.baslik?.tr), baslik_en: ya(m.baslik?.en), alt_tr: ya(m.alt?.tr), alt_en: ya(m.alt?.en),
      adres_tr: ya(m.adres?.tr), adres_en: mahalAdresEn(m.id, ya(m.adres?.en)), hikaye_gorsel: mekanGorsel[`${h.gorsel}|${m.id}`] || null,
      hikaye_ust_tr: ya(h.ust?.tr), hikaye_ust_en: ya(h.ust?.en), hikaye_baslik_tr: ya(h.baslik?.tr), hikaye_baslik_en: ya(h.baslik?.en),
      hikaye_metin_tr: ya(h.metin?.tr), hikaye_metin_en: ya(h.metin?.en), kaynak: 'design-uygulama-alani',
    })
    ;(m.parca || []).forEach(([a, b], i) => {
      if (!bolumAnahtar.has(`${a}/${b}`)) { atlanan.push({ anahtar: `${m.id}:${a}/${b}`, neden: 'mekân parçasının bölümü yok' }); return }
      parca.push({ mahal_id: ref('uygulama_mahal', m.id), bolum_id: ref('uygulama_bolumu', a, b), sira: i, kaynak: 'design-uygulama-alani' })
    })
  }
  return { kume, alan, bolum, kalem, aileUyg, mahal, parca, atlanan }
}
