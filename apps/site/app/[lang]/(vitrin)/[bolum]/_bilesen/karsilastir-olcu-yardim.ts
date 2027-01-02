import type { KarsilastirOlcuBolumu, KarsilastirOlcuSatiri, KarsilastirOlculeri } from '@/lib/katalog/sayfa/karsilastir'
import { doldur, type KarsilastirTabloMetni } from './karsilastir-metin'

/** Karşılaştırmanın ölçü bölümü: saf yardımcılar (URN-447; şartname OPS-967/1017 örneği `ayir`, `bolumNotu`, sayaç). DOM yok. */

/** Bundan dar tekil çizimde harf yuvarlakları başta çizilmez; yalnız seçilen ya da üstüne gelinen harf görünür (piksel). */
export const DAR_CIZIM_ESIGI = 260
/** Harf yuvarlağının çizim kenarına en az uzaklığı: yarı boyu 11 + 1. Yuvarlak kutunun dışına taşıp kesilmez. */
const KENAR_Y = 12

export interface HarfYeri {
  x: number
  y: number
  /** Yuvarlağın genişliği (piksel). */
  w: number
}

const kelepce = (l: HarfYeri, en: number, boy: number): void => {
  l.x = Math.min(en - l.w / 2 - 1, Math.max(l.w / 2 + 1, l.x))
  l.y = Math.min(boy - KENAR_Y, Math.max(KENAR_Y, l.y))
}

/** Harf yuvarlaklarını çizimin içinde tutar ve `ayir` ise çakışanları birbirinden iter. Girdi değişmez; sonuç aynı sırada merkez noktalarıdır. */
export function harfleriYerlestir(girdi: readonly HarfYeri[], en: number, boy: number, ayir: boolean): HarfYeri[] {
  const liste = girdi.map((l) => ({ ...l }))
  for (const l of liste) kelepce(l, en, boy)
  if (!ayir) return liste
  for (let tur = 0; tur < 400; tur++) {
    let oynadi = false
    liste.forEach((a, i) => {
      for (const b of liste.slice(i + 1)) {
        const ox = (a.w + b.w) / 2 + 1 - Math.abs(a.x - b.x)
        const oy = 23 - Math.abs(a.y - b.y)
        if (ox <= 0.1 || oy <= 0.1) continue
        oynadi = true
        if (oy <= ox) {
          const s = ((a.y <= b.y ? 1 : -1) * oy) / 2
          a.y -= s
          b.y += s
        } else {
          const s = ((a.x <= b.x ? 1 : -1) * ox) / 2
          a.x -= s
          b.x += s
        }
        kelepce(a, en, boy)
        kelepce(b, en, boy)
      }
    })
    if (!oynadi) break
  }
  return liste
}

export const degerlerFarkli = (degerler: ReadonlyArray<string | null>): boolean => degerler.some((d) => d !== degerler[0])

/** Harfin çizimlerdeki toplam yer sayısı; 0 = çizimde gösterilmiyor. */
export const harfYerSayisi = (b: KarsilastirOlcuBolumu, harf: string): number =>
  b.cizimler.reduce((n, c) => n + (c.konum[harf] === undefined ? 0 : 1 + (c.ek[harf]?.length ?? 0)), 0)

/** "Yalnız farklar (n) / Tüm satırlar (n)" sayıları: tablo satırları + birden çok modelin ortak çizimindeki ölçüler (tek modelin ölçüsü kıyas satırı değildir). */
export function farkSayimi(satirlar: ReadonlyArray<{ degerler: ReadonlyArray<string | null> }>, olcu: KarsilastirOlculeri | undefined): { fark: number; toplam: number } {
  const ortak = (olcu?.bolumler ?? []).filter((b) => b.uye.length > 1).flatMap((b) => b.satirlar)
  const hepsi = [...satirlar, ...ortak]
  return { fark: hepsi.filter((s) => degerlerFarkli(s.degerler)).length, toplam: hepsi.length }
}

/** Bölümün görünen ölçü satırları: "yalnız farklar" görünümünde ortak çizimin aynı ölçüleri gizlenir. */
export const gorunenOlculer = (b: KarsilastirOlcuBolumu, yalnizFark: boolean): KarsilastirOlcuSatiri[] =>
  yalnizFark && b.uye.length > 1 ? b.satirlar.filter((s) => degerlerFarkli(s.degerler)) : b.satirlar

/** Bölümün altındaki notlar: çizimde yeri olmayan harfler, değeri kayıtlı olmayanlar, gizlenen aynı ölçüler, kaynak. `adlar`: bütün modellerin kısa adı. */
export function olcuNotlari(b: KarsilastirOlcuBolumu, adlar: readonly string[], gorunenSayisi: number, m: KarsilastirTabloMetni, listele: (liste: readonly string[]) => string): string[] {
  const notlar: string[] = []
  if (b.degerCizimde) notlar.push(m.degerCizimde)
  if (b.konumYok) notlar.push(m.konumYok)
  else {
    const yersiz = b.satirlar.filter((s) => harfYerSayisi(b, s.harf) === 0)
    if (yersiz.length > 0) notlar.push(doldur(m.notYer, { harfler: listele(yersiz.map((s) => s.harf)) }))
  }
  // Aynı modellerde eksik olan harfler tek cümlede toplanır (46 harfli seride harf başına cümle yazılmaz). Değeri çizimin üstünde yazılı seride eksik sayılmaz.
  const eksikler = new Map<string, { harfler: string[]; modeller: number[] }>()
  for (const s of b.degerCizimde ? [] : b.satirlar) {
    const modeller = b.uye.filter((_, k) => s.degerler[k] === null)
    if (modeller.length === 0) continue
    const anahtar = modeller.join()
    const kayit = eksikler.get(anahtar) ?? { harfler: [], modeller }
    kayit.harfler.push(s.harf)
    eksikler.set(anahtar, kayit)
  }
  for (const { harfler, modeller } of eksikler.values()) {
    if (modeller.length === b.uye.length) notlar.push(doldur(b.uye.length > 1 ? m.notDegerYokCok : m.notDegerYokTek, { harfler: listele(harfler) }))
    else notlar.push(doldur(m.notEksik, { harfler: listele(harfler), modeller: listele([...new Set(modeller.map((i) => adlar[i] ?? ''))]) }))
  }
  if (eksikler.size > 0) notlar.push(m.notCizgi)
  const gizli = b.satirlar.length - gorunenSayisi
  if (gizli > 0) notlar.push(doldur(m.notAyni, { n: String(gizli) }))
  if (b.kaynak !== undefined) notlar.push(b.kaynak.sayfa === '' ? doldur(m.kaynakSayfasiz, { belge: b.kaynak.belge }) : doldur(m.kaynak, { belge: b.kaynak.belge, sayfa: b.kaynak.sayfa }))
  return notlar
}

/** Bölüm başlığının özeti: "11 ölçü · 9 farklı". */
export function olcuOzeti(b: KarsilastirOlcuBolumu, m: KarsilastirTabloMetni): string {
  const sayi = doldur(m.olcuSayi, { n: String(b.satirlar.length) })
  if (b.uye.length < 2 || b.satirlar.length === 0) return sayi
  const fark = b.satirlar.filter((s) => degerlerFarkli(s.degerler)).length
  return `${sayi} · ${fark === 0 ? m.olcuAyni : doldur(m.olcuFarkli, { n: String(fark) })}`
}
