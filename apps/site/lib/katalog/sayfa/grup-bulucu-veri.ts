/**
 * Ürün bulucu ve "Hangi tür nerede kullanılır?" tablosunun düzenleme verisi (URN-258, şartname GR-31..41, 54..56).
 *
 * Kaynak: prototip `_kart/katalog.js` v=s115 (`kosul` tür koşulu `K`, bulucu v2 `isler` ve `sorunlar`), TASLAK. Katalogda (`katalog_*`
 * tabloları) bulucu işi, sorun, ortam, montaj ve amaç alanı YOKTUR; katalog verisi gelince bu dosya DB okumasıyla değişir
 * (`GrupYukleyicileri.bulucuVerisi`), tüketici kod değişmez. Prototipte TASLAK olan öğe aynen taşınır, bu dosyada uydurma satır yoktur.
 *
 * Tür eşlemesi kategori KODUYLA yapılır (`katalog_kategori.kod`); koşulu olmayan ya da sayfada bulunmayan tür atılır.
 * Model verisiyle süzülemeyen dört iş ("Davlumbaz egzoz fanı": seri grubu kul 'a'; "Ev ve daire havalandırması", "Ofis ve mağaza
 * havalandırması": uygulama alanı hedefi `alan`; "Sessiz çalışması gereken yer": seri slug'ı) prototipteki yerinde ve metniyle hızlı
 * seçimde çizilir (`yonlendir`): sonucu süzmez (model sayısı 0 yazar, sahte sayı yok), basınca prototipteki hedef adrese gider (adres
 * sayfası yoksa önizlemede 404 kabul). Teknik tercih çipleri: bkz. `CIP_VERI_ALANLARI`.
 */

export type Ortam = 'ic' | 'dis'
export type Montaj = 'kanal' | 'duvar' | 'tavan' | 'cati' | 'cihaz' | 'serbest'
export type Amac = 'egzoz' | 'taze' | 'nem' | 'duman' | 'isi' | 'perde' | 'dolasim'

/** Tür koşulu (prototip `kosul.K`). Aksesuar türleri (ısıtıcı, hız anahtarı, frekans konvertörü) listede yoktur. */
export interface TurKosulu {
  ortam: readonly Ortam[]
  montaj: readonly Montaj[]
  amac: readonly Amac[]
}

export const TUR_KOSULLARI: Readonly<Record<string, TurKosulu>> = {
  'bathroom-toilet-fans': { ortam: ['ic'], montaj: ['duvar', 'tavan'], amac: ['nem', 'egzoz'] },
  'duct-fans': { ortam: ['ic'], montaj: ['kanal'], amac: ['egzoz', 'taze'] },
  'ducted-central-hrv': { ortam: ['ic'], montaj: ['tavan', 'kanal'], amac: ['isi', 'taze', 'egzoz'] },
  'single-room-hrv': { ortam: ['ic'], montaj: ['duvar'], amac: ['isi', 'taze', 'nem'] },
  'cabinet-fans': { ortam: ['ic', 'dis'], montaj: ['kanal', 'cati'], amac: ['egzoz', 'taze'] },
  'plug-fans': { ortam: ['ic', 'dis'], montaj: ['cihaz'], amac: ['egzoz', 'taze'] },
  'shelter-ventilation': { ortam: ['ic'], montaj: ['duvar', 'kanal'], amac: ['taze'] },
  'centrifugal-fans': { ortam: ['ic', 'dis'], montaj: ['kanal'], amac: ['egzoz', 'taze'] },
  'acid-resistant-fans': { ortam: ['ic', 'dis'], montaj: ['kanal'], amac: ['egzoz'] },
  'chimney-fans': { ortam: ['dis'], montaj: ['cati'], amac: ['egzoz'] },
  'smoke-exhaust-fans': { ortam: ['dis'], montaj: ['cati'], amac: ['duman'] },
  'roof-fans': { ortam: ['dis'], montaj: ['cati'], amac: ['egzoz'] },
  dehumidifiers: { ortam: ['ic'], montaj: ['serbest'], amac: ['nem'] },
  'axial-industrial-fans': { ortam: ['ic', 'dis'], montaj: ['duvar'], amac: ['egzoz', 'taze'] },
  'industrial-ceiling-fans': { ortam: ['ic'], montaj: ['tavan'], amac: ['dolasim'] },
  'electric-heated-air-curtains': { ortam: ['ic'], montaj: ['duvar'], amac: ['perde'] },
  'unheated-air-curtains': { ortam: ['ic'], montaj: ['duvar'], amac: ['perde'] },
}

