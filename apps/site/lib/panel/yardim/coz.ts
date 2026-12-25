import type { PanelMenuOge, PanelModulKaydi } from '@/components/kabuk/panel-modul'
import type { Dil } from '@/lib/dil'
import { yardimAnahtarlari } from './eslesme'
import type { YardimBolumu, YardimIcerigi, YardimKonusu, YardimSozlugu } from './tipler'

/** Yardım metnindeki arayüz adı yer tutucusu: `{pn.diger-islemler}` (prototip `doldur`, `katalog.js`). */
const YER_TUTUCU = /\{([a-z][\w-]*\.[\w.-]+)\}/g

type Sozluk = Readonly<Record<string, string>>

/** Dizgideki yer tutucuları sözlükten doldurur; çözülemeyen varsa `null` (ekranda ham `{anahtar}` asla görünmez). */
export function yerTutucuDoldur(metin: string, sozluk: Sozluk): string | null {
  let eksik = false
  const sonuc = metin.replace(YER_TUTUCU, (_, anahtar: string) => {
    const deger = Object.hasOwn(sozluk, anahtar) ? sozluk[anahtar] : undefined
    if (deger === undefined || deger === '') {
      eksik = true
      return ''
    }
    return deger
  })
  return eksik ? null : sonuc
}

/** Metindeki çözülemeyen yer tutucu anahtarları (kapı testi için). */
export function cozulemeyenYerTutucular(sozlugu: YardimSozlugu, sozluk: Sozluk): string[] {
  const eksik = new Set<string>()
  const bak = (metin: string) => {
    for (const [, anahtar] of metin.matchAll(YER_TUTUCU)) {
      if (anahtar !== undefined && (!Object.hasOwn(sozluk, anahtar) || sozluk[anahtar] === '')) eksik.add(anahtar)
    }
  }
  for (const bolumler of Object.values(sozlugu)) {
    for (const bolum of bolumler) {
      bak(bolum.baslik)
      bolum.adimlar.forEach(bak)
    }
  }
  return [...eksik].sort()
}

/**
 * Bölümleri ekrana hazırlar: yer tutucular sözlükten çözülür. Çözülemeyen yer tutucusu olan ADIM atlanır, başlığı çözülemeyen BÖLÜM atlanır
 * (yarım cümle ya da ham anahtar göstermektense eksik adım); bu durum kapı testinde kırmızıdır (`cozulemeyenYerTutucular`).
 */
export function bolumleriDoldur(bolumler: readonly YardimBolumu[], sozluk: Sozluk): YardimBolumu[] {
  const sonuc: YardimBolumu[] = []
  for (const bolum of bolumler) {
    const baslik = yerTutucuDoldur(bolum.baslik, sozluk)
    if (baslik === null) continue
    const adimlar = bolum.adimlar.flatMap((adim) => {
      const doldu = yerTutucuDoldur(adim, sozluk)
      return doldu === null ? [] : [doldu]
    })
    sonuc.push({ baslik, adimlar })
  }
  return sonuc
}

/**
 * Bir menü kimliğinin yardım sayfası: önce dilin kendi kaydı, EN'de yoksa TR kaydı (prototipin davranışı: `L0[...] || (D === 'EN' ? YD.tr[...] : null)`).
 * Eşleme ya da kayıt yoksa `null` (ekranda `yd.bos`). Dönen anahtar yardım sayfasının kimliğidir ("Bütün konular" tekilleştirmesi için).
 */
export function yardimSayfasi(kimlik: string, dil: Dil, tr: YardimSozlugu, en: YardimSozlugu): { anahtar: string; bolumler: readonly YardimBolumu[] } | null {
  const kaynaklar: readonly YardimSozlugu[] = dil === 'en' ? [en, tr] : [tr]
  for (const anahtar of yardimAnahtarlari(kimlik)) {
    for (const kaynak of kaynaklar) {
      const bolumler = Object.hasOwn(kaynak, anahtar) ? kaynak[anahtar] : undefined
      if (bolumler?.length) return { anahtar, bolumler }
    }
  }
  return null
}

function yaprakKimlikleri(ogeler: readonly PanelMenuOge[] | null | undefined, cikti: string[]): void {
  for (const oge of ogeler ?? []) {
    if (oge.alti?.length) yaprakKimlikleri(oge.alti, cikti)
    else if (oge.href && !oge.yakinda && !oge.plan) cikti.push(oge.id)
  }
}

/** Açık ekranların menü kimlikleri, menü sırasıyla: kurulu yapraklar ve Masa (plan ve yakında satırları yok). */
export function acikEkranKimlikleri(moduller: readonly PanelModulKaydi[]): string[] {
  const sonuc: string[] = []
  for (const modul of moduller) {
    if (modul.yakinda) continue
    if (modul.menu?.length) yaprakKimlikleri(modul.menu, sonuc)
    else if (modul.alti?.length) yaprakKimlikleri(modul.alti, sonuc)
    else if (modul.href) sonuc.push(modul.id)
  }
  return sonuc
}

/** Bulunulan sayfanın bölümleri ve "Bütün konular" (yalnız açık ekranların yardımı). Saf: sözlükler dışarıdan verilir. */
export function yardimIcerigi(args: {
  dil: Dil
  secili: string
  moduller: readonly PanelModulKaydi[]
  sozluk: Sozluk
  tr: YardimSozlugu
  en: YardimSozlugu
}): YardimIcerigi {
  const { dil, secili, moduller, sozluk, tr, en } = args
  const buSayfa = yardimSayfasi(secili, dil, tr, en)
  const tum: YardimKonusu[] = []
  const goruldu = new Set<string>()
  for (const kimlik of acikEkranKimlikleri(moduller)) {
    const sayfa = yardimSayfasi(kimlik, dil, tr, en)
    if (!sayfa || goruldu.has(sayfa.anahtar)) continue
    goruldu.add(sayfa.anahtar)
    const bolumler = bolumleriDoldur(sayfa.bolumler, sozluk)
    if (!bolumler.length) continue
    tum.push({ id: sayfa.anahtar, baslik: bolumler[0]?.baslik ?? sayfa.anahtar, bu: sayfa.anahtar === buSayfa?.anahtar, bolumler })
  }
  return { bolumler: buSayfa ? bolumleriDoldur(buSayfa.bolumler, sozluk) : [], tum }
}
