import type { PanelOlcumVerisi, PanelSatir } from './sahte-istemci'

/**
 * Panel ÖLÇÜM YOLU örnek verisi (TSR-257 ikinci PR). Yalnız yerelde ve yalnız `panelOlcumKapisi` geçince okunur. Gerçek müşteri, firma, banka, e-posta, telefon
 * ve vergi bilgisi YOKTUR: adlar uydurmadır ("Örnek ..."), e-posta `.test` alan adındadır, IBAN sıfırlıdır. Her kayıt `tenant_id` taşır (okuma katmanları kiracıya göre süzer).
 * Dilim 1: tek tablolu ekranların okumaları (Markalar, Teknik alanlar, Katalog içeriği, Yazılar, Seriler, Firma ve Mağaza ayarı).
 */

export const OLCUM_KIRACI_ID = '00000000-0000-4000-8000-0000000000c1'
const KULLANICI_ID = '00000000-0000-4000-8000-0000000000c2'
const T = OLCUM_KIRACI_ID

const marka = (id: string, ad: string, durum: string, sira: number): PanelSatir => ({ id, tenant_id: T, ad, durum, sira })
const kategori = (id: string, kod: string, ad: string, adEn: string): PanelSatir => ({
  id,
  tenant_id: T,
  kod,
  ad_tr: ad,
  ad_en: adEn,
  baslik: false,
  durum: 'yayinda',
  kart_kolonlari: ['debi', 'basinc'],
})
const aile = (id: string, kod: string, ad: string, adEn: string, durum: string, markaId: string, kategoriId: string): PanelSatir => ({
  id,
  tenant_id: T,
  kod,
  seri_kodu: kod.toUpperCase(),
  ad_tr: ad,
  ad_en: adEn,
  durum,
  marka_id: markaId,
  kategori_id: kategoriId,
})
const yazi = (id: string, kod: string, baslik: string, durum: string, raf: string, gun: number): PanelSatir => ({
  id,
  tenant_id: T,
  kod,
  tur: 'rehber',
  raf,
  baslik_tr: baslik,
  baslik_en: `${baslik} (EN)`,
  slug_en: kod,
  durum,
  guncelleme_tarihi: `2026-12-${String(gun).padStart(2, '0')}`,
  yayin_tarihi: durum === 'yayinda' ? `2026-12-${String(gun).padStart(2, '0')}` : null,
})

export const PANEL_OLCUM_VERISI: PanelOlcumVerisi = {
  kullanici: { id: KULLANICI_ID, eposta: 'ornek.yonetici@venthub.test', kiraciId: T },
  tablolar: {
    katalog_marka: [
      marka('m-1', 'Örnek Marka A', 'yayinda', 1),
      marka('m-2', 'Örnek Marka B', 'yayinda', 2),
      marka('m-3', 'Örnek Marka C', 'taslak', 3),
    ],
    katalog_kategori: [
      kategori('k-1', 'kanal-fani', 'Örnek Kanal Fanları', 'Example Duct Fans'),
      kategori('k-2', 'cati-fani', 'Örnek Çatı Fanları', 'Example Roof Fans'),
    ],
    katalog_aile: [
      aile('a-1', 'ornek-a1', 'Örnek Seri A1', 'Example Series A1', 'yayinda', 'm-1', 'k-1'),
      aile('a-2', 'ornek-a2', 'Örnek Seri A2', 'Example Series A2', 'yayinda', 'm-1', 'k-1'),
      aile('a-3', 'ornek-b1', 'Örnek Seri B1', 'Example Series B1', 'taslak', 'm-2', 'k-2'),
    ],
    katalog_model: [
      { id: 'md-1', tenant_id: T, aile_id: 'a-1' },
      { id: 'md-2', tenant_id: T, aile_id: 'a-1' },
      { id: 'md-3', tenant_id: T, aile_id: 'a-2' },
    ],
    katalog_ozellik_grup: [
      { kod: 'performans', etiket_tr: 'Performans', etiket_en: 'Performance', sira: 1, durum: 'yayinda' },
      { kod: 'olcu', etiket_tr: 'Ölçüler', etiket_en: 'Dimensions', sira: 2, durum: 'yayinda' },
    ],
    katalog_ozellik: [
      { anahtar: 'debi', etiket_tr: 'Debi', etiket_en: 'Airflow', grup: 'performans', birim: 'm³/h', sira: 1, durum: 'yayinda' },
      { anahtar: 'basinc', etiket_tr: 'Basınç', etiket_en: 'Pressure', grup: 'performans', birim: 'Pa', sira: 2, durum: 'yayinda' },
      { anahtar: 'cap', etiket_tr: 'Çap', etiket_en: 'Diameter', grup: 'olcu', birim: 'mm', sira: 3, durum: 'taslak' },
    ],
    uygulama_mahal: [
      { id: 'u-1', tenant_id: T, kod: 'ofis', tip: 'mahal', ad_tr: 'Örnek Ofis', ad_en: 'Example Office' },
      { id: 'u-2', tenant_id: T, kod: 'konut', tip: 'mekan', ad_tr: 'Örnek Konut', ad_en: 'Example Home' },
    ],
    icerik_yazi: [
      yazi('y-1', 'ornek-rehber-1', 'Örnek rehber yazısı bir', 'yayinda', 'bina', 20),
      yazi('y-2', 'ornek-rehber-2', 'Örnek rehber yazısı iki', 'taslak', 'bina', 21),
      yazi('y-3', 'ornek-rehber-3', 'Örnek rehber yazısı üç', 'yayinda', 'ticari', 22),
    ],
    firma_ayar: [
      { tenant_id: T, alan: 'firma', deger: { unvan: 'Örnek Firma A.Ş.', kisa_ad: 'Örnek Firma', vergi_no: '0000000000', iban: 'TR00 0000 0000 0000 0000 0000 00' }, updated_at: '2026-12-20T09:00:00Z' },
      { tenant_id: T, alan: 'genel', deger: { para_birimi: 'TRY', dil: 'tr' }, updated_at: '2026-12-20T09:00:00Z' },
      { tenant_id: T, alan: 'gorunum', deger: { tema: 'acik' }, updated_at: '2026-12-20T09:00:00Z' },
      {
        tenant_id: T,
        alan: 'magaza',
        deger: { satis_kipi: 'ikisi', fiyat_gosterimi: 'gizli', havale_acik: true, iban: 'TR00 0000 0000 0000 0000 0000 00', alici_adi: 'Örnek Alıcı Ünvanı', site_basligi: 'Örnek Mağaza' },
        updated_at: '2026-12-20T09:00:00Z',
      },
    ],
  },
  rpcler: {
    satis_kipi_oku: { acik: false, damga: '2026-12-20T09:00:00Z' },
  },
}
