import type { Dil } from '../dil'
import { BOLUMLER, ROTA_TABLOSU, adresParcala, kayitAdresi, type RotaKaydi } from '../rota'

/**
 * Yazı rotasının önceden üretilen adresleri ve bölüm denetimi (URN-204; BM-204, OPS hükmü 1, 5).
 *
 * Yazı sayfası `[lang]/(vitrin)/[bolum]/[slug]` rotasında, `bilgi-merkezi` bölümünde yaşar. Bu rota `dynamicParams` dışa vermez (etkin değer AÇIKTIR, URN-248
 * gerekçesiyle `[lang]` düzeni ve sayfa dışa vermez): derlemede üretilmeyen YENİ yazı ilk istekte üretilir ve yayın beklemez; bilinmeyen slug sayfada
 * toplu yazı listesinden (tek önbellek girdisi) çözülemeyince 404 olur, yazı başına önbellek girdisi AÇMAZ. Yalnız TR: EN yazı rotası üretilmez.
 */

/** Adresin bölüm parçası bu dilde Bilgi Merkezi bölümü mü? Yazı yalnız TR'dir: EN bölüm adı (`knowledge-hub`) yazı bölümü SAYILMAZ. */
export function yaziBolumuMu(dil: Dil, bolum: string): boolean {
  return dil === 'tr' && BOLUMLER['bilgi-merkezi'].tr === bolum
}

export interface YaziParametresi {
  bolum: string
  slug: string
}

/**
 * Derlemede üretilecek yazı çiftleri: rota tablosundaki `rehber` kayıtlarının TR adresleri (veritabanı okunmaz). Liste kökü (`kok`) çıkmaz.
 * Fail-closed: kayıt adresi yazı bölümüne uymuyorsa fırlatır (eksik sayfa canlıda 404 olarak görünürdü).
 */
export function yaziStatikParametreleri(dil: Dil, tablo: readonly RotaKaydi[] = ROTA_TABLOSU): YaziParametresi[] {
  if (dil !== 'tr') return []
  const cikti: YaziParametresi[] = []
  for (const kayit of tablo) {
    if (kayit.tur !== 'rehber') continue
    const adres = kayitAdresi(kayit, dil)
    if (adres === null) continue
    const parca = adresParcala(adres)
    if (parca === null || parca.dil !== dil || !yaziBolumuMu(dil, parca.bolum)) {
      throw new Error(`yazı: ${kayit.kimlik} (${dil}) adresi bu rotaya uymuyor: ${adres}`)
    }
    cikti.push({ bolum: parca.bolum, slug: parca.ad })
  }
  return cikti
}
