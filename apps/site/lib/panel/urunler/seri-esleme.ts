import { ADRES_ONEKI } from '@/lib/panel/liste/adres'
import { type SunucuEsleme, sunucuSorgusu } from '@/lib/panel/liste/sunucu'
import type { ListeDurumu } from '@/lib/panel/liste/tipler'

import { URUN_BOYUT, URUN_FOTOSUZ, URUN_SIRA_AD, URUN_SUZGEC_DURUM, urunDurumuMu } from './esleme'
import type { UrunDurumu } from './tipler'

/**
 * Panel › Ürünler › Seri seviyesi (URN-380; şartname UR-4, UR-6, UR-10). Saf: adres dizgisi alır, adres dizgisi ya da sorgu parametresi verir.
 * Seviye `?seviye=seri` ile açılır (ayrı rota yok). Seri'de geçerli süzgeç YALNIZ `lk-s-durum` (taslak | yayinda | arsiv) ve sıralama yalnız Ad'dır
 * (`lk-o=ad:artan|azalan`); `fotosuz` ve `lk-s-seri` model süzgecidir, seride anlamsızdır ve adreste SESSİZCE kalmaz (`seriAdresiniTemizle`).
 */

export const SEVIYE_ANAHTARI = 'seviye'
export const GELIS_ANAHTARI = 'gelis'
/** Site kipi (URN-384): `?kip=site` Mağaza › Sitede ürünler görünümüdür; ayrı rota yok. Başka her `kip` değeri adresten düşer. */
export const KIP_ANAHTARI = 'kip'
export const KIP_SITE = 'site'
export type UrunSeviyesi = 'seri' | 'model'

const SAYFA_UST = 100000
const SUZGEC_ONEKI = 'lk-s-'
const SIRA_ANAHTARI = 'lk-o'
const SAYFA_ANAHTARI = 'lk-p'
const ARAMA_ANAHTARI = 'lk-q'
const SERI_SUZGEC_ANAHTARI = `${SUZGEC_ONEKI}${URUN_SUZGEC_DURUM}`
const SERI_SIRALARI: readonly string[] = [`${URUN_SIRA_AD}:artan`, `${URUN_SIRA_AD}:azalan`]

const kokten = (sorgu: string): string => (sorgu.startsWith('?') ? sorgu.slice(1) : sorgu)

/** Sayfanın `searchParams`'ından sorguyu üretir: `lk-` parametreleri + `seviye` (seri | model) + `gelis` (yalnız `seri`). Başka parametre geçmez. */
export function urunSorgusuUret(parametreler: Record<string, string | string[] | undefined> | undefined): string {
  const p = new URLSearchParams()
  for (const [anahtar, deger] of Object.entries(parametreler ?? {})) {
    const ilk = Array.isArray(deger) ? deger[0] : deger
    if (ilk === undefined) continue
    if (anahtar.startsWith(ADRES_ONEKI)) p.set(anahtar, ilk)
    else if (anahtar === SEVIYE_ANAHTARI && (ilk === 'seri' || ilk === 'model')) p.set(anahtar, ilk)
    else if (anahtar === GELIS_ANAHTARI && ilk === 'seri') p.set(anahtar, ilk)
    else if (anahtar === KIP_ANAHTARI && ilk === KIP_SITE) p.set(anahtar, ilk)
  }
  return p.toString()
}

/** Adres Site kipini mi istiyor (`kip=site`; başka her değer ya da yokluk = Katalog kipi). */
export function siteKipiMi(sorgu: string): boolean {
  return new URLSearchParams(kokten(sorgu)).get(KIP_ANAHTARI) === KIP_SITE
}

/** Adres Seri seviyesini mi istiyor (başka her değer Model). */
export function seviyeOku(sorgu: string): UrunSeviyesi {
  return new URLSearchParams(kokten(sorgu)).get(SEVIYE_ANAHTARI) === 'seri' ? 'seri' : 'model'
}

/**
 * Seri seviyesinde geçersiz adres parçalarını siler: `gelis`, `lk-s-seri` (ve `lk-s-durum` dışındaki her süzgeç), geçersiz `lk-s-durum`,
 * `ad:artan|azalan` dışı `lk-o`, `lk-g`, `lk-z*`, boş ya da geçersiz `lk-p`, boş değerler. Değişiklik varsa temiz sorgu, yoksa (ya da seviye
 * Seri değilse) `null`. Idempotent: temiz sorgu bir daha verilirse `null` döner (yönlendirme döngüsü olmaz).
 */
