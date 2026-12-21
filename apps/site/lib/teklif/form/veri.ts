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
  /** Taslağa ve gönderime yazılan kimlik (prototipteki marka simgesi kimliğiyle aynı). */
  id: string
  /** Görünen adın sözlük anahtarı. */
  sozlukAnahtari: string
  /** Marka simgesi adresi; yeni sitede simge dosyası olana kadar null (kutu çizilmez). */
  simge: string | null
}

/** 15 sektör, prototipteki sıra (TK-19). */
export const SEKTORLER: readonly SektorKaydi[] = [
  { id: 'konut-havalandirmasi', sozlukAnahtari: 'ds.teklif-konut-2', simge: null },
  { id: 'otel', sozlukAnahtari: 'ds.teklif-otel', simge: null },
  { id: 'restoran', sozlukAnahtari: 'ds.teklif-restoran', simge: null },
  { id: 'kafe', sozlukAnahtari: 'ds.teklif-kafe', simge: null },
  { id: 'ticari-alan-ofis', sozlukAnahtari: 'ds.teklif-ofis', simge: null },
  { id: 'magaza-girisi', sozlukAnahtari: 'ds.teklif-avm-magaza', simge: null },
  { id: 'hastane-saglik', sozlukAnahtari: 'ds.teklif-hastane-saglik', simge: null },
  { id: 'okul-egitim', sozlukAnahtari: 'ds.teklif-okul-egitim', simge: null },
  { id: 'fabrika-uretim', sozlukAnahtari: 'ds.teklif-fabrika-uretim', simge: null },
  { id: 'depo-lojistik', sozlukAnahtari: 'ds.teklif-depo-lojistik', simge: null },
  { id: 'otopark', sozlukAnahtari: 'ds.teklif-otopark', simge: null },
  { id: 'kapali-havuz-spa', sozlukAnahtari: 'ds.teklif-spor-havuz', simge: null },
  { id: 'kimya-laboratuvari', sozlukAnahtari: 'ds.teklif-laboratuvar', simge: null },
  { id: 'tarim-hayvancilik', sozlukAnahtari: 'ds.teklif-tarim-hayvancilik', simge: null },
  { id: 'genel-bina', sozlukAnahtari: 'ds.teklif-diger', simge: null },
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

/** Uygulama alanı kimliği → sektör kimliği (prototip `teklif-sektor-eslem.json`; eşlemesi olmayan alan seçilmeden gelir). */
export const ALAN_SEKTOR_ESLEMESI: Record<string, string> = {
  'konut-havalandirmasi': 'konut-havalandirmasi',
  'ticari-alan-ofis': 'ticari-alan-ofis',
  'kimya-laboratuvari': 'kimya-laboratuvari',
  galvaniz: 'fabrika-uretim',
  'ilac-kimya-tesisi': 'fabrika-uretim',
  atex: 'fabrika-uretim',
  'kapali-havuz-spa': 'kapali-havuz-spa',
  'magaza-girisi': 'magaza-girisi',
}
