/**
 * Teklif iste formunun sabit seçenek verisi (STS-45; şartname TK-17 il, TK-19 sektör, TK-26 rol, TK-27 kanal).
 *

 * KAYNAK: prototip `assets/veri/iller.json` (81 il, alfabetik TR; "canlıda teslimat bölgeleri tablosundan gelir" notu var, yeni
 * sitede teslimat bölgesi tablosu bağlanana kadar bu liste kullanılır) ve `templates/teklif-formu/TeklifFormu.dc.html` SK/SKS
 * tabloları (15 sektör, sözlük anahtarlı). Sektör SİMGELERİ burada yoktur: yeni sitede uygulama alanı simge dosyası henüz yok
 * (ApplicationTile simgesiz çizilir, kutuyu çizmez); simge gelince `simge` alanı doldurulur (TASARIM'a yazıldı).
 *
 * Kimlikler tarayıcı taslağına ve gönderime yazılır; ad (sözlük anahtarı) görünürdür, ikisi ayrıdır.
 */

export const ILLER = [
  'Adana', 'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Aksaray', 'Amasya', 'Ankara', 'Antalya', 'Ardahan', 'Artvin', 'Aydın', 'Balıkesir', 'Bartın',
  'Batman', 'Bayburt', 'Bilecik', 'Bingöl', 'Bitlis', 'Bolu', 'Burdur', 'Bursa', 'Çanakkale', 'Çankırı', 'Çorum', 'Denizli', 'Diyarbakır', 'Düzce',
  'Edirne', 'Elazığ', 'Erzincan', 'Erzurum', 'Eskişehir', 'Gaziantep', 'Giresun', 'Gümüşhane', 'Hakkari', 'Hatay', 'Iğdır', 'Isparta', 'İstanbul',
  'İzmir', 'Kahramanmaraş', 'Karabük', 'Karaman', 'Kars', 'Kastamonu', 'Kayseri', 'Kilis', 'Kırıkkale', 'Kırklareli', 'Kırşehir', 'Kocaeli', 'Konya',
  'Kütahya', 'Malatya', 'Manisa', 'Mardin', 'Mersin', 'Muğla', 'Muş', 'Nevşehir', 'Niğde', 'Ordu', 'Osmaniye', 'Rize', 'Sakarya', 'Samsun',
  'Şanlıurfa', 'Siirt', 'Sinop', 'Şırnak', 'Sivas', 'Tekirdağ', 'Tokat', 'Trabzon', 'Tunceli', 'Uşak', 'Van', 'Yalova', 'Yozgat', 'Zonguldak',
] as const

export interface SektorKaydi {
  /** Taslağa ve gönderime yazılan kod (prototip `VHProjeTur` temel kodu, TK-42). */
  id: string
  /** Görünen adın sözlük anahtarı. */
  sozlukAnahtari: string
  /** Simge için uygulama alanı kimliği (`alanSimgesi(alanKimligi)`, TK-43). */
  alanKimligi: string
  /** Simge adresi; `alanSimgesi` (TASARIM, components/ds/varlik/alan-simge) master'a girene kadar null (kutu simgesiz çizilir). */
  simge: string | null
}

/** 15 temel proje türü (sektör), prototipteki sıra (TK-19, TK-42). Panelden eklenen tür bu sürümde yok (panel ayarı yeni sitede henüz yok). */
export const SEKTORLER: readonly SektorKaydi[] = [
  { id: 'konut', sozlukAnahtari: 'ds.teklif-konut-2', alanKimligi: 'konut-havalandirmasi', simge: null },
  { id: 'otel', sozlukAnahtari: 'ds.teklif-otel', alanKimligi: 'otel', simge: null },
  { id: 'restoran', sozlukAnahtari: 'ds.teklif-restoran', alanKimligi: 'restoran', simge: null },
  { id: 'kafe', sozlukAnahtari: 'ds.teklif-kafe', alanKimligi: 'kafe', simge: null },
  { id: 'ofis', sozlukAnahtari: 'ds.teklif-ofis', alanKimligi: 'ticari-alan-ofis', simge: null },
  { id: 'avm-magaza', sozlukAnahtari: 'ds.teklif-avm-magaza', alanKimligi: 'magaza-girisi', simge: null },
  { id: 'hastane-saglik', sozlukAnahtari: 'ds.teklif-hastane-saglik', alanKimligi: 'hastane-saglik', simge: null },
  { id: 'okul-egitim', sozlukAnahtari: 'ds.teklif-okul-egitim', alanKimligi: 'okul-egitim', simge: null },
  { id: 'fabrika-uretim', sozlukAnahtari: 'ds.teklif-fabrika-uretim', alanKimligi: 'fabrika-uretim', simge: null },
  { id: 'depo-lojistik', sozlukAnahtari: 'ds.teklif-depo-lojistik', alanKimligi: 'depo-lojistik', simge: null },
  { id: 'otopark', sozlukAnahtari: 'ds.teklif-otopark', alanKimligi: 'otopark', simge: null },
  { id: 'spor-havuz', sozlukAnahtari: 'ds.teklif-spor-havuz', alanKimligi: 'kapali-havuz-spa', simge: null },
  { id: 'laboratuvar', sozlukAnahtari: 'ds.teklif-laboratuvar', alanKimligi: 'kimya-laboratuvari', simge: null },
  { id: 'tarim-hayvancilik', sozlukAnahtari: 'ds.teklif-tarim-hayvancilik', alanKimligi: 'tarim-hayvancilik', simge: null },
  { id: 'diger', sozlukAnahtari: 'ds.teklif-diger', alanKimligi: 'genel-bina', simge: null },
]

/** Rol kimliği → sözlük anahtarı (TK-26). */
export const ROL_ANAHTARLARI: Record<string, string> = {
  'yapi-sahibi-son-kullanici': 'ds.teklif-yapi-sahibi-son-kullanici',
  'mekanik-muteahhit': 'ds.teklif-mekanik-muteahhit',
  'proje-danismanlik-firmasi': 'ds.teklif-proje-danismanlik-firmasi',
  'bayi-satici': 'ds.teklif-bayi-satici',
  'tesis-bina-yonetimi': 'ds.teklif-tesis-bina-yonetimi',
  diger: 'ds.teklif-diger',
}

/** Dönüş kanalı kimliği → sözlük anahtarı (TK-27). */
export const KANAL_ANAHTARLARI = {
  eposta: 'tf.kanal-eposta',
  telefon: 'tf.kanal-tel',
  whatsapp: 'tf.kanal-wa',
} as const

/** Uygulama alanı kimliği → sektör kodu (prototip `teklif-sektor-eslem.json`; eşlemesi olmayan alan seçilmeden gelir). */
export const ALAN_SEKTOR_ESLEMESI: Record<string, string> = {
  'konut-havalandirmasi': 'konut',
  'ticari-alan-ofis': 'ofis',
  'kimya-laboratuvari': 'laboratuvar',
  galvaniz: 'fabrika-uretim',
  'ilac-kimya-tesisi': 'fabrika-uretim',
  atex: 'fabrika-uretim',
  'kapali-havuz-spa': 'spor-havuz',
  'magaza-girisi': 'avm-magaza',
}