/** Model düzeyinde ön süzgeç: `atex` ATEX'li, `atex0` ATEX'siz, `radon` radon serisi, `radon0` radon dışı, `seri:<adres parçası>` yalnız o serinin modelleri, `alan:<alan kodu>` serisi o uygulama alanına bağlı modeller (GR-41). Boş: türün bütün modelleri. */
export type OnSuzgec = 'atex' | 'atex0' | 'radon' | 'radon0' | `seri:${string}` | `alan:${string}` | null

export interface BulucuIsi {
  id: string
  tr: string
  en: string
  /** [tür kodu, ön süzgeç]; modeller bu türlerin (ön süzgeçten geçen) modelleridir. */
  hedef: readonly (readonly [string, OnSuzgec])[]
  /**
   * Süzülemeyen iş (hedef boş; hedef doluysa yalnız hedefin modeli sayfada okunmadığında geçerli yedek): basınca gidilen prototip hedefi ve işin çizileceği sayfa koşulu (`anaTurler` grupta varsa çizilir).
   * `anaTurler` TASLAK varsayımdır (prototip seri/alan bölümünden); veri gelince DB'den okunur.
   */
  yonlendir?: { tur: 'kategori' | 'uygulama' | 'aile'; kimlik: string; anaTurler: readonly string[] }
}

export interface BulucuSorunu {
  id: string
  tr: string
  en: string
  isler: readonly string[]
}

/** Prototip `V2.isler`, eşlenebilen satırlar (üstteki rapor notuna bakın). Sıra prototipteki sıradır. */
export const BULUCU_ISLERI: readonly BulucuIsi[] = [
  {
    id: 'mutfak-davlumbaz',
    tr: 'Davlumbaz egzoz fanı',
    en: 'Kitchen hood exhaust fan',
    // GR-41: prototip `{ kul: 'a' }` yalnız QBK SAL KC Evo ailesidir (KTL-204: katalogda "kullanım sınıfı" alanı yok, harf elle yazılmış etikettir).
    // Ailenin modeli sayfada okunuyorsa süzer ve sayı veriden gelir; okunmuyorsa `yonlendir` (bugünkü davranış) kalır.
    hedef: [['centrifugal-fans', 'seri:vortice-vort-qbk-sal-kc-evo']],
    yonlendir: { tur: 'kategori', kimlik: 'centrifugal-fans', anaTurler: ['centrifugal-fans'] },
  },
  { id: 'laboratuvar', tr: 'Laboratuvar, kimya, asit buharı', en: 'Laboratory, chemicals, acid fumes', hedef: [['acid-resistant-fans', null]] },
  {
    id: 'atex',
    tr: 'Patlayıcı ortam (ATEX)',
    en: 'Explosive atmosphere (ATEX)',
    hedef: [['axial-industrial-fans', 'atex'], ['centrifugal-fans', 'atex'], ['acid-resistant-fans', 'atex'], ['atex-fans', null]],
  },
  { id: 'duman', tr: 'Yangında duman tahliyesi', en: 'Smoke extraction in a fire', hedef: [['smoke-exhaust-fans', null]] },
  { id: 'banyo', tr: 'Banyo ve WC', en: 'Bathroom and WC', hedef: [['bathroom-toilet-fans', null]] },
  {
    id: 'ev-havalandirma',
    tr: 'Ev ve daire havalandırması',
    en: 'Home and apartment ventilation',
    // GR-41: prototip `{ alan: 'konut-havalandirmasi', bolum: 'mutfak-kanal' }`; alan kodu "konut" canlıda YOKTUR ("konut-havalandirmasi"), kart bu yüzden hiç çıkmıyordu.
    hedef: [['duct-fans', 'alan:konut-havalandirmasi/mutfak-kanal']],
  },
  {
    id: 'ofis-havalandirma',
    tr: 'Ofis ve mağaza havalandırması',
    en: 'Office and shop ventilation',
    // GR-41: canlı alan kaydının kodu "ticari-alan-ofis"dir ("ofis-ticari" yalnız bina/mahal kodudur; yeni.venthub.com.tr ana sayfa verisinde ölçüldü, 22 Aralık).
    // Prototipte tür kısıtı yok: ofis/kanal bölümü hücreli aspiratörleri de kapsar (yayın ölçümü 23 Aralık: duct-fans 121 + cabinet-fans 43 = 164; prototip 170). Kısıt `*` ile değil türlerin açık listesiyle kaldırıldı: bulucu yalnız bu türlerin bulunduğu grupta çizilir.
    hedef: [['duct-fans', 'alan:ticari-alan-ofis/kanal'], ['cabinet-fans', 'alan:ticari-alan-ofis/kanal']],
  },
  { id: 'santral-ici', tr: 'Klima santrali ya da plenum içi', en: 'Inside an air handling unit or plenum', hedef: [['plug-fans', null]] },
  { id: 'duvardan-egzoz', tr: 'Duvar açıklığından genel egzoz', en: 'General exhaust through a wall opening', hedef: [['axial-industrial-fans', 'atex0']] },
  { id: 'catidan-egzoz', tr: 'Çatıdan egzoz', en: 'Exhaust through the roof', hedef: [['roof-fans', 'radon0']] },
  { id: 'karistirma', tr: 'Büyük hacimde hava karıştırma', en: 'Air mixing in large spaces', hedef: [['industrial-ceiling-fans', null]] },
  { id: 'radon', tr: 'Radon tahliyesi', en: 'Radon extraction', hedef: [['duct-fans', 'radon'], ['roof-fans', 'radon']] },
  {
    id: 'sessiz',
    tr: 'Sessiz çalışması gereken yer',
    en: 'Where it must run quietly',
    hedef: [['duct-fans', 'seri:vortice-lineo-quiet']],
  },
  { id: 'yuksek-basinc', tr: 'Yüksek basınç, uzun kanal hattı', en: 'High pressure, long duct runs', hedef: [['centrifugal-fans', null]] },
  { id: 'baca', tr: 'Şömine ve baca çekişi', en: 'Fireplace and chimney draught', hedef: [['chimney-fans', null]] },
  { id: 'taze-igk', tr: 'Havalandırırken ısıyı geri kazanmak', en: 'Recovering heat while ventilating', hedef: [['ducted-central-hrv', null]] },
  { id: 'daire-igk', tr: 'Dairede ısı geri kazanımlı havalandırma', en: 'Heat-recovery ventilation for an apartment', hedef: [['single-room-hrv', null]] },
  { id: 'siginak', tr: 'Sığınak havalandırması', en: 'Shelter ventilation', hedef: [['shelter-ventilation', null]] },
  {
    id: 'hava-perdesi',
    tr: 'Kapı girişinde ısı kaybı',
    en: 'Heat loss at entrances',
    hedef: [['electric-heated-air-curtains', null], ['unheated-air-curtains', null]],
  },
  { id: 'kanal-isitma', tr: 'Kanalda havayı ısıtma', en: 'Heating air in the duct', hedef: [['electric-duct-heaters', null], ['water-coil-duct-heaters', null]] },
  { id: 'nem-alma', tr: 'Nem alma', en: 'Dehumidifying', hedef: [['dehumidifiers', null]] },
  { id: 'hiz-kontrol', tr: 'Fan devrini kontrol etmek', en: 'Controlling fan speed', hedef: [['frequency-converters', null], ['speed-controllers', null]] },
]

