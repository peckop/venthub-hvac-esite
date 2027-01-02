/// <reference types="next/image-types/global" />
import type { MegaMenuGrup } from '../ds/shell/MegaMenu'
import fan from './varlik/venthub-kat-fan-24-lacivert.svg'
import havaPerdesi from './varlik/venthub-kat-hava-perdesi-24-lacivert.svg'
import havaSartlandirma from './varlik/venthub-kat-hava-sartlandirma-24-lacivert.svg'
import isiGeriKazanim from './varlik/venthub-kat-isi-geri-kazanim-24-lacivert.svg'
import kontrolSuruculer from './varlik/venthub-kat-kontrol-suruculer-24-lacivert.svg'
import siginakHavalandirma from './varlik/venthub-kat-siginak-havalandirma-24-lacivert.svg'

/* Simge dosyaları prototipten değiştirilmeden alındı (Design K23: elle çizilmez). Next içe aktarımı {src}, vitest düz adres verir. */
const adres = (dosya: unknown): string => (typeof dosya === 'string' ? dosya : (dosya as { src: string }).src)

/**
 * Grup kimliği (kök kategori `kod`u) → marka simgesi. Veride `ikon` boştur; eşleme prototipin `GRUP_IKON` tablosudur
 * (katalog.js "grup simgesi tek kaynak" ve katalog verisindeki `ikon`: ısıtıcı ve nem alma `hava-sartlandirma`),
 * eşlenmeyen kimlik orada da 'fan'dır.
 */
const GRUP_SIMGESI: Readonly<Record<string, string>> = {
  konut: adres(fan),
  'ticari-fan': adres(fan),
  'acid-resistant-fans': adres(fan),
  'smoke-exhaust-fans': adres(fan),
  'jet-fans': adres(fan),
  'atex-fans': adres(fan),
  igk: adres(isiGeriKazanim),
  isitici: adres(havaSartlandirma),
  dehumidifiers: adres(havaSartlandirma),
  perde: adres(havaPerdesi),
  siginak: adres(siginakHavalandirma),
  kontrol: adres(kontrolSuruculer),
}

/** Tek grup kimliğinin (kök kategori `kod`u) simge adresi; eşlenmeyen ya da boş kimlik prototip gibi fan simgesidir. */
export function grupSimgesi(kod: string | undefined): string {
  return (kod === undefined ? undefined : GRUP_SIMGESI[kod]) ?? adres(fan)
}

/** Gruplara hazır simge adresini yazar; `MegaMenu` adresi olduğu gibi çizer (`ikonKok` gerekmez). */
export function grupSimgeleriEkle(gruplar: MegaMenuGrup[]): MegaMenuGrup[] {
  return gruplar.map((g) => ({ ...g, ikon: grupSimgesi(g.id) }))
}
