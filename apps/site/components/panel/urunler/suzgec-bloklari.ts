import type { FilterRailBlok, FilterRailOge } from '@/components/ds/listing/FilterRail'
import type { ListToolbarSuzgec } from '@/components/ds/listing/ListToolbar'
import { agacSecimiOku, daralt, type KategoriAgaci, type SuzgecAlani } from '@/lib/panel/urunler/agac'
import { URUN_SUZGEC_STOK, urunStokDegeriMi } from '@/lib/panel/urunler/esleme'

/**
 * Sol süzgeç sütununun Grup, Tür, Marka ve Stok blokları (UL-39, UL-41, UL-44; prototip `panelSuzgec` ve `fsSec`). Saf: sözlük ve yönlendirme dışarıdan gelir.
 * `agac === null` (ağaç henüz okunmuyor ya da okunamadı): bugünkü hâl, dört blok da başlık + devre dışı "Henüz açık değil" öğesidir.
 * Ağaç verilince: "Hepsi" + model sayılı seçenekler; Tür grubun, Marka grup ve türün daralmasıyla gelir (`daralt`); Stok Hepsi / Var / Yok.
 * Bu bileşen adresi KENDİSİ yazmaz: seçimi `onSec(alan, deger)` ile bildirir (`suzgecDegistir` bağlı sıfırlamayı yapar).
 */

export interface SuzgecBlokGirdisi {
  agac: KategoriAgaci | null
  /** Adresteki `lk-s-*` süzgeç haritası. */
  suzgec: Readonly<Record<string, string>>
  dil: 'tr' | 'en'
  M: (anahtar: string) => string
  onSec: (alan: SuzgecAlani, deger: string | null) => void
}

const yokBlok = (baslik: string, HAD: string): FilterRailBlok => ({ baslik, ogeler: [{ ad: HAD, disabled: true }] })

/** Sayı yalnız model sayısı bilinen süzgeçte (Grup, Tür, Marka) çizilir; Stok seçeneklerinde sayı yoktur. */
interface Secenek {
  deger: string
  ad: string
  n?: number
}

function secenekBlogu(
  id: string,
  baslik: string,
  hepsiAd: string,
  secenekler: readonly Secenek[],
  secili: string | null,
  sec: (deger: string | null) => void,
): FilterRailBlok {
  const ogeler: FilterRailOge[] = [
    { id: '', ad: hepsiAd, secili: secili === null, onClick: () => sec(null) },
    ...secenekler.map((o) => ({ id: o.deger, ad: o.ad, n: o.n, secili: secili === o.deger, onClick: () => sec(secili === o.deger ? null : o.deger) })),
  ]
  return { id, baslik, ogeler }
}

/** Seçilemeyen ("Henüz açık değil") araç çubuğu seçeneğinin değeri; seçilince hiçbir şey değişmez. */
export const SUZGEC_YOK_DEGERI = '__henuz-acik-degil'

/**
 * Sol blok → araç çubuğu süzgeç düğmesi (prototip: yedi süzgeç üst çubukta). Seçilebilir öğesi olmayan blok (ağaç yok, arka uç yok) tek satırlık
 * "Henüz açık değil" menüsüne döner: düğme prototipteki yerinde durur, seçim yapılamaz (`onSec` yok). Seçenekte `id` boşsa "Hepsi" sayılır.
 */
export function aracSuzgeciOlarak(blok: FilterRailBlok, yokAd: string): ListToolbarSuzgec {
  const ogeler = blok.ogeler ?? []
  if (!ogeler.some((o) => o.disabled !== true && o.onClick !== undefined)) {
    return { baslik: blok.baslik, secenekler: [{ deger: SUZGEC_YOK_DEGERI, ad: yokAd }], secili: '' }
  }
  return {
    baslik: blok.baslik,
    secenekler: ogeler.map((o) => ({ deger: o.id ?? '', ad: o.ad })),
    secili: ogeler.find((o) => o.secili === true && o.id !== undefined && o.id !== '')?.id ?? '',
    onSec: (v) => ogeler.find((o) => (o.id ?? '') === v)?.onClick?.(),
  }
}

export function suzgecBloklari(g: SuzgecBlokGirdisi): FilterRailBlok[] {
  const { agac, M } = g
  const HAD = M('pu.henuz-acik-degil')
  if (agac === null) return [yokBlok(M('pu.grup'), HAD), yokBlok(M('pu.tur'), HAD), yokBlok(M('pu.marka'), HAD), yokBlok(M('pu.f-stok'), HAD)]
  const d = daralt(agac, agacSecimiOku(g.suzgec), g.dil)
  const stokHam = Object.hasOwn(g.suzgec, URUN_SUZGEC_STOK) ? g.suzgec[URUN_SUZGEC_STOK] : undefined
  const stok = urunStokDegeriMi(stokHam) ? stokHam : null
  const stokSecenekleri: Secenek[] = [
    { deger: 'var', ad: M('pu.f-stok-var') },
    { deger: 'yok', ad: M('pu.f-stok-yok') },
  ]
  return [
    secenekBlogu('grup', M('pu.grup'), M('pu.tum-gruplar'), d.gruplar, d.secim.grup, (v) => g.onSec('grup', v)),
    secenekBlogu('tur', M('pu.tur'), M('pu.tum-turler'), d.turler, d.secim.tur, (v) => g.onSec('tur', v)),
    secenekBlogu('marka', M('pu.marka'), M('pu.tum-markalar'), d.markalar, d.secim.marka, (v) => g.onSec('marka', v)),
    secenekBlogu('stok', M('pu.f-stok'), M('pu.f-stok-hep'), stokSecenekleri, stok, (v) => g.onSec('stok', v)),
  ]
}
