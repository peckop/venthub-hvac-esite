/**
 * Gönderdiğim talepler için saf yardımcılar (ALT-392, HT-11): tür ve durum etiketi, talep numarası, özet satırı. Bileşen ve testler aynı kaynağı kullanır;
 * metin burada yazılmaz (sözlük anahtarı döner, özet için `m` verilir).
 */
import type { HesapTalebi } from '@/lib/hesap/talepler'

import type { HesapAnahtari } from './metin'

/** Prototipin iki talep türü (üretilmiş sözlük `tl.t-*`). DB'de `teklif` ve `geri-arama` vardır; geri arama prototipte "Destek sorusu"dur. */
export type TalepTuruAnahtari = 'tl.t-teklif' | 'tl.t-destek'

/** Prototipin durum adları (`tl.d-*`). DB durumlarından sözlükte karşılığı olanlar; `kapandi` için prototipte etiket YOK. */
export type TalepDurumAnahtari = 'tl.d-alindi' | 'tl.d-teklif_hazirlaniyor' | 'tl.d-teklif_gonderildi' | 'tl.d-reddedildi'

/** DB `tur` → prototip tür etiketi. Tanınmayan değer `null`: ekran etiketi ÇİZMEZ (ham değer ASLA ekrana gitmez). */
export function talepTuruAnahtari(tur: string): TalepTuruAnahtari | null {
  if (tur === 'teklif') return 'tl.t-teklif'
  if (tur === 'geri-arama') return 'tl.t-destek'
  return null
}

/**
 * DB `durum` → prototip durum etiketi (`alindi` = prototipte "Yeni"). Prototipin durum listesinde karşılığı olmayan `kapandi` ve tanınmayan değerler `null`:
 * durum parçası atılır (başlık satırı prototipteki gibi boş parçayı atar), uydurma etiket yazılmaz. Bu etiket TASARIM'dan gelince buraya eklenir (rapor).
 */
export function talepDurumAnahtari(durum: string): TalepDurumAnahtari | null {
  if (durum === 'alindi') return 'tl.d-alindi'
  if (durum === 'teklif_hazirlaniyor') return 'tl.d-teklif_hazirlaniyor'
  if (durum === 'teklif_gonderildi') return 'tl.d-teklif_gonderildi'
  if (durum === 'reddedildi') return 'tl.d-reddedildi'
  return null
}

/**
 * Talep numarası. `satis_talep`te okunur bir numara kolonu YOKTUR (prototipteki `VH-2610-1111` biçimini üreten yazıcı henüz yok): kullanıcıya KİMLİĞİN ilk sekiz
 * karakteri (büyük harf) gösterilir; uydurma sıra numarası değildir, aynı talepte hep aynıdır ve destek ekibinin kayıttan bulabileceği önektir. Kimlik beklenen
 * biçimde değilse (güvenilmez girdi) `null`: numara parçası çizilmez.
 */
export function talepNo(id: string): string | null {
  const duz = id.replace(/-/g, '')
  return /^[0-9a-fA-F]{8,}$/.test(duz) ? duz.slice(0, 8).toUpperCase() : null
}

/**
 * Özet parçası (prototip: ürünsüz teklif "İhtiyaç talebi", ürünlü "N ürün · M adet"; destekte prototip notun ilk 80 karakterini yazar: ek_not müşteriye
 * AÇILMADIĞI için geri aramada özet parçası yoktur, `''`). Boş parça atılır.
 */
export function talepOzeti(t: Pick<HesapTalebi, 'tur' | 'urun_sayisi' | 'urun_adedi'>, m: (anahtar: HesapAnahtari) => string): string {
  if (t.tur !== 'teklif') return ''
  if (t.urun_sayisi <= 0) return m('ds.talep-ihtiyac')
  return m('ds.teklif-ozet-toplam').replace('{n}', () => String(t.urun_sayisi)).replace('{adet}', () => String(t.urun_adedi))
}
