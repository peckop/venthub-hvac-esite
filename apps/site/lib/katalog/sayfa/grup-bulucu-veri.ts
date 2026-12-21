/**
 * Ürün bulucu ve "Hangi tür nerede kullanılır?" tablosunun düzenleme verisi (URN-258, şartname GR-31..41, 54..56).
 *
 * Kaynak: prototip `_kart/katalog.js` v=s115 (`kosul` tür koşulu `K`, bulucu v2 `isler` ve `sorunlar`), TASLAK. Katalogda (`katalog_*`
 * tabloları) bulucu işi, sorun, ortam, montaj ve amaç alanı YOKTUR; katalog verisi gelince bu dosya DB okumasıyla değişir
 * (`GrupYukleyicileri.bulucuVerisi`), tüketici kod değişmez. Prototipte TASLAK olan öğe aynen taşınır, bu dosyada uydurma satır yoktur.
 *
 * Tür eşlemesi kategori KODUYLA yapılır (`katalog_kategori.kod`); koşulu olmayan ya da sayfada bulunmayan tür atılır.
 * Eşlenemeyen öğeler (rapor): `alan` hedefi (uygulama alanı verisi bu dilimde yok: "Ev ve daire havalandırması", "Ofis ve mağaza
 * havalandırması"), seri ya da seri grubu ön süzgeçli işler ("Davlumbaz egzoz fanı": kul 'a', "Sessiz çalışması gereken yer": seri
 * slug'ı; prototip seri adresleri gerçek katalog adreslerinden farklı olabilir, uydurma eşleme yapılmaz) ve model alanı olmayan
 * teknik tercihler (besleme, ses, sıcaklık, kontrol; `GrupModeli` bu alanları taşımıyor).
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

/** Model düzeyinde ön süzgeç: `atex` ATEX'li, `atex0` ATEX'siz, `radon` radon serisi, `radon0` radon dışı. Boş: türün bütün modelleri. */
export type OnSuzgec = 'atex' | 'atex0' | 'radon' | 'radon0' | null

export interface BulucuIsi {
  id: string
  tr: string
  en: string
  /** [tür kodu, ön süzgeç]; modeller bu türlerin (ön süzgeçten geçen) modelleridir. */
  hedef: readonly (readonly [string, OnSuzgec])[]
}

export interface BulucuSorunu {
  id: string
  tr: string
  en: string
  isler: readonly string[]
}

/** Prototip `V2.isler`, eşlenebilen satırlar (üstteki rapor notuna bakın). Sıra prototipteki sıradır. */
export const BULUCU_ISLERI: readonly BulucuIsi[] = [
  { id: 'laboratuvar', tr: 'Laboratuvar, kimya, asit buharı', en: 'Laboratory, chemicals, acid fumes', hedef: [['acid-resistant-fans', null]] },
  {
    id: 'atex',
    tr: 'Patlayıcı ortam (ATEX)',
    en: 'Explosive atmosphere (ATEX)',
    hedef: [['axial-industrial-fans', 'atex'], ['centrifugal-fans', 'atex'], ['acid-resistant-fans', 'atex'], ['atex-fans', null]],
  },
  { id: 'duman', tr: 'Yangında duman tahliyesi', en: 'Smoke extraction in a fire', hedef: [['smoke-exhaust-fans', null]] },
  { id: 'banyo', tr: 'Banyo ve WC', en: 'Bathroom and WC', hedef: [['bathroom-toilet-fans', null]] },
  { id: 'santral-ici', tr: 'Klima santrali ya da plenum içi', en: 'Inside an air handling unit or plenum', hedef: [['plug-fans', null]] },
  { id: 'duvardan-egzoz', tr: 'Duvar açıklığından genel egzoz', en: 'General exhaust through a wall opening', hedef: [['axial-industrial-fans', 'atex0']] },
  { id: 'catidan-egzoz', tr: 'Çatıdan egzoz', en: 'Exhaust through the roof', hedef: [['roof-fans', 'radon0']] },
  { id: 'karistirma', tr: 'Büyük hacimde hava karıştırma', en: 'Air mixing in large spaces', hedef: [['industrial-ceiling-fans', null]] },
  { id: 'radon', tr: 'Radon tahliyesi', en: 'Radon extraction', hedef: [['duct-fans', 'radon'], ['roof-fans', 'radon']] },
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

/** Prototip `V2.sorunlar`; `isler` yalnız eşlenebilen iş kimliklerini tutar (eşlenemeyen iş çıkarıldı). */
export const BULUCU_SORUNLARI: readonly BulucuSorunu[] = [
  { id: 'nem', tr: 'Nem ve küf', en: 'Humidity and mould', isler: ['banyo', 'nem-alma'] },
  { id: 'koku', tr: 'Koku ve kirli hava', en: 'Odour and stale air', isler: ['duvardan-egzoz', 'catidan-egzoz'] },
  { id: 'havasiz', tr: 'Havasız ortam', en: 'Stuffy rooms', isler: ['santral-ici', 'taze-igk'] },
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

/** "Bir ihtiyacım var" sırası (prototip `kosul.sorular.amac`). */
export const AMAC_SIRASI: readonly Amac[] = ['egzoz', 'taze', 'nem', 'duman', 'isi', 'perde', 'dolasim']