/** Prototip `V2.sorunlar` (sayfada çizilmeyen iş kimliği paket kurulurken süzülür). */
export const BULUCU_SORUNLARI: readonly BulucuSorunu[] = [
  { id: 'nem', tr: 'Nem ve küf', en: 'Humidity and mould', isler: ['banyo', 'nem-alma'] },
  { id: 'koku', tr: 'Koku ve kirli hava', en: 'Odour and stale air', isler: ['ev-havalandirma', 'ofis-havalandirma', 'duvardan-egzoz', 'catidan-egzoz'] },
  { id: 'havasiz', tr: 'Havasız ortam', en: 'Stuffy rooms', isler: ['ev-havalandirma', 'ofis-havalandirma', 'santral-ici', 'taze-igk'] },
  { id: 'sicak', tr: 'Aşırı sıcak', en: 'Overheating', isler: ['duvardan-egzoz', 'catidan-egzoz', 'karistirma'] },
  { id: 'duman', tr: 'Yangında duman', en: 'Smoke in a fire', isler: ['duman'] },
  { id: 'kimyasal', tr: 'Kimyasal buhar', en: 'Chemical vapours', isler: ['laboratuvar'] },
  { id: 'radon', tr: 'Radon', en: 'Radon', isler: ['radon'] },
  { id: 'kapi', tr: 'Kapı girişinde ısı kaybı', en: 'Heat loss at entrances', isler: ['hava-perdesi'] },
  { id: 'isi-kaybi', tr: 'Havalandırmada ısı kaybı', en: 'Heat lost through ventilation', isler: ['taze-igk'] },
]

