import type { MegaMenuGrup } from '../ds/shell/MegaMenu'

/**
 * Vitrin bandının VARSAYILAN menüsü (TSR-105 Dalga 1): prototipin (katalog.js kabuk + SiteHaritasi `bolumler`) sırası ve
 * adları, SÖZLÜK ANAHTARLARIYLA. Burada düz Türkçe yoktur; her ad bir sözlük anahtarıdır, çevirisi sunucuda
 * `bantMetniDilden` (dilden-metin.ts) ile alınıp `bant.metin` olarak verilir. Bu modül i18n'e DOKUNMAZ: istemci
 * bileşenleri de içe alır (sozluk-sizma kapısı). Ürün grupları `vitrinAyariParametreden` ile bağlanır. Adresler
 * `bant.adresler` ile kimliğe göre verilir (rota tablosundan, `dilden-metin.ts`); adresi olmayan kimlik ÇİZİLMEZ (ölü
 * bağlantı yok, adres uydurulmaz: karar 118).
 *
 * Satış kipi satırları (garanti, teslimat, iade, mesafeli satış, ön bilgilendirme) YALNIZ satış kipindedir; bu sürüme girmez.
 */

/** Adreslenebilir yerlerin kimlikleri (adres `bant.adresler` ile verilir). */
export type BantKimligi =
  | 'anasayfa'
  | 'urunler'
  | 'uygulama-alanlari'
  | 'markalar'
  | 'nasil-teklif'
  | 'bilgi-merkezi'
  | 'hesapla'
  | 'belgeler'
  | 'soru'
  | 'sss'
  | 'hakkimizda'
  | 'iletisim'
  | 'kvkk'
  | 'gizlilik'
  | 'cerez'
  | 'kullanim'
  | 'hesap'
  | 'teklif'
  /** Arama sayfası (`?q=`). Verilmezse başlıkta arama çizilmez. */
  | 'arama'
  | 'site-haritasi'

export interface BantBaglantisi {
  kimlik: BantKimligi
  /** Sözlük anahtarı. */
  anahtar: string
  /** Satır açıklamasının sözlük anahtarı (tam ekran menü, geniş ekran). */
  altAnahtar?: string
}

/** Header ikinci katı, solda: "Ürünler ⌄" yanındaki doğrudan bağlantılar. */
export const IKINCI_SIRA: readonly BantBaglantisi[] = [
  { kimlik: 'uygulama-alanlari', anahtar: 'ds.uygulama-alanlari' },
  { kimlik: 'markalar', anahtar: 'f.markalar' },
  { kimlik: 'nasil-teklif', anahtar: 'f.nasil' },
]

/** Header ikinci katı, sağda (simge + ad). Telefon ve WhatsApp iletişim verisiyle (`bant.iletisim`) eklenir. */
export const IKINCI_SAG: readonly BantBaglantisi[] = [
  { kimlik: 'bilgi-merkezi', anahtar: 'ds.rehberler' },
  { kimlik: 'hesapla', anahtar: 't.hesapla' },
  { kimlik: 'belgeler', anahtar: 'ds.belgeler' },
]

export interface BantSutunu {
  baslik: string
  baglantilar: readonly BantBaglantisi[]
}

