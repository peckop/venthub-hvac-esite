import { anaKanal } from '@/lib/hesaplayici/hat-agaci'
import type { FanTipi } from '@/lib/hesaplayici/fan-tipler'
import { BAS, hatCoz, type Durum } from './hesapla-durum'
import { odaVerisi, type OdaVeri } from './hesapla-oda-veri'

/** Testlerin ortak girdisi: sayfa durumundan çizim verisi, gövdenin (`hesapla-govdesi.tsx`) kurduğu gibi. */
export const fmtSade = (x: number | null | undefined, k = 0): string => (x == null ? '–' : x.toFixed(k))
export function odaDurumu(o: Partial<Durum> = {}, fanTip: FanTipi | null = null): { veri: OdaVeri; cozum: ReturnType<typeof hatCoz> } {
  const s: Durum = { ...BAS, ...o }, cozum = hatCoz(s), kan = anaKanal(cozum.hat)
  return {
    cozum,
    veri: odaVerisi({
      I: cozum.I, agac: cozum.agac, hat: cozum.hat, cikis: s.cikis, olculu: s.yontem === 'degisim', esya: cozum.I.M.esya, kullanim: s.kullanim, fanTip,
      hiz: kan ? cozum.hs.satir[cozum.hat.indexOf(kan)]?.hiz ?? null : null,
    }),
  }
}