/** Bulucunun düzenleme verisi: bugün taslak sabitleri, katalog verisi gelince DB okuması (`GrupYukleyicileri.bulucuVerisi`). */
export interface GrupBulucuVerisi {
  isler: readonly BulucuIsi[]
  sorunlar: readonly BulucuSorunu[]
  kosullar: Readonly<Record<string, TurKosulu>>
}

export const TASLAK_BULUCU_VERISI: GrupBulucuVerisi = { isler: BULUCU_ISLERI, sorunlar: BULUCU_SORUNLARI, kosullar: TUR_KOSULLARI }

/** Hızlı seçim şeridinde olmayan işler (prototip: kaynakta bulunmayan iki satır). */
export const HIZLI_DISI = ['kanal-isitma', 'nem-alma'] as const

/**
 * "Biliyorsanız ekleyin" teknik tercih çipleri ve BEKLEDİKLERİ veri alanı (URN-258, GR-37/38; prototip `V2.teknik`, sıra aynı).
 * `alan`: çipin beklediği veri alanı; modelde okunuyorsa çip gerçek soru olur (seçenek ve sayım veriden). Hiçbir modelde okunmuyorsa
 * (`ALAN_ISE_YER_TUTUCU` çipleri) çip yer ve metniyle çizilir ama seçenek ve sayım taşımaz: sonucu DEĞİŞTİRMEZ, sahte sayı ve sahte
 * süzme yok; alan dolunca kendiliğinden gerçek soruya döner. `taslak`: prototipte TASLAK işaretli (görünür işaret yoktur).
 */
export interface CipVeriAlani {
  alan: string
  taslak: boolean
}

export const CIP_VERI_ALANLARI = {
  faz: { alan: 'katalog_model.teknik.phase (1 | 3)', taslak: false },
  motor: { alan: 'katalog_model.teknik.motor_type (EC | AC)', taslak: false },
  cap: { alan: 'katalog_model.teknik.diameter_mm', taslak: false },
  ses: { alan: 'katalog_model.teknik.noise_lpa_3m_db, yoksa noise_level_db_a (≤40 | 41-50 | >50)', taslak: false },
  kontrol: { alan: 'katalog_model.teknik.has_humidistat | has_timer', taslak: false },
  atex: { alan: 'katalog_model.teknik.atex_zone | atex_marking | seri adı', taslak: false },
  kimya: { alan: 'tür kodu acid-resistant-fans', taslak: false },
  sicak: { alan: 'katalog_model.teknik.max_operating_temperature_c | max_ambient_temp_c (≥60 °C)', taslak: false },
  isitici: { alan: 'tür kodu electric-heated-air-curtains | unheated-air-curtains', taslak: false },
  cihaz: { alan: 'tür kodu frequency-converters | speed-controllers', taslak: false },
  ip: { alan: 'katalog_model.teknik.ip_rating (IP55+ dış ortam)', taslak: false },
} as const satisfies Record<string, CipVeriAlani>

/** Çip kimlikleri, prototip sırasıyla. */
export const CIP_SIRASI = ['faz', 'motor', 'cap', 'ses', 'kontrol', 'atex', 'kimya', 'sicak', 'isitici', 'cihaz', 'ip'] as const
export type CipKimligi = (typeof CIP_SIRASI)[number]

/** Tek model verisi okunabiliyorsa alan "var" sayılır; hiçbir modelde okunmuyorsa çip yer tutucu çizilir (bkz. yukarı). */
/**
 * Gruba göre çizilmeyen "Biliyorsanız ekleyin" çipleri (GR-37). Şu an boş: 24 Aralık'taki prototip ticari fan kümesinde "kontrol" yoktu (#3632 onu dışlamıştı);
 * 29 Aralık prototipi (C:/tmp/ops653/site/vitrin, ticari grup) "+ kontrol" çipini de çiziyor, yedi çip (URN-445, OPS: prototip esas). Mekanizma, ileride bir grubun
 * prototipte çipi olmazsa diye durur.
 */
export const GRUP_CIP_DISI: Readonly<Record<string, readonly CipKimligi[]>> = {}

export const ALAN_ISE_YER_TUTUCU: readonly CipKimligi[] = ['faz', 'ses', 'sicak']

/** "Bir ihtiyacım var" sırası (prototip `kosul.sorular.amac`). */
export const AMAC_SIRASI: readonly Amac[] = ['egzoz', 'taze', 'nem', 'duman', 'isi', 'perde', 'dolasim']
