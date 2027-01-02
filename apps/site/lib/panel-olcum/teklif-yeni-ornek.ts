import type { Okuma, YerOzeti, YetkiliOzeti } from '@/lib/panel/teklifler/musteri-okuma'
import type { AcilanTaslak } from '@/lib/panel/teklifler/taslak-oku'
import type { UrunOnerisi } from '@/lib/panel/teklifler/urun-arama'
import type { YeniTeklifVerisi } from '@/lib/panel/teklifler/yeni-veri'

/**
 * Panel ölçüm yolu › Yeni teklif ÖRNEK verisi (STS-169): belge ekranının prototiple yan yana ölçülebilmesi için sabit, uydurma örnek (gerçek cari, ürün ya da fiyat DEĞİL).
 * Yalnız ölçüm yolu içe alır (üretim sayfası almaz; `olcum-uretimde-yok.test.ts` kaynakta kilitler). Saf: ağ yok, yazma yok.
 */
const K = (n: number): string => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`

export const ORNEK_CARI_1 = K(11)
export const ORNEK_CARI_2 = K(12)
const ORNEK_PROJE_1 = K(21)
const ORNEK_YER_1 = K(31)
const ORNEK_YER_2 = K(32)

export const ORNEK_BUGUN = '2026-12-31'

/** Kimlikle açılmış kayıtlı taslak ÖRNEĞİ (STS-178; yalnız `?id=` ile bağlanır): açılışın dolu hâlini ölçmek için. Sürüm METİN (mikrosaniyeli). */
export const ORNEK_ACILAN_TASLAK: AcilanTaslak = {
  id: K(90),
  surum: '2027-01-02T09:00:00.123456+00:00',
  cariId: ORNEK_CARI_1,
  yetkiliId: null,
  projeId: null,
  yerId: null,
  tur: 'satis',
  para: 'TRY',
  gecerlilikIso: '2027-01-30',
  sorumluId: K(1),
  // STS-174: belge teslim tarihi, resimleri gizle ve kalem teslim tarihi/bölümü açılışta dolu görünsün (ölçüm yolu; gerçek veri değildir).
  teslimIso: '2027-02-10',
  resimleriGizle: null,
  kalemler: [
    { urunId: K(51), ad: 'Örnek ürün A', kod: 'ORN-0001', stok: 12, miktar: 2, fiyat: 1250, iskonto: 0, kdv: 20, listeTL: 1250, teslimIso: '2027-02-10', bolum: 'Örnek bölüm' },
    { urunId: K(52), ad: 'Örnek ürün B', kod: 'ORN-0002', stok: 0, miktar: 1, fiyat: 480.5, iskonto: 0, kdv: 20, listeTL: 480.5, teslimIso: null, bolum: 'Örnek bölüm' },
  ],
}

export const ORNEK_VERI: YeniTeklifVerisi = {
  cariler: {
    durum: 'tamam',
    veri: [
      { id: ORNEK_CARI_1, kod: 'C-0001', unvan: 'Örnek Mekanik A.Ş.', para: 'TRY', uyari: null },
      { id: ORNEK_CARI_2, kod: 'C-0002', unvan: 'Örnek Isı Sistemleri Ltd.', para: 'USD', uyari: 'Vadesi geçmiş bakiye var.' },
    ],
  },
  projeler: { durum: 'tamam', veri: [{ id: ORNEK_PROJE_1, kod: 'PRJ-0001', ad: 'Örnek fabrika havalandırma' }] },
  kurlar: { durum: 'tamam', veri: { USD: 43.25, EUR: 50.4 } },
  adaylar: { durum: 'tamam', adaylar: [{ id: K(1), ad: 'Örnek sahip' }, { id: K(2), ad: 'Örnek satış' }] },
  kullanici: { id: K(1), ad: 'Örnek sahip', yonetici: true, maliyetYetkisi: true },
  bugun: ORNEK_BUGUN,
}

const YETKILILER: Readonly<Record<string, readonly YetkiliOzeti[]>> = {
  [ORNEK_CARI_1]: [{ id: K(41), ad: 'Örnek Yetkili', unvan: 'Satınalma', birincil: true }, { id: K(42), ad: 'Örnek İkinci Yetkili', unvan: '', birincil: false }],
  [ORNEK_CARI_2]: [],
}
const YERLER: readonly YerOzeti[] = [{ id: ORNEK_YER_1, kod: 'Y-0001', ad: 'Örnek depo' }, { id: ORNEK_YER_2, kod: 'Y-0002', ad: 'Örnek şantiye' }]
const PROJE_YERLERI: Readonly<Record<string, readonly YerOzeti[]>> = { [ORNEK_PROJE_1]: [YERLER[1] as YerOzeti] }

export const ORNEK_URUNLER: readonly UrunOnerisi[] = [
  { id: K(51), ad: 'Örnek ürün A', kod: 'ORN-0001', marka: 'Örnek', fiyat: 1250, kdv: 20, stok: 12 },
  { id: K(52), ad: 'Örnek ürün B', kod: 'ORN-0002', marka: 'Örnek', fiyat: 480.5, kdv: 20, stok: 0 },
  { id: K(53), ad: 'Örnek ürün C (fiyatsız)', kod: 'ORN-0003', marka: 'Örnek', fiyat: null, kdv: 10, stok: null },
]

export function ornekYetkililer(cariId: string): Okuma<readonly YetkiliOzeti[]> {
  return { durum: 'tamam', veri: YETKILILER[cariId] ?? [] }
}
export function ornekYerler(projeId: string | null): Okuma<readonly YerOzeti[]> {
  return { durum: 'tamam', veri: projeId === null ? YERLER : (PROJE_YERLERI[projeId] ?? []) }
}
export function ornekUrunAra(yazi: string): readonly UrunOnerisi[] {
  const q = yazi.trim().toLocaleLowerCase('tr')
  return q.length < 2 ? [] : ORNEK_URUNLER.filter((u) => `${u.ad} ${u.kod} ${u.marka}`.toLocaleLowerCase('tr').includes(q))
}