/** Alt bilgi sütunları: SiteHaritasi `bolumler` ile aynı anahtarlar (keşfet, kurumsal) ve Destek. */
export const ALT_SUTUNLAR: readonly BantSutunu[] = [
  {
    baslik: 'f.urunler',
    baglantilar: [
      { kimlik: 'urunler', anahtar: 'tx.e_agac' },
      { kimlik: 'uygulama-alanlari', anahtar: 'ds.uygulama-alanlari' },
      { kimlik: 'markalar', anahtar: 'f.markalar' },
    ],
  },
  {
    baslik: 'ds.kaynaklar',
    baglantilar: [
      { kimlik: 'bilgi-merkezi', anahtar: 'ds.rehberler' },
      { kimlik: 'hesapla', anahtar: 't.hesapla' },
      { kimlik: 'belgeler', anahtar: 'ds.belgeler' },
    ],
  },
  {
    baslik: 'f.destek',
    baglantilar: [
      { kimlik: 'soru', anahtar: 'f.soru' },
      { kimlik: 'sss', anahtar: 'f.sss' },
      { kimlik: 'nasil-teklif', anahtar: 'f.nasil' },
    ],
  },
  {
    baslik: 'f.sirket',
    baglantilar: [
      { kimlik: 'hakkimizda', anahtar: 'f.hak' },
      { kimlik: 'iletisim', anahtar: 'f.iletisim' },
      { kimlik: 'site-haritasi', anahtar: 'f.harita' },
    ],
  },
]

/** Yasal bağlantılar (alt bilgi alt satırı; mobilde tam ekran menüde). Çerez tercihleri ayrı tetikleyicidir. */
export const YASAL: readonly BantBaglantisi[] = [
  { kimlik: 'kvkk', anahtar: 'f.kvkk' },
  { kimlik: 'gizlilik', anahtar: 'f.gizlilik' },
  { kimlik: 'cerez', anahtar: 'f.cerez' },
  { kimlik: 'kullanim', anahtar: 'f.kullanim' },
]

/**
 * Tam ekran menü (☰): site gezintisi, prototipin sırası ve açıklamalarıyla (DS SiteShell `baglantilar`). Prototipteki
 * "Teklif listesi" satırı arkasında işleyen veri olmadığı için yok. "Ürünler" satırı yoktur: ürün grupları menünün kendi
 * sütunu, telefonda ürün kökü "Kategoriler" alt tabakasındadır; yalnız grup verisi yokken `site-ust-bant` kökü ekler.
 */
export const TAM_MENU: readonly BantBaglantisi[] = [
  { kimlik: 'uygulama-alanlari', anahtar: 'ds.uygulama-alanlari', altAnahtar: 'ds.ua-liste-alt' },
  { kimlik: 'markalar', anahtar: 'f.markalar', altAnahtar: 'js.Marka sayfaları ve ürünleri' },
  { kimlik: 'bilgi-merkezi', anahtar: 'ds.rehberler', altAnahtar: 'ds.rehberler-alt' },
  { kimlik: 'hesapla', anahtar: 't.hesapla', altAnahtar: 'ds.hesapla-alt-kisa' },
  { kimlik: 'belgeler', anahtar: 'ds.belgeler', altAnahtar: 'ds.belgeler-alt' },
  { kimlik: 'iletisim', anahtar: 'f.iletisim', altAnahtar: 'js.Teknik soru ve teklif talebi' },
  { kimlik: 'hakkimizda', anahtar: 'f.hak', altAnahtar: 'js.VentHub ve bu site hakkında' },
]

