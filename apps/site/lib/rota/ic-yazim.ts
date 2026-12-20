import type { Dil } from '@/lib/dil'
import { ROTA_TABLOSU } from './tablo'
import type { RotaKaydi } from './tipler'

/**
 * İç yeniden yazma (ALT-320, ALT-291). Sabit sayfaların klasörü tektir ve TR adıyla durur (`app/[lang]/(vitrin)/hesap`);
 * başka dilde adı farklı olan sayfa dışarıda kendi adresini korur (`/en/account`), proxy içeride klasöre yazar
 * (`/en/hesap`). İç yol dışarıdan istenirse kapalıdır: tek sayfanın tek adresi olur (adres şeması A9).
 * Eşlemenin tek kaynağı rota tablosunun `sabit` kayıtlarıdır; elle liste yok. Alt yollar da taşınır, en uzun eşleşme kazanır.
 */

export type IcYazimKarari =
  /** Kural dışı yol: olduğu gibi. */
  | { tur: 'gec' }
  /** Dış adres: içeride `yol` çizilir, tarayıcıdaki adres değişmez. */
  | { tur: 'ic'; yol: string }
  /** İç klasör yolu dışarıdan istendi: 404. */
  | { tur: 'kapali' }

interface Eslem {
  dis: readonly string[]
  ic: readonly string[]
}

/** `{no}` gibi yer tutucu parça: boş olmayan tek parçayla eşleşir. */
function yerTutucuMu(parca: string): boolean {
  return parca.startsWith('{') && parca.endsWith('}')
}

function parcala(yol: string): string[] {
  return yol.split('/').slice(1)
}

export function icEslemeleri(tablo: readonly RotaKaydi[]): Eslem[] {
  const cikti: Eslem[] = []
  for (const kayit of tablo) {
    if (kayit.tur !== 'sabit' || kayit.adres.tr === '') continue
    const tr = parcala(kayit.adres.tr).slice(1)
    for (const [dil, adres] of Object.entries(kayit.adres) as [Dil, string][]) {
      if (dil === 'tr' || adres === '') continue
      const dis = parcala(adres)
      const ic = [dil, ...tr]
      if (dis.join('/') !== ic.join('/')) cikti.push({ dis, ic })
    }
  }
  // Uzun eşleşme önce: `/en/checkout/result` kaydı `/en/checkout` kaydından önce denenir.
  return cikti.sort((a, b) => b.dis.length - a.dis.length)
}

const ESLEMELER = icEslemeleri(ROTA_TABLOSU)

function onEkMi(desen: readonly string[], parcalar: readonly string[]): boolean {
  return desen.length <= parcalar.length && desen.every((d, i) => (yerTutucuMu(d) ? parcalar[i] !== '' : d === parcalar[i]))
}

/** Normalleştirilmiş, dil önekli yol için karar (sorgu yok; sondaki `/` dil öneki kararında daha önce kırpılır). */
export function icYazimKarari(yol: string, eslemeler: readonly Eslem[] = ESLEMELER): IcYazimKarari {
  const parcalar = parcala(yol)
  const dis = eslemeler.find((e) => onEkMi(e.dis, parcalar))
  if (dis) {
    const degerler = dis.dis.flatMap((d, i) => (yerTutucuMu(d) ? [parcalar[i]] : []))
    let sira = 0
    const govde = dis.ic.map((p) => (yerTutucuMu(p) ? degerler[sira++] : p))
    return { tur: 'ic', yol: '/' + [...govde, ...parcalar.slice(dis.dis.length)].join('/') }
  }
  return eslemeler.some((e) => onEkMi(e.ic, parcalar)) ? { tur: 'kapali' } : { tur: 'gec' }
}
