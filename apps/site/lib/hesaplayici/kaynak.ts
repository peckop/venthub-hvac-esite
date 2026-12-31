/**
 * Hesapla sayfası sabitleri (TSR-166, şartname HS-116…HS-123; prototip `templates/_kart/hesap-arac.js` satır 13-55, aynen).
 * Kural (HA:3-5): kaynağı `null` olan sabit "kaynaksız"dır; ona dayanan sonuç sayfada "≈" ile gösterilir (`kaynaksiz`).
 * `ornek: true` kaynağı yalnız örnek girdi olduğu için sonucu yine yaklaşık yapar. 43 anahtar + otopark kat planının 6 `ot*` anahtarı (TSR-332).
 * Saf modül: sözlüğe, rotaya ya da ağa ulaşmaz (istemci gövdesi içe alabilir; INV-YENI-SITE-SOZLUK-3).
 */
export interface Kaynak {
  readonly deger: number | null
  readonly birim: string
  readonly kaynak: string | null
  readonly not?: string
  readonly varsayim?: boolean
  readonly ornek?: boolean
}

export const KAYNAK = {
  rho: { deger: 1.2, birim: 'kg/m³', kaynak: 'ISO 5801 standart hava yoğunluğu (20 °C, deniz seviyesi)' },
  /* — hava perdesi — */
  hpHedefKonfor: { deger: 8.5, birim: 'm/s', kaynak: null, not: 'canlı kod yorumu klimaglobal.com ve airtecnics.com sitelerini anıyor; standart değil, değer orada doğrulanamadı' },
  hpHedefBocek: { deger: 12, birim: 'm/s', kaynak: null, not: 'canlı koddaki sabit' },
  hpHedefSoguk: { deger: 13, birim: 'm/s', kaynak: null, not: 'canlı koddaki sabit' },
  hpYukseklikKatsayi: { deger: 0.2, birim: '1/m', kaynak: null, not: 'canlı koddaki sabit' },
  hpRuzgarHafif: { deger: 1.1, birim: '×', kaynak: null },
  hpRuzgarOrta: { deger: 1.2, birim: '×', kaynak: null },
  hpRuzgarSiddetli: { deger: 1.35, birim: '×', kaynak: null },
  hpTrafikOrta: { deger: 1.1, birim: '×', kaynak: null },
  hpTrafikYuksek: { deger: 1.25, birim: '×', kaynak: null },
  hpNozulDerinlik: { deger: 0.042, birim: 'm', kaynak: null, not: 'canlı kod "42 mm sabit fiziksel parametre" diyor; kaynak yok' },
  hpJetKp: { deger: 2.4, birim: '—', kaynak: 'Heiselberg ve Nielsen, Flow Element Models (Aalborg Üniversitesi, 1996), Denklem 2.2.3: düzlem serbest jet u = u0 · Kp · √(h / x), tipik Kp 2–4; 2,4 değeri Vortice AIR DOOR RANGE s.5 atış profiline (0–3 m) göre seçildi', not: 'VRP-40: canlı koddaki kaynaksız 1 / (1 + 0,12 · H / d) sönümlemesinin yerine' },
  hpVerim: { deger: 0.55, birim: '—', kaynak: null, not: 'fan verimi, canlı kod' },
  hpZeminKonfor: { deger: 2.25, birim: 'm/s', kaynak: null, not: 'canlı kod klimaglobal.com anıyor; doğrulanamadı' },
  hpZeminBocek: { deger: 2.75, birim: 'm/s', kaynak: null },
  hpZeminSoguk: { deger: 2.5, birim: 'm/s', kaynak: null },
  hpEsikKabul: { deger: 0.9, birim: '×', kaynak: null },
  hpZeminMin: { deger: 2.0, birim: 'm/s', kaynak: 'ANSI/ASHRAE/IES 90.1-2019 Md. 10.4.5 ve IECC 2021 C402.5.9: zeminin 15 cm üstünde en az 2,0 m/s (deney ANSI/AMCA 220 / ISO 27327-1)', not: 'VRP-41 (MVZ-25): eski 2,25 × 0,75 = 1,69 m/s sınır eşiğinin yerine' },
  hpMontajMax: { deger: 4, birim: 'm', kaynak: 'Vortice AIR DOOR RANGE s.5 (en çok önerilen montaj yüksekliği)' },
  hpKapiGenislik: { deger: null, birim: 'm', kaynak: 'AVenS Ürün Fiyat Kataloğu 2026 s.64 (model başına kapı genişliği)' },
  hpModelDebiHiz: { deger: null, birim: 'm³/h · m/s', kaynak: 'Vortice AIR DOOR RANGE s.7 (debi, hava hızı)' },
  /* — jet fan — */
  jfDumanAch: { deger: 10, birim: '1/h', kaynak: 'BS 7346-7:2013 — yangında mekanik havalandırmalı otoparkta en az 10 hava değişimi (Vortice VORT JET FAN SYSTEM s.6)' },
  jfAlanDebi: { deger: 18, birim: 'm³/(h·m²)', kaynak: 'NFPA 88A:2019/2023 §6.3.1 — kapalı otoparkta normal işletmede taban alanı başına en az 1 cfm/ft² (300 L/dk·m² = 18 m³/h·m²)' },
  jfCoSinir: { deger: 30, birim: 'ppm', kaynak: 'BS 7346-7 — 8 saat ortalaması en çok 30 ppm CO (Vortice VORT JET FAN SYSTEM s.6)' },
  jfPpmMg: { deger: 1.145, birim: 'mg/m³ · ppm⁻¹', kaynak: 'Fizik: CO molar kütlesi 28,01 g/mol ÷ 24,45 L/mol (25 °C, 1 atm)' },
  jfCoDis: { deger: 0, birim: 'ppm', kaynak: null, not: 'dış havadaki CO yok sayıldı' },
  jfEmisyonSicak: { deger: 1.89, birim: 'g/min', kaynak: null, not: 'ASHRAE (Krarti & Ayari, ASHRAE Journal 43(2) 2001, Tablo 3, 1996 yaz, sıcak çalıştırma); değer taranmış metinden okundu, doğrulanmadı' },
  jfEmisyonSoguk: { deger: 3.66, birim: 'g/min', kaynak: null, not: 'aynı tablo, soğuk çalıştırma; doğrulanmadı' },
  jfIsletmeSure: { deger: 2, birim: 'min', kaynak: null, not: 'ASHRAE örneğindeki 120 s; doğrulanmadı' },
  jfCikisPay: { deger: 0.5, birim: '—', kaynak: null, not: 'saatlik trafiğin yarısı otoparktan çıkan (soğuk çalıştırma) araç sayıldı' },
  jfTrafikHiz: { deger: 60, birim: 'km/h', kaynak: null, not: 'tünelde akan trafik hızı' },
  jfKritikHiz: { deger: 3, birim: 'm/s', kaynak: null, varsayim: true, not: 'VARSAYIM: standart şartı değil; kritik hız yangın gücüne bağlıdır (PIARC, NFPA 502; VRP-41 MVZ-25)' },
  jfSurtunme: { deger: 0.02, birim: '—', kaynak: 'PIARC 05.16.B §12.3.3 — yalnız örnek girdi (λ = 0,020), genel tasarım değeri değil', ornek: true, not: 'ornek: kaynaklı sayılmaz, sonuç ≈ kalır' },
  jfGirisKayip: { deger: 0.5, birim: '—', kaynak: null, not: 'tünel giriş kaybı ζ; PIARC 05.16.B §12.3.3 örneğinde 0,4 (yalnız örnek girdi); prototip değeri değiştirilmedi' },
  jfCikisKayip: { deger: 1, birim: '—', kaynak: 'Akışkanlar mekaniği: serbest çıkışta kayıp bir dinamik basınçtır (ζ = 1)' },
  jfKurulumOtopark: { deger: 0.75, birim: '—', kaynak: null, not: 'tavana yakın montaj kaybı, eski canlı kodla aynı' },
  jfKurulumTunel: { deger: 0.8, birim: '—', kaynak: null, not: 'tünel duvarı ve ardışık jet etkileşimi kaybı; PIARC 05.16.B §12.3.3 örneğinde η 0,85 (yalnız örnek girdi); prototip değeri değiştirilmedi' },
  jfItkiAzalma: { deger: null, birim: '—', kaynak: 'Momentum dengesi: ortam hızı u iken jetin etkin itkisi T·(1 − u / v_jet)' },
  jfModelItki: { deger: null, birim: 'N', kaynak: 'Vortice Industrial Ventilation kataloğu s.39, 46, 51, 55 (itki, jet hızı, debi)' },
  jfAralik: { deger: null, birim: 'm', kaynak: 'Vortice VORT JET FAN SYSTEM s.8 (itkiye göre yan yana ve arka arkaya ideal mesafe)' },
  jfTazeHizMax: { deger: 2, birim: 'm/s', kaynak: 'Vortice VORT JET FAN SYSTEM s.12 (taze hava hızı 2 m/s’yi geçmez)' },
  jfParkYeri: { deger: 12.5, birim: 'm²', kaynak: null, not: 'yalnız girdi denetimi: 2,5 × 5 m park yeri; doğrulanmadı' },
  jfAnaFanPay: { deger: 1.5, birim: '×', kaynak: 'Vortice VORT JET FAN SYSTEM s.12 (ana fan debisi tasarım değerinin en az %50 üstünde)' },
  /* — otopark kat planı (TSR-332); ekranda "örnek" yazan değerlerin kaynağı yoktur (HS3-138, HS3-139, HS3-204) — */
  otYonetmelikEsik: { deger: 2000, birim: 'm²', kaynak: 'Binaların Yangından Korunması Hakkında Yönetmelik madde 60(2): toplam alanı 2.000 m²’yi aşan kapalı otopark' },
  otYakinOran: { deger: 0.5, birim: '×', kaynak: null, not: 'taze hava ile egzoz yakın uyarısı: iki şaft arası, uzun kenarın yarısından kısaysa; örnek eşik' },
  otParkEn: { deger: 2.5, birim: 'm', kaynak: null, not: 'yalnız çizim: örnek park yeri eni' },
  otParkBoy: { deger: 5, birim: 'm', kaynak: null, not: 'yalnız çizim: örnek park yeri boyu' },
  otRampaEn: { deger: 5, birim: 'm', kaynak: null, not: 'yalnız çizim: örnek rampa eni, en çok (kısa kenarın %30’u)' },
  otRampaBoy: { deger: 14, birim: 'm', kaynak: null, not: 'yalnız çizim: örnek rampa boyu, en çok (kenarın %40’ı)' },
} as const satisfies Record<string, Kaynak>