/** Bant bileşenlerinin kendi okuduğu anahtarlar; kaynak: ds/shell ve ds/navigation `M('...')` çağrıları. */
const DS_ANAHTARLARI = [
  // "Kategoriler" alt tabakası (ds/navigation `MobileTree` panel, ds/surface `Panel`).
  'ds.kategoriler', 'ds.tum-ad', 'ds.buradasiniz', 't.kapat',
  // "Bize ulaşın" ve "Teklif listeniz" panelleri.
  't.sepetiniz', 't.teklif-listeniz', 'ds.liste-kaldirildi', 'ds.liste-saklandi', 'ds.liste-bosaltildi', 'ds.talep-tekrarlandi', 'ds.liste-hepsi-saklandi', 'tx.e_adSoyadN', 'tx.e_epostaKN', 'ds.teklif-sehir', 'qp.kvkk', 'qp.adimlar', 'ds.n-urun-n-adet', 'tf.eksik-liste', 'tf.gonder', 'ds.teklif-geri', 't.sayfaya-don', 'qp.bilgi-not', 'ds.teklif-eposta-hata', 'tx.e_telefonN', 'ds.teklif-istege-bagli', 'ds.teklif-ek-bilgiler', 'ds.proje-adi', 't.not', 'ds.proje-not-yer', 'tx.e_kvkkLink', 'tx.e_kvkkSon', 'tx.e_alindi', 'tx.e_talepNoUN', 'ds.teklif-alindi-eposta', 'ds.teklif-alindi-1-ne', 't.siparisi-tamamla', 't.talebi-tamamla', 'ds.liste-ara-toplam', 'ds.liste-fiyatsiz-not', 'ds.teklif-geri-al', 'ds.proje-genel', 'ds.proje-yeni', 'ds.proje-ekle', 'ds.liste-bosalt-soru', 'ds.liste-sakla-bosalt', 'ds.liste-bosalt', 't.vazgec', 'ds.liste-baglanti-kopyalandi', 'ds.liste-paylas', 'ds.liste-tumunu-kaldir', 't.sepetiniz-bos-fiyati-gorunen-urunleri-model-kart', 't.listeniz-bos-model-kartlarindaki-teklif-listesin', 'ds.liste-sonraya-sakla', 't.sepetten-cikar', 't.listeden-cikar', 'ds.teklif-adet-et', 'ds.birlikte', 'qp.birlikte-alt', 'ds.liste-saklananlar', 'ds.liste-sepete-al', 'ds.liste-listeye-al', 'ds.liste-saklanandan-sil', 'ds.talep-son', 'ds.talep-ozet', 'ds.talep-ihtiyac', 'ds.talep-tekrar', 'ds.ulas-whatsapp', 'ds.beni-arayin', 'ds.beni-arayin-alt', 'ds.ulas-eposta', 'ds.ulas-teklif', 'ds.ulas-teklif-alt', 'ds.ulas-destek', 'ds.ulas-destek-alt', 'ds.ulas-alt', 'pnl.kirli', 'pnl.kirli-kapat', 'pnl.kirli-kal', 'js.Teklif listesi', 'js.Seçtiğiniz modeller tek listede',
  'ds.duyuru', 'ds.duyuru-teklif', 't.duyuruyu-kapat',
  'ds.arama-ornek-1', 'ds.arama-ornek-2', 'ds.arama-ornek-3', 'ds.arama-en-az-2', 't.geri-2', 't.urun-gruplari-2',
  'ds.belgeler', 'ds.geri','f.urunler', 't.ara-2', 't.giris-yap', 't.hesabim-2', 't.iletisim', 't.menu-2', 't.sepet', 't.teklif',
  'tx.aramaIpucu', 'tx.e_anasayfa', 'ds.mega-kisa-yol', 'ds.n-model', 'ds.n-model-1', 'ds.n-tur-model', 'ds.son-baktiklariniz', 't.temizle',
  't.tumunu-gor', 'ds.filtrele-n', 'ds.tab-menu', 'js.Ana sayfa', 'tx.e_urunler', 't.hesapla', 'tx.teklif', 't.yardim',
  'ds.tab-hesap', 'ds.tab-iletisim', 'ds.ulas-baslik', 'ds.ulas-kanallar', 'js.Dil', 'js.Kapat', 'js.Teklif iste',
  'ds.arama-ph', 'ds.arama-ph-kisa', 'ds.sesle', 'ds.sesle-izin', 'ds.sesle-duyulmadi', 'ds.sesle-yok',
  'ds.tara', 'ds.tara-bul', 'ds.tara-elle', 'ds.tara-foto', 'ds.tara-foto-yok', 'ds.tara-not', 'ds.tara-yok',
  'ds.kisa-kodla-ara', 'ds.mega-kod-alt', 'ds.kisa-uygun-urun', 'ds.mega-hesap-alt', 'ds.kisa-alanlar', 'ds.mega-alan-alt',
  'f.aciklamaS', 'f.aciklamaT', 'f.iletisim', 'ss.basa-don',
  'js.ÜRÜN GRUPLARI','js.MENÜ', 'js.SİTE GEZİNTİSİ', 'ds.yasal', 'ds.telefonla-ara', 'f.telif', 'f.dil', 'f.cerezTercih',
] as const

