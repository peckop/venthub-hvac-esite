import type { YeniSeriSecenekleri } from '@/lib/panel/urunler/yeni-seri-tipleri'

/**
 * Panel ÖLÇÜM yolu "+ Yeni seri" örnek tür ve marka listesi (URN-409 eki; yalnız `?yeniseri=1`). Adlar prototip örnek verisinden (`ornek-veri.ts` PROTOTIP_TURLER ve PROTOTIP_SERILER):
 * Tasarım yan yana ölçerken blok gerçek veriye bağlı olmadan açılıp doldurulabilsin. Kimlikler sahtedir, hiçbir yere yazılmaz.
 */
export const OLCUM_YENI_SERI_SECENEKLERI: YeniSeriSecenekleri = {
  turler: {
    durum: 'tamam',
    turler: [
      { deger: '00000000-0000-4000-8000-0000000000a1', kod: 'electric-duct-heaters', ad: 'Elektrikli Kanal Isıtıcıları', adEn: 'Electric Duct Heaters' },
      { deger: '00000000-0000-4000-8000-0000000000a2', kod: 'centrifugal-fans', ad: 'Radyal Fanlar', adEn: 'Centrifugal Fans' },
      { deger: '00000000-0000-4000-8000-0000000000a3', kod: 'duct-fans', ad: 'Kanal Tipi Fanlar', adEn: 'Duct Fans' },
      { deger: '00000000-0000-4000-8000-0000000000a4', kod: 'bathroom-fans', ad: 'Banyo Fanları', adEn: 'Bathroom Fans' },
    ],
  },
  markalar: {
    durum: 'tamam',
    markalar: [
      { deger: '00000000-0000-4000-8000-0000000000b1', ad: 'AVenS' },
      { deger: '00000000-0000-4000-8000-0000000000b2', ad: 'Nicotra Gebhardt' },
      { deger: '00000000-0000-4000-8000-0000000000b3', ad: 'Örnek Marka Bir' },
    ],
  },
}