export type KaynakAnahtar = keyof typeof KAYNAK

/** Yangın yönetmeliğinin güncel metni (TSR-332, HS3-182; örnek O:284). */
export const YANGIN_YONETMELIGI_ADRESI = 'https://www.mevzuat.gov.tr/mevzuat?MevzuatNo=200712937&MevzuatTur=21&MevzuatTertip=5'

/** Hava perdesi kaynak listesi (HS-78, 21 satır; prototip H:91, sırası aynen). */
export const PERDE_KAYNAK_SIRASI: readonly KaynakAnahtar[] = ['rho', 'hpHedefKonfor', 'hpHedefBocek', 'hpHedefSoguk', 'hpYukseklikKatsayi', 'hpRuzgarHafif', 'hpRuzgarOrta', 'hpRuzgarSiddetli', 'hpTrafikOrta', 'hpTrafikYuksek', 'hpNozulDerinlik', 'hpJetKp', 'hpVerim', 'hpZeminKonfor', 'hpZeminBocek', 'hpZeminSoguk', 'hpZeminMin', 'hpEsikKabul', 'hpMontajMax', 'hpKapiGenislik', 'hpModelDebiHiz']

/** Jet fan kaynak listesi (HS-97, 23 satır; prototip H:105, sırası aynen). */
export const JET_KAYNAK_SIRASI: readonly KaynakAnahtar[] = ['rho', 'jfAlanDebi', 'jfDumanAch', 'jfCoSinir', 'jfPpmMg', 'jfCoDis', 'jfEmisyonSicak', 'jfEmisyonSoguk', 'jfIsletmeSure', 'jfCikisPay', 'jfTrafikHiz', 'jfKritikHiz', 'jfSurtunme', 'jfGirisKayip', 'jfCikisKayip', 'jfKurulumOtopark', 'jfKurulumTunel', 'jfItkiAzalma', 'jfModelItki', 'jfAralik', 'jfTazeHizMax', 'jfAnaFanPay', 'jfParkYeri']
