import type { ListeDili } from '@/lib/panel/liste/sayi'

import { URUN_SUZGEC_GRUP, URUN_SUZGEC_MARKA, URUN_SUZGEC_SERI, URUN_SUZGEC_STOK, URUN_SUZGEC_TUR, urunStokDegeriMi } from './esleme'

/**
 * Panel › Ürünler süzgeç ağacı (ALT-442 A3, şartname UL-39, UR-5 "Grup, Tür, Marka" bağlı daralma). Saf: DOM, React, ağ yok.
 * `katalog_panel_kategori_agaci(p_tenant)` jsonb döner (#3807 sonrası): `{ gruplar: [{ id, kod, ad_tr, ad_en, sira, model_sayisi, markalar, turler }] }`;
 * her tür aynı biçimde (`turler` içermez). `markalar` öğesi `{ id, ad, model_sayisi }` varsayılır (ALTYAPI tasarım notunda kesin biçim yazılı değil: `ad_tr` da kabul edilir).
 * Bu dosya RPC ÇAĞIRMAZ; ağaç henüz hiçbir yerden okunmaz (sayfa bağlantısı #3807 sonrası, `SUZGEC_RPC_HAZIR`).
 */

export interface AgacMarka {
  id: string
  ad: string
  modelSayisi: number
}

export interface AgacTur {
  id: string
  kod: string | null
  adTr: string
  adEn: string | null
  sira: number
  modelSayisi: number
  markalar: readonly AgacMarka[]
}

export interface AgacGrup extends AgacTur {
  turler: readonly AgacTur[]
}

export interface KategoriAgaci {
  gruplar: readonly AgacGrup[]
}

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const sayiMi = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const metinVeyaNull = (x: unknown): string | null => (metinMi(x) && x !== '' ? x : null)

function markaCoz(ham: unknown): AgacMarka | null {
  if (!nesneMi(ham)) return null
  const ad = metinVeyaNull(ham.ad) ?? metinVeyaNull(ham.ad_tr)
  if (!metinMi(ham.id) || ham.id === '' || ad === null || !sayiMi(ham.model_sayisi)) return null
  return { id: ham.id, ad, modelSayisi: ham.model_sayisi }
}

function markalarCoz(ham: unknown): AgacMarka[] | null {
  if (ham === undefined || ham === null) return []
  if (!Array.isArray(ham)) return null
  const sonuc: AgacMarka[] = []
  for (const m of ham as unknown[]) {
    const marka = markaCoz(m)
    if (marka === null) return null
    sonuc.push(marka)
  }
  return sonuc
}

function turCoz(ham: unknown): AgacTur | null {
  if (!nesneMi(ham)) return null
  const markalar = markalarCoz(ham.markalar)
  if (!metinMi(ham.id) || ham.id === '' || !metinMi(ham.ad_tr) || ham.ad_tr === '' || !sayiMi(ham.model_sayisi) || markalar === null) return null
  return {
    id: ham.id,
    kod: metinVeyaNull(ham.kod),
    adTr: ham.ad_tr,
    adEn: metinVeyaNull(ham.ad_en),
    sira: sayiMi(ham.sira) ? ham.sira : 0,
    modelSayisi: ham.model_sayisi,
    markalar,
  }
}

/** Adı boş düğüm (ALT-442 A3: `ad_tr` null gelebilir): kimliği geçerli ama gösterilecek adı yok; bütün ağacı düşürmez, yalnız o düğüm atlanır. */
function adsizDugum(ham: unknown): boolean {
  return nesneMi(ham) && metinMi(ham.id) && ham.id !== '' && (ham.ad_tr === null || ham.ad_tr === '')
}

/** Ham jsonb → ağaç. Şekli bozuk herhangi bir düğüm bütün ağacı `null` yapar (yarım ağaç yanlış daralma gösterirdi); adı boş düğüm yalnız atlanır. */
export function agacCoz(ham: unknown): KategoriAgaci | null {
  if (!nesneMi(ham) || !Array.isArray(ham.gruplar)) return null
  const gruplar: AgacGrup[] = []
  for (const g of ham.gruplar as unknown[]) {
    if (adsizDugum(g)) continue
    const grup = turCoz(g)
    if (grup === null || !nesneMi(g)) return null
    const turHam = g.turler
    if (turHam !== undefined && turHam !== null && !Array.isArray(turHam)) return null
    const turler: AgacTur[] = []
    for (const t of (turHam ?? []) as unknown[]) {
      if (adsizDugum(t)) continue
      const tur = turCoz(t)
      if (tur === null) return null
      turler.push(tur)
    }
    gruplar.push({ ...grup, turler })
  }
  return { gruplar }
}

/** Seçili üç süzgeç (UUID ya da `null`). */
export interface AgacSecimi {
  grup: string | null
  tur: string | null
  marka: string | null
}

export interface SecenekSatiri {
  deger: string
  ad: string
  /** Model sayısı. */
  n: number
}

export interface DaralmisSecenekler {
  gruplar: readonly SecenekSatiri[]
  turler: readonly SecenekSatiri[]
  markalar: readonly SecenekSatiri[]
  /** Ağaçta olmayan ya da daralmayla uyuşmayan seçimler temizlenmiş hâl. */
  secim: AgacSecimi
}