/** Bandın ihtiyaç duyduğu TÜM sözlük anahtarları (tekrarsız, sıralı). Sunucu bu listeyle `bant.metin` üretir. */
export const BANT_ANAHTARLARI: readonly string[] = [
  ...new Set<string>([
    ...DS_ANAHTARLARI,
    ...IKINCI_SIRA.map((b) => b.anahtar),
    ...IKINCI_SAG.map((b) => b.anahtar),
    ...ALT_SUTUNLAR.flatMap((s) => [s.baslik, ...s.baglantilar.map((b) => b.anahtar)]),
    ...YASAL.map((b) => b.anahtar),
    ...TAM_MENU.flatMap((b) => (b.altAnahtar ? [b.anahtar, b.altAnahtar] : [b.anahtar])),
  ]),
].sort()

/** Vitrin bandının ayarı; `SiteShell` `bant` prop'u. Tamamı sunucudan istemciye geçebilen (serileştirilebilir) veridir. */
export interface BantAyari {
  /** `bantMetniDilden(dil)` çıktısı. Eksik anahtar DS bileşeninde `⟦anahtar⟧` çizilir. */
  metin: Record<string, string>
  dil: 'TR' | 'EN'
  adresler?: Partial<Record<BantKimligi, string>>
  /** Logo dosyaları (DS varlığı; elle çizilmez, Design K23). */
  logoAcik?: string
  logoKoyu?: string
  logoIsaret?: string
  /** Simge dosyalarının kök yolu (`ui/...` eklenir). Verilmezse ikinci kat simgesiz çizilir. */
  ikonKok?: string
  /** `ikonKok` yoksa hazır simge adresleri (dosya adı → adres); sunucu tarafında `bant-simge.ts`ten gelir. */
  simgeler?: Readonly<Record<string, string>>
  /** Ürün grupları (`menuGruplariYukle`). Boşsa "Ürünler ⌄" yerine "Ürünler" düz bağlantısı çizilir (MegaMenu). */
  urunGruplari?: MegaMenuGrup[]
  iletisim?: { tel?: string; whatsapp?: string; eposta?: string }
  /** Başlığın üstündeki tek satır duyuru; metin yoksa çizilmez. */
  duyuru?: { metin: string }
  kip?: 'teklif' | 'satis'
  sayac?: number
  /** Alt bilgide ve mobil menüde "Çerez tercihleri" tetikleyicisi (sayfada `CerezBandi` varsa). */
  cerezTercihi?: boolean
}

/** Kimliğin adresi; verilmediyse `undefined` (adres uydurulmaz). */
export function bantAdresi(bant: BantAyari, kimlik: BantKimligi): string | undefined {
  return bant.adresler?.[kimlik]
}

/** Yalnız adresi olan bağlantılar (ad + adres); adresi olmayan çizilmez. */
export function bantBaglantilari(
  bant: BantAyari,
  liste: readonly BantBaglantisi[],
): { kimlik: BantKimligi; ad: string; href: string; alt?: string }[] {
  return liste.flatMap((b) => {
    const href = bantAdresi(bant, b.kimlik)
    if (href === undefined) return []
    const alt = b.altAnahtar ? { alt: bantMetni(bant, b.altAnahtar) } : {}
    return [{ kimlik: b.kimlik, ad: bantMetni(bant, b.anahtar), href, ...alt }]
  })
}

/** Anahtarın çevirisi; yoksa anahtarın kendisi (kabukMetni ile aynı davranış: eksik çeviri görünür). */
export function bantMetni(bant: BantAyari, anahtar: string): string {
  const deger = bant.metin[anahtar]
  return deger && deger.trim() !== '' ? deger : anahtar
}
