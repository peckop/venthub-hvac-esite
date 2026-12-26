import type { Dil } from '@/lib/dil'
import { ADRES_ONEKI, ADRES_DEGER_SINIRI } from '@/lib/panel/liste/adres'
import { KURULU_SAYFALAR, panelAdresi } from '@/lib/panel/adres'

import type { KartSekmesi, UrunKarti } from './kart-tipleri'
import { SEVIYE_ANAHTARI } from './seri-esleme'
import type { UrunFiyati } from './tipler'

/**
 * Ürün kartı saf yardımcıları (URN-404; UK-1, UK-3, UK-22). Ağ ve DOM yok.
 */

/**
 * UK-1: kırıntıdaki seri adının adresi = seri listesi, seri adıyla süzgeçli (`?seviye=seri&lk-q=<ad>`). Anahtarlar `seri-esleme.ts` ve
 * `liste/adres.ts`'ten gelir (adres parçası elle yazılmaz); ad adres sınırında (100) kırpılır, boş ad listenin kendisine gider.
 */
export function seriListesiAdresi(dil: Dil, seriAd: string): string {
  const p = new URLSearchParams()
  p.set(SEVIYE_ANAHTARI, 'seri')
  const ara = seriAd.trim().slice(0, ADRES_DEGER_SINIRI)
  if (ara !== '') p.set(`${ADRES_ONEKI}q`, ara)
  return `${panelAdresi(dil, KURULU_SAYFALAR.urunler ?? 'urunler')}?${p.toString()}`
}

/** Eksik bilgiler satırı (UK-22): hangi bilgi eksik ve "Düzelt" hangi sekmeye götürür. */
export interface EksikSatiri {
  /** Sözlük anahtarı sonekidir (`pk.e-<id>`). */
  id: 'gorsel' | 'teknik' | 'fiyat'
  sekme: KartSekmesi
}

/**
 * UK-22 eksik bilgiler, OKUNABİLEN üç ölçüt: görsel yok (modelin kendi görseli, D-12 d), teknik değer yok, satış fiyatı yok. Tedarik ve GTİP ölçütleri
 * için kaynak yoktur (tablo/kolon yok, EV-7, EV-8): bu ikisi burada hesaplanmaz, kutuda "Henüz açık değil" satırı olarak çizilir ve "n eksik" sayısına girmez.
 * Teknik ölçütü prototipteki gibidir (UK-22 ek): türün liste sütunlarındaki (`kart_kolonlari`) İLK ÜÇ alanın hiçbiri dolu değilse eksiktir (dördüncü alanı dolu
 * ama ilk üçü boş ürün de eksik sayılır). `ilkUc` türün ilk üç alan anahtarıdır (`turIlkUcAlan`); tür çözülemediyse (`null` ya da boş liste) ölçüt
 * "hiç teknik değer yok"a düşer: bu ölçüt ilkinin ALT KÜMESİDİR (değer yoksa ilk üçü de boştur), yani yanlış "eksik" üretmez, yalnız bazı eksikleri kaçırır.
 */
export function eksikBilgiler(kart: Pick<UrunKarti, 'gorselSayisi' | 'teknik' | 'fiyat'>, ilkUc: readonly string[] | null = null): readonly EksikSatiri[] {
  const liste: EksikSatiri[] = []
  if (kart.gorselSayisi <= 0) liste.push({ id: 'gorsel', sekme: 'gorsel' })
  const dolu = new Set(kart.teknik.map((t) => t.anahtar))
  const teknikEksik = ilkUc === null || ilkUc.length === 0 ? kart.teknik.length === 0 : !ilkUc.some((a) => dolu.has(a))
  if (teknikEksik) liste.push({ id: 'teknik', sekme: 'teknik' })
  if (kart.fiyat === null || kart.fiyat.min === null) liste.push({ id: 'fiyat', sekme: 'satis' })
  return liste
}

/**
 * UK-3: "KDV hariç · KDV dahil <tutar>". Liste fiyatı KDV HARİÇtir (D-12 c); dahil tutar ürünün kendi KDV oranından türetilir. Yalnız tek tutarda ve
 * para birimi belliyken (aralık ya da karışık birimde tek "dahil" tutar yoktur) üretilir; aksi hâlde `null`.
 */
export function kdvDahilFiyat(fiyat: UrunFiyati | null, kdvOrani: number | null): UrunFiyati | null {
  if (fiyat === null || fiyat.min === null || fiyat.max === null || fiyat.min !== fiyat.max || fiyat.paraBirimi === null || kdvOrani === null) return null
  const dahil = Math.round(fiyat.min * (1 + kdvOrani / 100) * 100) / 100
  return { min: dahil, max: dahil, paraBirimi: fiyat.paraBirimi }
}
