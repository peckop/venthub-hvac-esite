/**
 * Ürün grubu sayfasının istemci ucuna giren saf kurallar (TSR-150 GR-47, GR-61). İSTEMCİ paketine girer: rota tablosu, sözlük ve servis
 * içe alınmaz (`tur-sayfasi-suz.ts` ile aynı kural). Süzgeç grup biçimi DS `FiltreGrubu` ile aynıdır.
 */

/** Süzgeç grup kimlikleri; modelin `suz` anahtarlarıyla aynıdır (DS `ModelList` `suz` sözleşmesi). */
export const GRUP_SUZGEC = { tur: 'tur', marka: 'marka', faz: 'faz', motor: 'motor', cap: 'cap', koruma: 'koruma' } as const

/** Değeri olmayan modelin süzgeç değeri (DS `suzD`: boş değer "—" seçeneğine düşer). */
const BELIRTILMEMIS = '\u2014'

/** Süzgeç değerlerini taşıyan model alanları (`GrupModeli` bunları kapsar). */
export interface SuzKaynagi {
  tur: string
  marka_suz: string
  motor?: string
  cap?: number
  koruma?: string
  /** Besleme fazı (`teknik.phase`): yalnız 1 ya da 3. */
  faz?: 1 | 3
}

export interface GrupSuzgecGrubu {
  id: string
  baslik: string
  secenekler: Array<{ deger: string | number; ad: string; n: number }>
}

export interface GrupSuzgecEtiketleri {
  faz: string
  tekFaz: string
  ucFaz: string
  motor: string
  cap: string
  koruma: string
  belirtilmedi: string
}

/** Büyük/küçük harf ve Türkçe İ farkını yok sayar; uzunluk korunur (önek kesmesi bu uzunlukla yapılır). */
const karsilastirma = (s: string): string => s.replace(/\u0130/g, 'i').toLocaleLowerCase('en-US')

/**
 * Seri kartı başlığı ("marka + kısa ad", DS `SeriesCard`) markayı kendisi başa koyar; seri adı da markayla başlıyorsa ("Vortice MPC-HP")
 * marka iki kez yazılırdı (GR-47). Ad markayla bir sözcük sınırında başlıyorsa önek atılır; markanın tümü olan ad, markasız ad boş
 * kalacağından aynen kalır.
 */
export function markasizAd(ad: string, marka: string | undefined): string {
  const m = marka?.trim() ?? ''
  if (m === '') return ad
  const bas = ad.trimStart()
  if (!karsilastirma(bas).startsWith(karsilastirma(m))) return ad
  const kalan = bas.slice(m.length)
  if (!/^\s/.test(kalan) || kalan.trim() === '') return ad
  return kalan.trim()
}

/**
 * Model SATIR adı (tür bloğu, tür ve grup listesi): prototip bu yüzeylerde kart-dili-modeller `r[0]` yazar, markasızdır (katalog.js:423 `modeller`, `ad: r[0]`;
 * Arama.dc.html:70). Veride EN adı marka ön ekli gelir ("Vortice CA 150 MD") ve bazı ailelerde marka iki kez yazılıdır ("Vortice VORTICE VARIO"): önek en çok iki kez atılır.
 * Ölçüm (25 Aralık, 1301 model): EN adı r[0] ile aynı 222 → 987 (TR 1243 aynı kalır). Arama isabet satırı, başlık, kart ve teklif listesi adı markalı kalır.
 */
export function modelSatirAdi(ad: string, marka: string | undefined): string {
  return markasizAd(markasizAd(ad, marka), marka)
}

/** Modelin DS `suz` kaydı: tür ve marka her zaman, motor, kanal çapı ve koruma yalnız değeri olan modelde. */
export function suzDegerleri(m: SuzKaynagi): Record<string, string | number> {
  const suz: Record<string, string | number> = { [GRUP_SUZGEC.tur]: m.tur, [GRUP_SUZGEC.marka]: m.marka_suz }
  if (m.faz !== undefined) suz[GRUP_SUZGEC.faz] = String(m.faz)
  if (m.motor !== undefined) suz[GRUP_SUZGEC.motor] = m.motor
  if (m.cap !== undefined) suz[GRUP_SUZGEC.cap] = m.cap
  if (m.koruma !== undefined) suz[GRUP_SUZGEC.koruma] = m.koruma
  return suz
}

/**
 * Koruma sınıfı açılırının seçenek sınırı (URN-391 G1, OPS kararı): prototip serbest metin alanlarında 8 (katalog.js:550); canlı ticari grupta 9 farklı IP değeri
 * (IPX5 dahil) olduğundan yalnız koruma sınıfı için 10. Motor ve öteki serbest metin alanları prototipin 8 sınırında kalır.
 */
const KORUMA_SECENEK_SINIRI = 10