export function seriAdresiniTemizle(tamSorgu: string): string | null {
  const p = new URLSearchParams(kokten(tamSorgu))
  if (p.get(SEVIYE_ANAHTARI) !== 'seri') return null
  const once = p.toString()
  for (const anahtar of new Set(p.keys())) {
    const deger = p.get(anahtar) ?? ''
    if (anahtar === GELIS_ANAHTARI) p.delete(anahtar)
    else if (!anahtar.startsWith(ADRES_ONEKI)) continue
    else if (deger === '') p.delete(anahtar)
    else if (anahtar.startsWith(SUZGEC_ONEKI)) {
      if (anahtar !== SERI_SUZGEC_ANAHTARI || !urunDurumuMu(deger)) p.delete(anahtar)
    } else if (anahtar === SIRA_ANAHTARI) {
      if (!SERI_SIRALARI.includes(deger)) p.delete(anahtar)
    } else if (anahtar === SAYFA_ANAHTARI) {
      if (!/^[1-9]\d*$/.test(deger) || Number(deger) > SAYFA_UST) p.delete(anahtar)
    } else if (anahtar !== ARAMA_ANAHTARI) p.delete(anahtar)
  }
  const sonra = p.toString()
  return sonra === once ? null : sonra
}

/**
 * Seviye geçişi (UR-4): hedef seviyenin adresini verir. Yalnız arama (`lk-q`) ve hedefte geçerli Durum süzgeci taşınır; sıralama ve sayfa sıfırlanır,
 * `gelis` ve `lk-s-seri` düşer. Model hedefinde `seviye` yazılmaz (varsayılan). Sonuç `?` içermez, boş olabilir.
 */
export function seviyeGecisi(sorgu: string, hedef: UrunSeviyesi): string {
  const p = new URLSearchParams(kokten(sorgu))
  const yeni = new URLSearchParams()
  if (p.get(KIP_ANAHTARI) === KIP_SITE) yeni.set(KIP_ANAHTARI, KIP_SITE)
  if (hedef === 'seri') yeni.set(SEVIYE_ANAHTARI, 'seri')
  const ara = p.get(ARAMA_ANAHTARI)
  if (ara !== null && ara !== '') yeni.set(ARAMA_ANAHTARI, ara)
  const durum = p.get(SERI_SUZGEC_ANAHTARI)
  if (durum !== null && (urunDurumuMu(durum) || (hedef === 'model' && durum === URUN_FOTOSUZ))) yeni.set(SERI_SUZGEC_ANAHTARI, durum)
  return yeni.toString()
}

/** Seri satırından modellere iniş (UR-10): `seviye=model&lk-s-seri=<kimlik>&lk-o=ad:artan&gelis=seri`. Arama ve Durum süzgeci TAŞINMAZ (seri adıyla arama modelde 0 satır verebilir). */
export function seriModelleriSorgusu(seriKimligi: string, siteKipi = false): string {
  const p = new URLSearchParams()
  if (siteKipi) p.set(KIP_ANAHTARI, KIP_SITE)
  p.set(SEVIYE_ANAHTARI, 'model')
  p.set(`${SUZGEC_ONEKI}seri`, seriKimligi)
  p.set(SIRA_ANAHTARI, `${URUN_SIRA_AD}:artan`)
  p.set(GELIS_ANAHTARI, 'seri')
  return p.toString()
}

/** Seri okumasının parametreleri (adres durumundan beyaz listeyle üretilir; bozuk değer okumaya hiç gitmez). */
export interface SeriSorgusu {
  ara: string | null
  durum: UrunDurumu | null
  yon: 'asc' | 'desc'
  sayfa: number
  boyut: number
  dil: 'tr' | 'en'
}

const ESLEME: SunucuEsleme = {
  suzgec: { [URUN_SUZGEC_DURUM]: 'p_durum' },
  sira: { [URUN_SIRA_AD]: 'ad' },
  varsayilanSira: { id: URUN_SIRA_AD, yon: 'artan' },
  boyut: URUN_BOYUT,
}

export function seriSorgusu(durum: ListeDurumu, dil: 'tr' | 'en'): SeriSorgusu {
  const ham = Object.hasOwn(durum.suzgec, URUN_SUZGEC_DURUM) ? durum.suzgec[URUN_SUZGEC_DURUM] : undefined
  const s = sunucuSorgusu({ ...durum, suzgec: urunDurumuMu(ham) ? { [URUN_SUZGEC_DURUM]: ham } : {} }, ESLEME)
  return {
    ara: typeof s.p_ara === 'string' ? s.p_ara : null,
    durum: urunDurumuMu(s.p_durum) ? s.p_durum : null,
    yon: s.p_yon === 'desc' ? 'desc' : 'asc',
    sayfa: typeof s.p_sayfa === 'number' ? s.p_sayfa : 1,
    boyut: typeof s.p_boyut === 'number' ? s.p_boyut : URUN_BOYUT,
    dil,
  }
}

/** Süzgeç ya da arama var mı (boş seri kaydı ile süzgeçle boşalan liste ayrımı). */
export const seriSuzgecVar = (p: SeriSorgusu): boolean => p.ara !== null || p.durum !== null
