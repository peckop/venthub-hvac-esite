/**
 * KTL-209 · model adres (slug) düzeltmesi: SAF kurallar (ağ yok). Yazıcı `adres-yaz.mjs`, veri `adres-manifest.json`.
 *
 * Yayındaki modelin adresi değiştirilemez (`katalog_yukle` kural C, `katalog_satir_dogrula`): üç adım gerekir.
 *   1. modeli taslağa çek (adres aynen), 2. adresi yaz (taslakta serbest), 3. yeniden yayınla.
 * Her adımın ön koşulu canlı durumdan doğrulanır; araya başka değişiklik girmişse paket durur.
 */
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Manifest ihlalleri (boş = temiz). Satır: { sku, slug_tr:{eski,yeni}, slug_en:{eski,yeni}, durum }. */
export function manifestIhlalleri(m) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  if (!Array.isArray(m?.modeller) || m.modeller.length === 0) return [...h, 'modeller boş']
  const sku = new Set()
  const yeniler = new Map()
  for (const r of m.modeller) {
    if (sku.has(r.sku)) h.push(`${r.sku}: iki kez`)
    sku.add(r.sku)
    if (r.durum !== 'yayinda') h.push(`${r.sku}: manifest yayındaki modeller içindir (durum ${r.durum})`)
    for (const dil of ['slug_tr', 'slug_en']) {
      const a = r[dil]
      if (!a?.eski || !a?.yeni) { h.push(`${r.sku}.${dil}: eski ve yeni adres ikisi de dolu olmalı`); continue }
      if (a.eski === a.yeni) h.push(`${r.sku}.${dil}: eski ile yeni aynı`)
      if (!SLUG.test(a.yeni)) h.push(`${r.sku}.${dil}: yeni adres biçimi geçersiz (${a.yeni})`)
      const k = `${dil}:${a.yeni}`
      if (yeniler.has(k)) h.push(`${r.sku}.${dil}: yeni adres ${yeniler.get(k)} ile aynı`)
      yeniler.set(k, r.sku)
    }
  }
  return h
}

/**
 * Bir model için canlı duruma göre sıradaki adım.
 * 'taslaga-cek' | 'adres-yaz' | 'yayinla' | 'bitti' | 'kilit'
 * Kilit: adres eski ile yeni dışında bir değerde, ya da durum beklenmedik.
 */
export function adimKarari(canli, r) {
  if (!canli) return { adim: 'kilit', neden: 'canlıda yok' }
  const tr = canli.slug_tr
  const en = canli.slug_en
  const eski = tr === r.slug_tr.eski && en === r.slug_en.eski
  const yeni = tr === r.slug_tr.yeni && en === r.slug_en.yeni
  if (!eski && !yeni) return { adim: 'kilit', neden: `adres beklenen değil (tr ${tr}, en ${en})` }
  if (canli.durum === 'yayinda') return { adim: eski ? 'taslaga-cek' : 'bitti' }
  if (canli.durum === 'taslak') return { adim: eski ? 'adres-yaz' : 'yayinla' }
  return { adim: 'kilit', neden: `durum beklenmedik (${canli.durum})` }
}

/** Her adım için RPC satırı (kısmi güncelleme: yalnız sku + değişen kolonlar). */
export const adimSatiri = (adim, r) =>
  adim === 'taslaga-cek' ? { sku: r.sku, durum: 'taslak' }
    : adim === 'adres-yaz' ? { sku: r.sku, slug_tr: r.slug_tr.yeni, slug_en: r.slug_en.yeni }
      : adim === 'yayinla' ? { sku: r.sku, durum: 'yayinda' }
        : null

/** Yeni adres başka modelde (ya da eski adres tablosunda) zaten var mı: canlı adres kümesine karşı. */
export function cakismalar(manifest, digerAdresler) {
  const h = []
  for (const r of manifest.modeller) {
    for (const dil of ['slug_tr', 'slug_en']) {
      const bulundu = digerAdresler.find((d) => d.sku !== r.sku && d[dil] === r[dil].yeni)
      if (bulundu) h.push(`${r.sku}.${dil}: yeni adres ${bulundu.sku} modelinde zaten var`)
    }
  }
  return h
}

/**
 * Geri alma planı: yedekteki model yeni adresteyse eski adrese döner. Yedek manifestle bağlı: sku ve eski/yeni adresler manifestten alınır,
 * yedek yalnız hangi modellerin yazıldığını seçer (bilinmeyen/yinelenen sku yasak).
 */
export function yedekIhlalleri(yedek, manifest) {
  const h = []
  const goruldu = new Set()
  for (const u of yedek?.modeller ?? []) {
    const m = manifest.modeller.find((x) => x.sku === u.sku)
    if (!m) { h.push(`yedekteki model ${u.sku} manifestte yok`); continue }
    if (goruldu.has(u.sku)) h.push(`yedekte ${u.sku} iki kez`)
    goruldu.add(u.sku)
    if (u.slug_tr !== m.slug_tr.eski || u.slug_en !== m.slug_en.eski) h.push(`${u.sku}: yedeğin eski adresleri manifestle aynı değil`)
    if (u.durum !== 'yayinda') h.push(`${u.sku}: yedekteki önceki durum yayında değil`)
  }
  return h
}

/**
 * Başlangıç kararı (taze yazımdan önce): canlıda zaten TASLAKTA olan model (kasıtlı taslak olabilir) pakete alınmaz; betik yalnız kendi taslağa çektiğini yayınlar.
 * Hedef adreste ya da eski adreste yayında olan model geçer.
 */
export function baslangicKarari(canli, r) {
  const k = adimKarari(canli, r)
  if (k.adim === 'adres-yaz' || k.adim === 'yayinla') return { adim: 'kilit', neden: 'model canlıda zaten taslakta (kasıtlı taslak olabilir; betik yalnız kendi taslağa çektiğini yayınlar)' }
  return k
}

/**
 * Taslaktan yayına geçişin canlıda geçeceğine dair ön koşullar (`katalog_satir_dogrula`): geçerli (arşivde olmayan) görsel ve, satıştaki modelde
 * (teklif_modu kapalı), geçerli standart fiyat. Kuru koşu yalnız 1. adımı doğruladığı için 3. adımın reddi yazımdan ÖNCE burada yakalanır.
 * @param {{ sku: string, id: string, teklif_modu: boolean|null }} model
 * @param {number} gorselSayisi arşivde olmayan görsel sayısı
 * @param {Array<{ net: number, durum: string, gecerli_bas: string, gecerli_bit: string|null, liste_id: string }>} fiyatlar
 * @param {Set<string>} standartListeler aktif, arşivde olmayan 'standart' liste kimlikleri
 * @param {number} [simdi]
 */
export function yayinOnKosulIhlalleri(model, gorselSayisi, fiyatlar, standartListeler, simdi = Date.now()) {
  const h = []
  if (!(gorselSayisi > 0)) h.push(`${model.sku}: geçerli görseli yok (yayına geri dönemez)`)
  if (model.teklif_modu === false) {
    const var_ = fiyatlar.some((f) => standartListeler.has(f.liste_id) && f.durum !== 'arsiv' && Number(f.net) > 0 && Date.parse(f.gecerli_bas) <= simdi && (!f.gecerli_bit || Date.parse(f.gecerli_bit) > simdi))
    if (!var_) h.push(`${model.sku}: satıştaki model ama geçerli standart fiyatı yok (yayına geri dönemez)`)
  }
  return h
}
