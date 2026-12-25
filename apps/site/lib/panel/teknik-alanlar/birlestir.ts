import type { Dil } from '@/lib/dil'
import turAnahtarlariAnlik from '@/lib/katalog/sayfa/teknik-anahtar-turleri.json'

import type { AlanGorunumu, GrupGorunumu, OzellikSatiri, TeknikVeri, TurGorunumu } from './tipler'

/**
 * Tür → alan eşlemesi (saf). Canlıda tür → alan bağı tablosu YOKTUR (şartname E-2); eşleme depodaki
 * `lib/katalog/sayfa/teknik-anahtar-turleri.json` dosyasından gelir: 23 Aralık 2026 ANLIK GÖRÜNTÜSÜ (tür kodu → o türdeki YAYINLI modellerin
 * `teknik` anahtarları; üretim SQL'i dosyanın `_uretim` alanında). Yenileme komutu o alandaki SELECT'tir ve müdürdedir.
 * Bu yüzden: (1) anlık görüntüden sonra eklenen model/alan ekranda yoktur; (2) ekran SAYI ya da "tam liste" iddiası yazmaz.
 * Bir anahtar `katalog_ozellik`'te yayinda değilse (sözlükte karşılığı yok ya da pasif) türden düşer (TM-1); grubu yayinda olmayan alan da düşer.
 */
export type TurAnahtarlari = Readonly<Record<string, readonly string[]>>

export const ANLIK_TUR_ANAHTARLARI: TurAnahtarlari = turAnahtarlariAnlik.turler

const ad = (tr: string, en: string | null, dil: Dil): string => (dil === 'en' && en !== null && en !== '' ? en : tr)

export function teknikAlanlariBirlestir(veri: TeknikVeri, dil: Dil, turAnahtarlari: TurAnahtarlari = ANLIK_TUR_ANAHTARLARI): readonly TurGorunumu[] {
  const ozellikler = new Map(veri.ozellikler.filter((o) => o.yayinda).map((o) => [o.anahtar, o]))
  const gruplar = new Map(veri.gruplar.filter((g) => g.yayinda).map((g) => [g.kod, g]))
  const sonuc: TurGorunumu[] = []
  for (const tur of veri.turler) {
    const anahtarlar = turAnahtarlari[tur.kod]
    if (anahtarlar === undefined) continue
    const liste = new Set(tur.kartKolonlari)
    const grupAlanlari = new Map<string, AlanGorunumu[]>()
    const sirali: Array<{ o: OzellikSatiri; listede: boolean }> = []
    for (const anahtar of new Set(anahtarlar)) {
      const o = ozellikler.get(anahtar)
      if (o === undefined || !gruplar.has(o.grup)) continue
      sirali.push({ o, listede: liste.has(anahtar) })
    }
    sirali.sort((a, b) => a.o.sira - b.o.sira || ad(a.o.etiketTr, a.o.etiketEn, dil).localeCompare(ad(b.o.etiketTr, b.o.etiketEn, dil), dil) || a.o.anahtar.localeCompare(b.o.anahtar, 'en'))
    for (const { o, listede } of sirali) {
      const alan: AlanGorunumu = { anahtar: o.anahtar, etiketTr: o.etiketTr, etiketEn: o.etiketEn, birim: o.birim, listede }
      const mevcut = grupAlanlari.get(o.grup)
      if (mevcut === undefined) grupAlanlari.set(o.grup, [alan])
      else mevcut.push(alan)
    }
    const turGruplari: GrupGorunumu[] = []
    for (const g of [...gruplar.values()].sort((a, b) => a.sira - b.sira || a.kod.localeCompare(b.kod, 'en'))) {
      const alanlar = grupAlanlari.get(g.kod)
      if (alanlar !== undefined) turGruplari.push({ kod: g.kod, etiketTr: g.etiketTr, etiketEn: g.etiketEn, alanlar })
    }
    if (turGruplari.length > 0) sonuc.push({ kod: tur.kod, adTr: tur.adTr, adEn: tur.adEn, gruplar: turGruplari })
  }
  return sonuc.sort((a, b) => ad(a.adTr, a.adEn, dil).localeCompare(ad(b.adTr, b.adEn, dil), dil) || a.kod.localeCompare(b.kod, 'en'))
}
