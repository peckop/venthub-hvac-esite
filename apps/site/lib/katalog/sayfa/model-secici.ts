import type { VariantPickerEksen } from '@/components/ds/product/VariantPicker'

/**
 * Model sayfasının çap + motor seçicisi (MD-16, MD-25; prototip `Urun.dc.html` "Çap · Motor"): seri modelleri çap × motor tipi (AC/EC) bileşimleridir.
 * Çap seçenekleri benzersiz çaplardır ("Ø100", 6 tane), motor ikinci eksendir (AC/EC); bileşimi olmayan seçenek pasiftir. Seçim, seçilen bileşimin
 * modelinin sayfasına gider. SAF: DS bileşeni ve kabuk içe alınmaz (yalnız tip). Tek motorlu seride de iki eksen çizilir (prototip `Urun.dc.html` eksenleri her zaman çap + motor;
 * motor tek seçenektir). Motor bilgisi hiç olmayan seride eski tek eksen kalır: seçenek başına bir model, aynı çapta iki model "Ø100 · KOD" ile ayrılır.
 */

export interface SeciciKomsu {
  sku: string
  cap?: number
  /** "AC" · "EC" (normalleştirilmiş); kayıtta yoksa yok. */
  motor?: string
  /** Seçeneğin yanında gösterilen debi ("260", birimsiz biçimlenmiş sayı). */
  debi?: string
}

export interface SeciciKurulumu {
  eksenler: VariantPickerEksen[]
  secim: Record<string, string>
  /** Telefon alt çubuğundaki çip özeti ("Ø100 · EC"). */
  etiket: string
  /** Masaüstü tek satırlı seçicinin sol etiketi ("Çap · Motor", prototip); yalnız iki eksenli kurulumda ve çağıran `capMotor` verdiyse dolar. */
  satirEtiketi?: string
  /** Seçim sonucu gidilecek modelin SKU'su; bileşim yoksa en yakın model, hiçbiri yoksa `undefined`. */
  hedef: (secim: Record<string, string>, degisenEksen: string) => string | undefined
}

const sayiSirasi = (a: number, b: number): number => a - b

export function seciciKur(komsular: readonly SeciciKomsu[], sku: string, etiket: { cap: string; motor: string; capMotor?: string }): SeciciKurulumu | null {
  const capli = komsular.filter((k) => k.cap !== undefined)
  if (capli.length < 2) return null
  const ben = capli.find((k) => k.sku === sku)
  const motorlar = [...new Set(capli.flatMap((k) => (k.motor === undefined ? [] : [k.motor])))].sort((a, b) => a.localeCompare(b, 'en-US'))
  if (ben === undefined || ben.cap === undefined || ben.motor === undefined || motorlar.length < 1) return tekEksen(capli, sku, etiket.cap)

  const caplar = [...new Set(capli.map((k) => k.cap ?? 0))].sort(sayiSirasi)
  const cap = ben.cap
  const motor = ben.motor
  const varMi = (c: number, m: string): boolean => capli.some((k) => k.cap === c && k.motor === m)
  const capEksen: VariantPickerEksen = {
    id: 'cap',
    ad: etiket.cap,
    secenekler: caplar.map((c) => {
      const temsil = capli.find((k) => k.cap === c && k.motor === motor) ?? capli.find((k) => k.cap === c)
      return { deger: String(c), ad: `\u00D8${c}`, liste: `\u00D8${c} mm`, ...(temsil?.debi === undefined ? {} : { ek: `${temsil.debi} m³/h` }), ...(varMi(c, motor) ? {} : { pasif: true }) }
    }),
  }
  const motorEksen: VariantPickerEksen = {
    id: 'motor',
    ad: etiket.motor,
    secenekler: motorlar.map((m) => ({ deger: m, ad: m, ...(varMi(cap, m) ? {} : { pasif: true }) })),
  }
  const hedef = (secim: Record<string, string>, degisen: string): string | undefined => {
    const c = Number(secim['cap'])
    const m = secim['motor']
    const tam = capli.find((k) => k.cap === c && k.motor === m)
    if (tam !== undefined) return tam.sku
    // Bileşim yok: değişen eksenin değerini koru, öteki eksende en yakını seç.
    const aday = capli.filter((k) => (degisen === 'cap' ? k.cap === c : k.motor === m))
    const uzaklik = (k: SeciciKomsu): number => Math.abs((k.cap ?? 0) - cap)
    return [...aday].sort((a, b) => (degisen === 'motor' ? uzaklik(a) - uzaklik(b) : Number(a.motor !== motor) - Number(b.motor !== motor)))[0]?.sku
  }
  return {
    eksenler: [capEksen, motorEksen],
    secim: { cap: String(cap), motor },
    etiket: `\u00D8${cap} \u00B7 ${motor}`,
    ...(etiket.capMotor === undefined || etiket.capMotor === '' ? {} : { satirEtiketi: etiket.capMotor }),
    hedef,
  }
}

/** Eski tek eksen: seçenek başına bir model; aynı çapta birden çok model "Ø100 · KOD" ile ayrışır. Birim çapın hemen arkasındadır ("Ø100 mm · KOD"). */
function tekEksen(capli: readonly SeciciKomsu[], sku: string, capEtiketi: string): SeciciKurulumu {
  const sayac = new Map<number, number>()
  for (const k of capli) sayac.set(k.cap ?? 0, (sayac.get(k.cap ?? 0) ?? 0) + 1)
  const secenekler = capli.map((k) => {
    const cap = k.cap ?? 0
    const ayni = (sayac.get(cap) ?? 0) > 1
    return {
      deger: k.sku,
      ad: ayni ? `\u00D8${cap} \u00B7 ${k.sku}` : `\u00D8${cap}`,
      liste: ayni ? `\u00D8${cap} mm \u00B7 ${k.sku}` : `\u00D8${cap} mm`,
      ...(k.debi === undefined ? {} : { ek: `${k.debi} m³/h` }),
    }
  })
  return {
    eksenler: [{ id: 'cap', ad: capEtiketi, secenekler }],
    secim: { cap: sku },
    etiket: secenekler.find((o) => o.deger === sku)?.ad ?? '',
    hedef: (secim) => secim['cap'],
  }
}
