import { BOS_DURUM, OLCU_KAYIT_SAYISI, type ListeDurumu, type OzetDurumu, type Sira } from './tipler'

/**
 * Liste durumunu adresle eşler (şartname LK-5, LM-7, LB-1). Saf: sorgu dizgisi alır, sorgu dizgisi verir.
 * Adres parametreleri `lk-` önekini taşır: `lk-s-<sütun>` süzgeç, `lk-g` gruplama, `lk-q` arama, `lk-o` sıralama
 * (`<sütun>:<artan|azalan>`), `lk-z=1` özet açık, `lk-zs` özet sütun sütunu, `lk-zo` özet ölçüsü.
 * `lk-p` (sayfa) şartnamede yoktur: sunucu kipinde sayfa adresten gelir, bu yüzden eklendi (PR notunda söylenir).
 * Özet açıkken satır sütunu `lk-g`'de durur (prototip: Grupla / Satırlar aynı blok).
 * Yazarken yalnız `lk-` parametrelerine dokunulur (başka parametre aynen kalır), boş değer yazılmaz, `__n` ölçüsü yazılmaz.
 */

export const ADRES_ONEKI = 'lk-'
const SUZGEC_ONEKI = 'lk-s-'
/** Adresten gelen metin sınırı: sunucu RPC'sinin arama sınırıyla aynı (100). */
export const ADRES_DEGER_SINIRI = 100
const SAYFA_UST = 100000

const kirp = (v: string): string => v.slice(0, ADRES_DEGER_SINIRI)

function siraCoz(ham: string | null): Sira | null {
  if (ham === null) return null
  const i = ham.lastIndexOf(':')
  if (i <= 0) return null
  const yon = ham.slice(i + 1)
  if (yon !== 'artan' && yon !== 'azalan') return null
  return { id: kirp(ham.slice(0, i)), yon }
}

export function adresiOku(sorgu: string): ListeDurumu {
  const p = new URLSearchParams(sorgu.startsWith('?') ? sorgu.slice(1) : sorgu)
  const suzgec: Array<[string, string]> = []
  for (const [anahtar, deger] of p) {
    if (!anahtar.startsWith(SUZGEC_ONEKI) || deger === '') continue
    const sutun = anahtar.slice(SUZGEC_ONEKI.length)
    if (sutun !== '' && !suzgec.some(([s]) => s === sutun)) suzgec.push([kirp(sutun), kirp(deger)])
  }
  const sayfa = Math.trunc(Number(p.get('lk-p')))
  const g = p.get('lk-g')
  const grup = g !== null && g !== '' ? kirp(g) : null
  const ozetAcik = p.get('lk-z') === '1'
  const zs = p.get('lk-zs')
  const zo = p.get('lk-zo')
  const ozet: OzetDurumu | null = ozetAcik
    ? { satir: grup, sutun: zs !== null && zs !== '' ? kirp(zs) : null, olcu: zo !== null && zo !== '' ? kirp(zo) : OLCU_KAYIT_SAYISI }
    : null
  return {
    arama: kirp(p.get('lk-q') ?? ''),
    suzgec: Object.fromEntries(suzgec),
    sira: siraCoz(p.get('lk-o')),
    sayfa: Number.isFinite(sayfa) && sayfa >= 1 ? Math.min(sayfa, SAYFA_UST) : 1,
    grup: ozetAcik ? null : grup,
    ozet,
  }
}

/** Mevcut sorgunun (başında `?` olmadan) `lk-` parametrelerini silip `durum`'u yeniden yazar; sonuç da `?` içermez. */
export function adresiYaz(mevcut: string, durum: ListeDurumu): string {
  const p = new URLSearchParams(mevcut.startsWith('?') ? mevcut.slice(1) : mevcut)
  for (const anahtar of [...p.keys()]) if (anahtar.startsWith(ADRES_ONEKI)) p.delete(anahtar)
  for (const [sutun, deger] of Object.entries(durum.suzgec)) if (sutun !== '' && deger !== '') p.set(SUZGEC_ONEKI + sutun, deger)
  const satir = durum.ozet === null ? durum.grup : durum.ozet.satir
  if (satir !== null && satir !== '') p.set('lk-g', satir)
  if (durum.arama !== '') p.set('lk-q', durum.arama)
  if (durum.sira !== null) p.set('lk-o', `${durum.sira.id}:${durum.sira.yon}`)
  if (durum.sayfa > 1) p.set('lk-p', String(durum.sayfa))
  if (durum.ozet !== null) {
    p.set('lk-z', '1')
    if (durum.ozet.sutun !== null && durum.ozet.sutun !== '') p.set('lk-zs', durum.ozet.sutun)
    if (durum.ozet.olcu !== '' && durum.ozet.olcu !== OLCU_KAYIT_SAYISI) p.set('lk-zo', durum.ozet.olcu)
  }
  return p.toString()
}

/** Durum boş mu (hiç süzgeç, arama, sıra, gruplama, özet yok; sayfa 1). */
export function durumBosMu(d: ListeDurumu): boolean {
  return d.arama === '' && Object.keys(d.suzgec).length === 0 && d.sira === null && d.sayfa === 1 && d.grup === null && d.ozet === null
}

export { BOS_DURUM }
