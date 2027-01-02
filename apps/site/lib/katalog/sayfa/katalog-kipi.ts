/**
 * Katalog modu görüntüleyicisinin SAF mantığı (URN-324; şartname KM-1…KM-11, prototip `Aile.dc.html` `katModel`): katalog sayfalarındaki model anahtarını
 * sayfadaki bir modele eşler, model kartının özetini kurar. DB, DOM ve React yok.
 *
 * Katman öğesinin 8. alanı üreticinin sayfa anahtarıdır (`m100_QUIET_ES`: çap 100 + sözcükler QUIET, ES) ya da bunların listesidir. Modelin adı
 * ("Lineo 100 Quiet ES") bu sözcükleri taşır: eşleme, adında çap sayısı ve TÜM sözcükler geçen modeller arasında fazla sözcüğü en az olanı seçer
 * (prototipte aynı kural). Eşleşme yoksa `null`: çağıran hiçbir işlem yapmaz.
 */

/** Görüntüleyicinin bildiği model: kart özeti, adresler ve teklif/kıyas bilgisi. */
export interface KatalogKipiModeli {
  sku: string
  ad: string
  kod?: string
  /** Kartın ikinci satırı ("300 m³/h · 40,7 dB(A)"); değeri olan alanlardan kurulur, hiçbiri yoksa yok. */
  ozet?: string
  adlar: { tr: string | null; en: string | null }
  adresler: { tr: string | null; en: string | null }
  foto?: string
}

const normal = (s: string): string[] =>
  s
    .toLocaleLowerCase('en-US')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter((p) => p !== '')

const dizgeNormal = (s: string): string => normal(s).join('')

/** Tek anahtar (`m100_QUIET_ES` ya da sku/kod) → model; yoksa `null`. */
export function katalogAnahtariniEsle(anahtar: string, modeller: readonly KatalogKipiModeli[]): KatalogKipiModeli | null {
  const ham = anahtar.trim()
  if (ham === '') return null
  const tam = dizgeNormal(ham)
  const tireli = `-${ham.toLocaleLowerCase('en-US')}`
  // 1) sku ya da model kodu (marka öneksiz kod da kabul: "11201" → "VRT-11201").
  const dogrudan = modeller.find((m) => {
    const sku = dizgeNormal(m.sku)
    const kod = m.kod === undefined ? '' : dizgeNormal(m.kod)
    // Prototip `katModel` (Aile.dc.html:130): `s === kod || s.endsWith('-' + kod)`; marka öneksiz anahtar ("11201", "ED-400") sku'nun tire sonrası kuyruğudur (VRT-ED-400).
    return sku === tam || (kod !== '' && kod === tam) || (sku.endsWith(tam) && /^[0-9]+$/.test(tam)) || m.sku.toLocaleLowerCase('en-US').endsWith(tireli)
  })
  if (dogrudan !== undefined) return dogrudan
  // 2) üretici sayfa anahtarı: m<çap>_<SÖZCÜKLER>
  const m = /^m(\d+)_(.+)$/i.exec(ham) ?? /^m(\d+)$/i.exec(ham)
  if (m === null) return null
  const cap = m[1] as string
  const sozcukler = m[2] === undefined ? [] : normal(m[2])
  let en: KatalogKipiModeli | null = null
  let fark = Number.POSITIVE_INFINITY
  for (const model of modeller) {
    const parcalar = normal(model.ad)
    if (!parcalar.includes(cap) || !sozcukler.every((s) => parcalar.includes(s))) continue
    const f = parcalar.length - 1 - sozcukler.length
    if (f < fark) {
      fark = f
      en = model
    }
  }
  return en
}

/** Katmandaki anahtar ("kod1,kod2" listesi dahil) → ilk eşleşen model; yoksa `null`. */
export function katalogModeliBul(anahtar: string, modeller: readonly KatalogKipiModeli[]): KatalogKipiModeli | null {
  for (const parca of anahtar.split(',')) {
    const bulunan = katalogAnahtariniEsle(parca, modeller)
    if (bulunan !== null) return bulunan
  }
  return null
}

/** Anahtarsız katman yazısı (tabloda model kodu) → model anahtarı: yazı bir modelin kodu ya da adıyla (boşluk, işaret ve büyük/küçük harf yok sayılarak) birebir aynıysa onun sku'su. */
export function katalogYazisiniEsle(yazi: string, modeller: readonly KatalogKipiModeli[]): string | null {
  const n = dizgeNormal(yazi)
  if (n.length < 4) return null
  const m = modeller.find((x) => dizgeNormal(x.ad) === n || (x.kod !== undefined && dizgeNormal(x.kod) === n) || dizgeNormal(x.sku) === n)
  return m === undefined ? null : m.sku
}

