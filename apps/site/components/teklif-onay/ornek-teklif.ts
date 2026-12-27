import type { BelgeSaticisi } from '@/components/ds/belge/tipler'
import type { TeklifOnayGorunumu } from '@/lib/teklif/onay/gorunum'

/**
 * ÖRNEK teklif (STS-84, TSR-200): prototipteki `?ornek=1` örnek teklifinin aynısı (TK20260002; genel toplam 14.976,58 ₺; 3 kalem; 14 gün
 * geçerli; portal başlığında "VentHub"). Gerçek müşteri, firma ya da fiyat verisi DEĞİLDİR; veritabanı ve ağ çağrısı yoktur.
 * Yalnız `/tr/teklif/{no}?ornek=1` ve YALNIZ canlı olmayan yayında (`VENTHUB_YAYIN` canli değil) çizilir; canlıda sayfa 404 verir
 * (`app/[lang]/(teklif-onay)/teklif/[no]/page.tsx`). Sayılar ayrı hesaplanmıştır: 6.240,24 × 2 = 12.480,48; KDV %20 = 2.496,10; genel 14.976,58.
 * Üçüncü kalemin fiyatı yoktur (prototip örnek verisinde QE-B fiyatsız geldi): fiyat hücresi boş, tutar "0,00 ₺"; A4 belgede prototipteki gibi 0,00 / 0,00.
 */

/** Örneğin "bugün"ü sabittir: "14 gün daha geçerli" metni takvimle değişmez (prototip örneği de sabit). */
export const ORNEK_BUGUN = '2026-12-22'

/**
 * Örnek belgenin satıcı künyesi: prototip örnek belgesinin (BelgeOnizle, kiracı künyesi) AYNISI; sıfırlardan oluşan örnek değerlerdir, gerçek firma
 * bilgisi DEĞİLDİR. Adres ve vergi dairesi prototipte de yoktur (belge kendi "künye eksik" şeridini çizer). Yalnız `?ornek=1` dalına gider.
 */
export const ORNEK_KUNYE: BelgeSaticisi = {
  marka: 'VentHub',
  unvan: 'VentHub Havalandırma Sistemleri A.Ş.',
  vkn: '0000000000',
  mersis: '0000000000000000',
  tel: '+90 212 000 00 00',
  eposta: 'satis@venthub.com.tr',
}

export const ORNEK_TEKLIF: TeklifOnayGorunumu = {
  no: 'TK20260002',
  surum: '3',
  firma: 'VentHub',
  durum: 'gonderildi',
  para: 'TRY',
  tarih: '2026-12-22',
  gecerlilik: '2027-01-05',
  musteri: null,
  tuketiciMi: false,
  kalemler: [
    { ad: 'Kanal tipi fan KT-250', aciklama: 'EC motorlu', miktar: 2, fiyat: 3120.12, iskontolar: [], tutar: 6240.24 },
    { ad: 'Hava perdesi HP-100', aciklama: null, miktar: 1, fiyat: 6933.6, iskontolar: [10], tutar: 6240.24 },
    { ad: 'Hız kontrol anahtarı HK-3', aciklama: null, miktar: 1, fiyat: null, iskontolar: [], tutar: 0 },
  ],
  toplamlar: { araToplam: 12480.48, kdv: 2496.1, genel: 14976.58 },
  kosullar: {},
  // Prototip ?ornek=1 sayfasındaki değerler (Tasarım ölçümü, 26 Aralık): sorumlu kutusu yalnız "sahip@ornek-firma.com.tr" + "Satış sorumlusu" (ad/telefon yok);
  // "Sorunuz mu var?" altında telefon, e-posta ve WhatsApp; koşullar kutusu bu örnekte yok (kosullar boş).
  sorumlu: 'sahip@ornek-firma.com.tr',
  yeniSurum: null,
  kabul: null,
  iletisim: { tel: '+90 212 000 00 00', eposta: 'satis@venthub.com.tr', whatsapp: '+90 212 000 00 00' },
  imzaliDosyaAdi: null,
}