/**
 * Teknik süzgeç grupları (prototip `turSuzgec`, GR-61), ürün türü ve marka grubundan sonra gelenler: faz, motor, kanal çapı, koruma sınıfı.
 * Seçeneği 2'den az olan grup çizilmez. Motor ve koruma serbest metindir: 8'den çok seçenekliyse grup yok, değeri olmayan modeller
 * "Belirtilmedi" seçeneğine düşer (yalnız en az iki gerçek seçenek varken; sayılar toplamda tutar). Kanal çapı sayıdır: en çok modeli
 * olan 10 değer, değere göre artan. Faz (`teknik.phase`, 1 | 3) motordan önce gelir (prototip sırası: tür, marka, faz, motor, çap, koruma).
 */
export function ekSuzgecGruplari(modeller: readonly SuzKaynagi[], etiket: GrupSuzgecEtiketleri): GrupSuzgecGrubu[] {
  const say = <T extends string | number>(deger: (m: SuzKaynagi) => T | undefined): Map<T, number> => {
    const harita = new Map<T, number>()
    for (const m of modeller) {
      const v = deger(m)
      if (v === undefined || v === '') continue
      harita.set(v, (harita.get(v) ?? 0) + 1)
    }
    return harita
  }
  const secenekler = <T extends string | number>(h: Map<T, number>, ad: (d: T) => string): GrupSuzgecGrubu['secenekler'] =>
    [...h].map(([deger, n]) => ({ deger, ad: ad(deger), n }))
  const metinGrubu = (id: string, baslik: string, deger: (m: SuzKaynagi) => string | undefined, sinir = 8): GrupSuzgecGrubu => {
    let liste = secenekler(say(deger), (d) => d).sort((a, b) => String(a.deger).localeCompare(String(b.deger), 'tr'))
    if (liste.length > sinir) liste = []
    const bos = modeller.length - liste.reduce((t, o) => t + o.n, 0)
    if (liste.length > 1 && bos > 0) liste.push({ deger: BELIRTILMEMIS, ad: etiket.belirtilmedi, n: bos })
    return { id, baslik, secenekler: liste }
  }
  const cap: GrupSuzgecGrubu = {
    id: GRUP_SUZGEC.cap,
    baslik: etiket.cap,
    secenekler: secenekler(say((m) => m.cap), (d) => String(d))
      .sort((a, b) => b.n - a.n || Number(a.deger) - Number(b.deger))
      .slice(0, 10)
      .sort((a, b) => Number(a.deger) - Number(b.deger)),
  }
  // Faz: 1 ve 3 sabit sırada; yalnız değeri olan modeller sayılır, tek seçenekli grup çizilmez (GR-61).
  const fazlar = say((m) => (m.faz === undefined ? undefined : String(m.faz)))
  const faz: GrupSuzgecGrubu = {
    id: GRUP_SUZGEC.faz,
    baslik: etiket.faz,
    secenekler: (['1', '3'] as const).flatMap((d) => ((fazlar.get(d) ?? 0) > 0 ? [{ deger: d, ad: d === '1' ? etiket.tekFaz : etiket.ucFaz, n: fazlar.get(d) ?? 0 }] : [])),
  }
  return [faz, metinGrubu(GRUP_SUZGEC.motor, etiket.motor, (m) => m.motor), cap, metinGrubu(GRUP_SUZGEC.koruma, etiket.koruma, (m) => m.koruma, KORUMA_SECENEK_SINIRI)].filter(
    (g) => g.secenekler.length > 1,
  )
}

/** Hesapla'nın `ihtD` (m³/h) üst sınırı: dışarıdan gelen sorgu makul bir değerle sınırlanır (DS ihtiyaç süzmesi sayı bekler). */
const IHTIYAC_DEBI_UST = 10_000_000
/** `ihtP` (Pa) üst sınırı. */
const IHTIYAC_BASINC_UST = 100_000

/** Sorgu değeri → pozitif sonlu sayı (virgül ondalık kabul); aksi halde `null`. `sifirOk`: 0 geçerli sayılır (basınç). */
function sorguSayisi(ham: string | null, ust: number, sifirOk: boolean): number | null {
  if (ham === null) return null
  const s = ham.trim().replace(',', '.')
  if (s === '' || !/^\d+(\.\d+)?$/.test(s)) return null
  const n = Number(s)
  if (!Number.isFinite(n) || n > ust) return null
  return n > 0 || (sifirOk && n === 0) ? n : null
}

/**
 * Hesapla düğmelerinin (`Bu debiyle ürün bul`, `Uygun fanları göster`) `?ihtD=<debi>&ihtP=<basınç>` sorgusu (HS-143). Debi geçerli değilse
 * `null` (süzme çalışmaz, liste olduğu gibi kalır); basınç geçersiz ya da yoksa yalnız debi taşınır (DS süzmeyi ikisi birden doluyken çalıştırır).
 * Saf kural: istemci ucu yalnız bunu çağırır; sorgu dışarıdan gelir, bu yüzden sayı biçimi ve üst sınır burada denetlenir.
 */
export function ihtiyacOku(ihtD: string | null, ihtP: string | null): { debi: number; basinc: number | null } | null {
  const debi = sorguSayisi(ihtD, IHTIYAC_DEBI_UST, false)
  if (debi === null) return null
  return { debi, basinc: sorguSayisi(ihtP, IHTIYAC_BASINC_UST, true) }
}