const turAdi = (t: AgacTur, dil: ListeDili): string => (dil === 'en' ? (t.adEn ?? t.adTr) : t.adTr)
const yerel = (dil: ListeDili): string => (dil === 'en' ? 'en-GB' : 'tr-TR')

/** Aynı markayı birden çok düğümde toplar (model sayıları toplanır); ada göre sıralar. */
function markalariBirlestir(kaynaklar: ReadonlyArray<readonly AgacMarka[]>, dil: ListeDili): SecenekSatiri[] {
  const harita = new Map<string, SecenekSatiri>()
  for (const liste of kaynaklar) {
    for (const m of liste) {
      const onceki = harita.get(m.id)
      harita.set(m.id, { deger: m.id, ad: m.ad, n: (onceki?.n ?? 0) + m.modelSayisi })
    }
  }
  return [...harita.values()].sort((a, b) => a.ad.localeCompare(b.ad, yerel(dil)))
}

/**
 * Bağlı daralma (UR-5): seçili grup → tür seçenekleri o grubun türleridir (grup yoksa hepsi); seçili tür → marka seçenekleri o türün markaları,
 * tür yoksa seçili grubun, o da yoksa bütün ağacın markalarıdır. Her satırda model sayısı vardır. Tür başka gruba aitse, marka daralmış
 * listede yoksa ya da değer ağaçta bulunmuyorsa o seçim temizlenir (`secim`).
 */
export function daralt(agac: KategoriAgaci, secim: AgacSecimi, dil: ListeDili): DaralmisSecenekler {
  const grup = secim.grup === null ? null : (agac.gruplar.find((g) => g.id === secim.grup) ?? null)
  const turHavuzu: readonly AgacTur[] = grup === null ? agac.gruplar.flatMap((g) => g.turler) : grup.turler
  const tur = secim.tur === null ? null : (turHavuzu.find((t) => t.id === secim.tur) ?? null)
  const markaKaynaklari: ReadonlyArray<readonly AgacMarka[]> = tur !== null ? [tur.markalar] : grup !== null ? [grup.markalar] : agac.gruplar.map((g) => g.markalar)
  const markalar = markalariBirlestir(markaKaynaklari, dil)
  const marka = secim.marka === null ? null : (markalar.find((m) => m.deger === secim.marka) ?? null)
  return {
    gruplar: agac.gruplar.map((g) => ({ deger: g.id, ad: turAdi(g, dil), n: g.modelSayisi })),
    turler: turHavuzu.map((t) => ({ deger: t.id, ad: turAdi(t, dil), n: t.modelSayisi })),
    markalar,
    secim: { grup: grup === null ? null : grup.id, tur: tur === null ? null : tur.id, marka: marka === null ? null : marka.deger },
  }
}

export type SuzgecAlani = 'grup' | 'tur' | 'marka' | 'stok'

const ALAN_ANAHTARI: Readonly<Record<SuzgecAlani, string>> = {
  grup: URUN_SUZGEC_GRUP,
  tur: URUN_SUZGEC_TUR,
  marka: URUN_SUZGEC_MARKA,
  stok: URUN_SUZGEC_STOK,
}

/** `lk-s-*` süzgeç haritasından seçili grup, tür ve marka (bozuk değerler ağaç denetiminde elenir). */
export function agacSecimiOku(suzgec: Readonly<Record<string, string>>): AgacSecimi {
  const al = (anahtar: string): string | null => (Object.hasOwn(suzgec, anahtar) && suzgec[anahtar] !== '' ? (suzgec[anahtar] ?? null) : null)
  return { grup: al(URUN_SUZGEC_GRUP), tur: al(URUN_SUZGEC_TUR), marka: al(URUN_SUZGEC_MARKA) }
}

/**
 * Bir süzgeç değişince yeni `lk-s-*` haritası. Grup, tür ya da marka değişince seri seçimi düşer (prototip: seri listesi daralır);
 * sonra bağlı seçimler temizlenir: grup değişince başka gruba ait tür gider (ağaç yoksa doğrulanamayacağı için tür gider),
 * daralmış markalarda olmayan marka gider. Stok bağımsızdır. `deger = null`: o süzgeç temizlenir ("Hepsi").
 */
export function suzgecDegistir(mevcut: Readonly<Record<string, string>>, alan: SuzgecAlani, deger: string | null, agac: KategoriAgaci | null, dil: ListeDili): Record<string, string> {
  const yeni: Record<string, string> = { ...mevcut }
  if (alan === 'stok') {
    if (deger !== null && urunStokDegeriMi(deger)) yeni[URUN_SUZGEC_STOK] = deger
    else delete yeni[URUN_SUZGEC_STOK]
    return yeni
  }
  const anahtar = ALAN_ANAHTARI[alan]
  if (deger === null || deger === '') delete yeni[anahtar]
  else yeni[anahtar] = deger
  delete yeni[URUN_SUZGEC_SERI]
  if (agac === null) {
    if (alan === 'grup') delete yeni[URUN_SUZGEC_TUR]
    if (alan === 'grup' || alan === 'tur') delete yeni[URUN_SUZGEC_MARKA]
    return yeni
  }
  const duzgun = daralt(agac, agacSecimiOku(yeni), dil).secim
  for (const a of ['grup', 'tur', 'marka'] as const) {
    if (duzgun[a] === null) delete yeni[ALAN_ANAHTARI[a]]
  }
  return yeni
}
