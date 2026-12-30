import { dilMi, type Dil } from '@/lib/dil'
import { adresDoldur } from './kural'
import { ROTA_TABLOSU } from './tablo'
import type { Parametreler, RotaHedefi, RotaKaydi, RotaTuru } from './tipler'

/**
 * Adres -> kayıt ve kayıt -> adres (plan §2.8 madde 1 ve 3). Tablo verilmezse `ROTA_TABLOSU` kullanılır.
 *
 * Çözüm TAM eşleşmedir: dil öneki küçük harf, sondaki `/` yok, büyük/küçük harf duyarlı. Sondaki `/` ve büyük harfli
 * SKU gibi kanonik olmayan biçimlerin 308'i proxy ve sayfa katmanının işidir (adres-semasi-standard A2, A9); burada
 * bu yollar çözülmez (`null`). Sorgu ve `#` parçası yok sayılır.
 */
interface Dizin {
  tam: Map<string, RotaHedefi | null>
  sablonlar: Array<{ parcalar: string[]; hedef: RotaHedefi }>
  kayitlar: Map<string, RotaKaydi>
}

const dizinler = new WeakMap<readonly RotaKaydi[], Dizin>()

const YER_TUTUCU = /^\{([a-z]+)\}$/

function kayitAnahtari(tur: RotaTuru, kimlik: string): string {
  return `${tur}\u0000${kimlik}`
}

function dizinKur(tablo: readonly RotaKaydi[]): Dizin {
  const dizin: Dizin = { tam: new Map(), sablonlar: [], kayitlar: new Map() }
  for (const kayit of tablo) {
    dizin.kayitlar.set(kayitAnahtari(kayit.tur, kayit.kimlik), kayit)
    for (const [dil, adres] of Object.entries(kayit.adres)) {
      if (adres === '' || !dilMi(dil)) continue
      const hedef: RotaHedefi = { tur: kayit.tur, kimlik: kayit.kimlik, dil }
      const onceki = dizin.tam.get(adres)
      if (onceki === undefined) {
        dizin.tam.set(adres, hedef)
        if (adres.includes('{')) dizin.sablonlar.push({ parcalar: adres.split('/'), hedef })
      } else if (onceki === null || onceki.tur !== hedef.tur || onceki.kimlik !== hedef.kimlik) {
        // İki ayrı kayıt aynı adresi taşıyor: hangisinin olduğu belirsiz, çözüm yok (çakışma kapısı bunu yakalar).
        dizin.tam.set(adres, null)
      }
    }
  }
  return dizin
}

function dizinAl(tablo: readonly RotaKaydi[]): Dizin {
  let dizin = dizinler.get(tablo)
  if (dizin === undefined) {
    dizin = dizinKur(tablo)
    dizinler.set(tablo, dizin)
  }
  return dizin
}

function yolKismi(yol: string): string {
  const son = yol.search(/[?#]/)
  return son === -1 ? yol : yol.slice(0, son)
}

/**
 * Yolu (`/tr/urunler/banyo-fanlari`) kayda çözer; tabloda yoksa, kanonik değilse ya da iki kayıt aynı adresi
 * taşıyorsa (belirsiz) `null`. Şablon adres (`/tr/teklif/{no}`) dolu değerle çözülünce `parametreler` döner; şablonun
 * kendisi (`{no}` yazılı) parametresiz çözülür.
 */
export function adresCoz(yol: string, tablo: readonly RotaKaydi[] = ROTA_TABLOSU): RotaHedefi | null {
  const temiz = yolKismi(yol)
  if (!temiz.startsWith('/')) return null
  const dizin = dizinAl(tablo)
  const tam = dizin.tam.get(temiz)
  if (tam !== undefined) return tam === null ? null : { ...tam }
  const parcalar = temiz.split('/')
  for (const sablon of dizin.sablonlar) {
    if (sablon.parcalar.length !== parcalar.length) continue
    const parametreler: Record<string, string> = {}
    const uyar = sablon.parcalar.every((sablonParca, i) => {
      const parca = parcalar[i] ?? ''
      const yerTutucu = YER_TUTUCU.exec(sablonParca)
      if (yerTutucu?.[1] === undefined) return sablonParca === parca
      if (parca === '') return false
      parametreler[yerTutucu[1]] = parca
      return true
    })
    if (uyar) return { ...sablon.hedef, parametreler }
  }
  return null
}

/**
 * (tür, kimlik, dil) -> adres; bağlantı ve sayfa adresi üretiminin ana girişi. Kayıt yoksa ya da o dilde sayfa
 * çizilmiyorsa `null`. Şablon adreste (`{no}`) `parametreler` verilirse doldurulur.
 */
export function rotaAdresi(
  tur: RotaTuru,
  kimlik: string,
  dil: Dil,
  parametreler?: Parametreler,
  tablo: readonly RotaKaydi[] = ROTA_TABLOSU,
): string | null {
  const kayit = dizinAl(tablo).kayitlar.get(kayitAnahtari(tur, kimlik))
  return kayit === undefined ? null : kayitAdresi(kayit, dil, parametreler)
}

/**
 * Bir sayfanın öteki dildeki EŞLENİK adresi (dil düğmesi): yolu kayda çözer, aynı kaydın `hedefDil` adresini verir
 * (`/tr/hesapla` -> `/en/calculate`). Tabloda olmayan yol, belirsiz yol ve o dilde sayfası çizilmeyen kayıt için `null`:
 * çağıran o durumda dilin ana sayfasına gider (eski davranış). Yol zaten `hedefDil`deyse kendi temiz yolu döner.
 */
export function esDilAdresi(yol: string, hedefDil: Dil, tablo: readonly RotaKaydi[] = ROTA_TABLOSU): string | null {
  const hedef = adresCoz(yol, tablo)
  if (hedef === null) return null
  return rotaAdresi(hedef.tur, hedef.kimlik, hedefDil, hedef.parametreler, tablo)
}

/** Tablo kaydının o dildeki adresi; sayfası olmayan dilde `null` (kayıttaki boş dizge yerine). */
export function kayitAdresi(kayit: RotaKaydi, dil: Dil, parametreler?: Parametreler): string | null {
  const adres = kayit.adres[dil]
  return adres === '' ? null : adresDoldur(adres, parametreler)
}