/** Kart özeti: değeri olan "debi" ve "ses" sütunları, " · " ile; ikisi de yoksa `undefined`. */
export function katalogOzeti(sutunlar: readonly string[], degerler: ReadonlyArray<{ v: string | null; birim?: string }>): string | undefined {
  const parca = (kod: string): string[] => {
    const i = sutunlar.indexOf(kod)
    const d = i < 0 ? undefined : degerler[i]
    return d === undefined || d.v === null || d.v === '' ? [] : [`${d.v}${d.birim === undefined ? '' : ` ${d.birim.trim()}`}`.trim()]
  }
  const hepsi = [...parca('debi'), ...parca('ses')]
  return hepsi.length === 0 ? undefined : hepsi.join(' · ')
}

/** Sayfa modeli (seri listesi satırı) → görüntüleyicinin modeli. `sutunlar` listenin sütun kodlarıdır (`degerler` sırasıyla). */
export function katalogKipiModelleri(
  modeller: ReadonlyArray<{ sku: string; ad: string; kod?: string; adlar: KatalogKipiModeli['adlar']; adresler: KatalogKipiModeli['adresler']; gorseller: readonly string[]; degerler: ReadonlyArray<{ v: string | null; birim?: string }> }>,
  sutunlar: readonly string[],
): KatalogKipiModeli[] {
  return modeller.map((m) => {
    const ozet = katalogOzeti(sutunlar, m.degerler)
    const foto = m.gorseller[0]
    return {
      sku: m.sku,
      ad: m.ad,
      ...(m.kod === undefined ? {} : { kod: m.kod }),
      ...(ozet === undefined ? {} : { ozet }),
      adlar: m.adlar,
      adresler: m.adresler,
      ...(foto === undefined ? {} : { foto }),
    }
  })
}

const EGRI_BASLIGI = /PERFORMANS EĞRİ|EĞRİLER|PERFORMANCE CURVE|\bCURVE|q \[m³\/h\]/i

/**
 * Eşlemede eğri sayfası olmayan seride (`katalog.sayfa[seri] = [tablo]`) eğri sayfası: serinin bloğunda (tablo sayfasından bir sonraki serinin başına,
 * o da yoksa tablo + 6'ya kadar) katman yazısında eğri başlığı geçen ilk sayfa. Bulunamazsa `null`: Eğri çipi çizilmez, sayfa uydurulmaz
 * (prototip Aile.dc.html:128).
 */
export function katalogEgriSayfasi(sayfalar: ReadonlyArray<{ no: number; katman: ReadonlyArray<ReadonlyArray<unknown>> }>, tablo: number, sonraki: number | null): number | null {
  const bitis = sonraki ?? tablo + 6
  const p = sayfalar.find((s) => s.no >= tablo && s.no < bitis && s.katman.map((o) => String(o[3] ?? '')).join(' ').match(EGRI_BASLIGI) !== null)
  return p === undefined ? null : p.no
}

/**
 * Aile sayfasında seri dizinine göre katalog sayfaları (prototip Aile.dc.html:127-128): seçili serinin eşlemesi `KS[s]` = [tablo, eğri] ise görüntüleyici tablo
 * sayfasıyla açılır ve Tablo/Eğri şeridi çizilir; eşlemesi olmayan seri `null` (kataloğun ilk sayfası, şeritsiz). `sonraki`: tablo sayfasından sonra başlayan
 * en yakın seri sayfası (eğri sayfasını katman metninden ararken bloğun sınırı; seri sayfasındaki kuralla aynı).
 */
export function katalogSeriSayfalari(
  modu: { sayfa: Record<string, [number, number | null]> } | null | undefined,
  kodlar: ReadonlyArray<string | null | undefined>,
): Array<{ tablo: number; egri: number | null; sonraki: number | null } | null> {
  if (modu === null || modu === undefined) return kodlar.map(() => null)
  const tablolar = Object.values(modu.sayfa).map((a) => a[0])
  return kodlar.map((kod) => {
    const aralik = kod === null || kod === undefined ? undefined : modu.sayfa[kod]
    if (aralik === undefined) return null
    const sonraki = tablolar.filter((n) => n > aralik[0]).sort((a, b) => a - b)[0]
    return { tablo: aralik[0], egri: aralik[1], sonraki: sonraki ?? null }
  })
}
