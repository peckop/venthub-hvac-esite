import type { MegaMenuGrup } from '../ds/shell/MegaMenu'
import { KIYAS_PANELI_ANAHTARLARI } from './kiyas-paneli-metin'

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
  /** Hesapla "Oda için fan" aracı (TSR-331, HS3-23): "Uygun ürünü bul" kısa yolu araca gider; menüdeki genel "Hesapla" girişe gider. */
  | 'hesapla-fan'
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
  /** Karşılaştır sayfası: yalnız telefon alt çubuğunda "Ürünler" sekmesinin işaretlenmesi için (menüde bağlantısı yok). */
  | 'karsilastir'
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
  // KB-19: "Nasıl teklif alınır" ikinci kattan kalktı (prototip kararı 5B, VRP-36 s-52).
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
 * "Teklif listesi" satırı panel açan eylemdir, `site-ust-bant.tsx` ekler. "Ürünler" satırı yoktur: ürün grupları menünün kendi
 * sütunu, telefonda ürün kökü "Kategoriler" alt tabakasındadır; yalnız grup verisi yokken `site-ust-bant` kökü ekler.
 */
export const TAM_MENU_ONCE: readonly BantBaglantisi[] = [
  { kimlik: 'uygulama-alanlari', anahtar: 'ds.uygulama-alanlari', altAnahtar: 'ds.ua-liste-alt' },
  { kimlik: 'markalar', anahtar: 'f.markalar', altAnahtar: 'js.Marka sayfaları ve ürünleri' },
  { kimlik: 'bilgi-merkezi', anahtar: 'ds.rehberler', altAnahtar: 'ds.rehberler-alt' },
  { kimlik: 'hesapla', anahtar: 't.hesapla', altAnahtar: 'ds.hesapla-alt-kisa' },
  { kimlik: 'belgeler', anahtar: 'ds.belgeler', altAnahtar: 'ds.belgeler-alt' },
]

/** KB-37: "Teklif listesi" satırı (panel açan eylem, `site-ust-bant.tsx` ekler) İndirme Merkezi'nden sonra, İletişim'den önce durur. */
export const TAM_MENU_SONRA: readonly BantBaglantisi[] = [
  { kimlik: 'iletisim', anahtar: 'f.iletisim', altAnahtar: 'js.Teknik soru ve teklif talebi' },
  { kimlik: 'hakkimizda', anahtar: 'f.hak', altAnahtar: 'js.VentHub ve bu site hakkında' },
]

/** Tam ekran menünün bağlantı satırları (Teklif listesi hariç, yukarıdaki iki parça). */
export const TAM_MENU: readonly BantBaglantisi[] = [...TAM_MENU_ONCE, ...TAM_MENU_SONRA]

/** Bant bileşenlerinin kendi okuduğu anahtarlar; kaynak: ds/shell ve ds/navigation `M('...')` çağrıları. */
/** Teklif panelinin "Nasıl çalışır" üç adımı: prototip metni (TSR-198 TL-32). `ds.nasil-*-ne` prototipte yoktur, kullanılmaz. */
export const NASIL_ADIM_ANAHTARLARI = [
  't.model-kartindaki-teklif-listesine-ekle-ile-ihtiy',
  't.listede-adet-ve-not-girin-proje-bilgisini-ekleyi',
  't.sitede-fiyat-gosterilmez-teklif-gonderdiginiz-li',
] as const

const DS_ANAHTARLARI = [
  // "Kategoriler" alt tabakası (ds/navigation `MobileTree` panel, ds/surface `Panel`).
  'ds.kategoriler', 'ds.tum-ad', 'ds.buradasiniz', 't.kapat',
  // "Bize ulaşın" ve "Teklif listeniz" panelleri.
  'ds.ulas-baslik', 'ds.ulas-alt', 'ds.ulas-whatsapp', 'ds.ulas-eposta', 'ds.ulas-teklif', 'ds.ulas-teklif-alt', 'ds.ulas-destek', 'ds.ulas-destek-alt', 'ds.beni-arayin', 'ds.beni-arayin-alt', 'js.Teklif listesi', 'js.Seçtiğiniz modeller tek listede', 't.sayfaya-don', 't.teklif-listeniz', 't.listeniz-bos-model-kartlarindaki-teklif-listesin', 't.sepetiniz', 't.sepetiniz-bos-fiyati-gorunen-urunleri-model-kart',
  'ds.duyuru', 'ds.duyuru-teklif', 'ds.duyuru-teklif-bag', 't.duyuruyu-kapat',
  // Alt tepsiler (ds/shell `KiyasTepsisi`, `ListeTepsisi`; kabuk bant-tepsiler.tsx).
  'ds.kiyas-tepsi', 'ds.kiyas-kaldir', 'ds.kiyas-n', 'ds.kiyas-n-kisa', 'ds.kiyas-tumunu', 'ds.kaydir-kiyasla', 'ds.kiyas-model-ekle',
  'ds.liste-devam-alt', 'ds.sepet-devam-alt', 'ds.liste-ac', 't.sepete-git-2',
  'ds.arama-ornek-1', 'ds.arama-ornek-2', 'ds.arama-ornek-3', 'ds.arama-ornek-kisa-1', 'ds.arama-ornek-kisa-2', 'ds.arama-ornek-kisa-3', 'ds.arama-en-az-2', 't.modeller', 't.seriler', 't.markalar', 'ds.urun-turleri', 'ds.arama-sayfalar', 't.sss', 'ds.arama-tum', 'ds.arama-bunu-mu', 'ds.arama-gevsek', 't.belgeler', 'ds.belge-katalog', 'ds.arama-dogrudan-git', 'ds.arama-son', 'ds.arama-yeri', 'ds.arama-yok-baslik', 'ds.arama-yok-gruplar', 'ds.arama-yok-teklif', 'ds.arama-yok-yazim', 't.son-baktiklariniz', 't.teklif-iste', 't.geri-2', 't.urun-gruplari-2',
  'ds.belgeler', 'ds.geri','f.urunler', 't.ara-2', 't.giris-yap', 't.hesabim-2', 't.iletisim', 't.menu-2', 't.sepet', 't.teklif',
  'tx.aramaIpucu', 'tx.e_anasayfa', 'ds.mega-kisa-yol', 'ds.n-model', 'ds.n-model-1', 'ds.n-tur-model', 'ds.son-baktiklariniz', 't.temizle',
  't.tumunu-gor', 'ds.filtrele-n', 'ds.tab-menu', 'js.Ana sayfa', 'tx.e_urunler', 't.hesapla', 'tx.teklif', 't.yardim',
  'ds.tab-hesap', 'ds.tab-iletisim', 'ds.ulas-baslik', 'ds.ulas-kanallar', 'js.Dil', 'js.Kapat', 'js.Teklif iste',
  'ds.arama-ph', 'ds.arama-ph-kisa', 'ds.sesle', 'ds.sesle-izin', 'ds.sesle-duyulmadi', 'ds.sesle-yok',
  'ds.tara', 'ds.tara-bul', 'ds.tara-elle', 'ds.tara-foto', 'ds.tara-foto-yok', 'ds.tara-not', 'ds.tara-yok',
  'ds.kisa-kodla-ara', 'ds.mega-kod-alt', 'ds.kisa-uygun-urun', 'ds.mega-hesap-alt', 'ds.kisa-alanlar', 'ds.mega-alan-alt',
  'f.aciklamaS', 'f.aciklamaT', 'f.iletisim', 'ss.basa-don', 'js.Telefon', 'js.E-posta',
  // Dolu "Teklif listeniz" paneli (ds/shell `QuotePanel` ve içindeki `Panel`, `QuantityStepper`, `TextField`, `bicim`).
  'ds.kdv-n', 'ds.liste-ara-toplam', 'ds.liste-baglanti-kopyalandi', 'ds.liste-bosalt', 'ds.liste-bosalt-soru', 'ds.liste-bosaltildi', 'ds.liste-fiyatsiz-not', 'ds.liste-hepsi-saklandi', 'ds.liste-kaldirildi', 'ds.liste-listeye-al', 'ds.liste-paylas', 'ds.liste-sakla-bosalt', 'ds.liste-saklanandan-sil', 'ds.liste-saklananlar', 'ds.liste-saklandi', 'ds.liste-sepete-al', 'ds.liste-sonraya-sakla', 'ds.liste-tumunu-kaldir', 'ds.n-urun-n-adet',
  'ds.birlikte', 'ds.proje-adi', 'ds.proje-ekle', 'ds.proje-genel', 'ds.proje-not-yer', 'ds.proje-yeni', 'ds.talep-durum-alindi', 'ds.talep-durum-gonderildi', 'ds.talep-durum-hazirlaniyor', 'ds.talep-ihtiyac', 'ds.talep-ozet', 'ds.talep-son', 'ds.talep-tekrar', 'ds.talep-tekrarlandi',
  'ds.teklif-adet-et', 'ds.teklif-alindi-1-ne', 'ds.teklif-alindi-eposta', 'ds.teklif-ek-bilgiler', 'ds.teklif-eposta-hata', 'ds.teklif-geri', 'ds.teklif-geri-al', 'ds.teklif-istege-bagli', 'ds.teklif-sehir',
  'pf.kdv-dahil', 'pnl.kirli', 'pnl.kirli-kal', 'pnl.kirli-kapat', 'qp.adim-alindi', 'qp.adim-bilgi', 'qp.adim-liste', 'qp.adimlar', 'qp.bilgi-not', 'qp.birlikte-alt', 'qp.kvkk', 'qr.listeye-ekle', 'tf.eksik-liste', 'tf.gonder',
  't.adedi-artir', 't.adedi-azalt', 't.listeden-cikar', 't.not', 't.sepete-ekle', 't.sepetten-cikar', 't.siparisi-tamamla', 't.talebi-tamamla', 't.vazgec',
  'tx.e_adSoyadN', 'tx.e_alindi', 'tx.e_epostaKN', 'tx.e_kvkkLink', 'tx.e_kvkkSon', 'tx.e_talepNoUN', 'tx.e_telefonN',
  // Belge penceresi (kabuk belge-pencere.tsx, TSR-156); kapat düğmesi adı `t.kapat` zaten listede.
  'ds.belge-indir',
  // Geri arama paneli (kabuk geri-arama.tsx, TSR-155).
  'ds.geri-arama-not', 'ds.geri-arama-zaman', 'ds.geri-arama-simdi', 'ds.geri-arama-ogleden-sonra', 'ds.geri-arama-yarin', 'ds.teklif-telefon-ph', 'ds.teklif-telefon-hata', 'geriarama.kapali',
  // Teklif listesi panelinin "Nasıl çalışır" bloğu ve gönderim kapalı uyarısı (STS-51, TSR-198 TL-32/TL-45).
  't.nasil-calisir', ...NASIL_ADIM_ANAHTARLARI, 'teklifIste.hata-kapali', 'teklifIste.gonderiliyor',
  // Telefon alt satın alma çubuğu (ds/product `MobileBuyBar`: ana düğme, adet, "Model seçin" paneli; URN-288). Kaynak: `MobileBuyBar` ve
  // `QuoteRequestButton` `M('...')` çağrıları; çubuğu kabuk çizer, metni bu listeden alır (sayfa alt kümesinden DEĞİL).
  't.adet', 't.model-secin', 't.teklif-listesine-ekle', 'ds.teklif-listesinde', 'ds.sepette',
  'js.ÜRÜN GRUPLARI','js.MENÜ','js.SİTE GEZİNTİSİ', 'ds.yasal', 'ds.sosyal', 'ds.yeni-sekme', 'ds.telefonla-ara', 'f.telif', 'f.dil', 'f.cerezTercih',
] as const

/** Bandın ihtiyaç duyduğu TÜM sözlük anahtarları (tekrarsız, sıralı). Sunucu bu listeyle `bant.metin` üretir. */
export const BANT_ANAHTARLARI: readonly string[] = [
  ...new Set<string>([
    ...DS_ANAHTARLARI,
    // Kıyas paneli (URN-327): panel kabukta istemcide açılır, metni kıyas sayfasıyla aynı anahtarlardan `bant.metin`e gelir.
    ...KIYAS_PANELI_ANAHTARLARI,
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
  /** Kiracının sosyal hesap bağlantıları (URN-200, `vitrin_ayari.sosyal`; yalnız https). Boşsa alt bilgide hiçbir şey çizilmez. */
  sosyal?: readonly { k: string; ad: string; href: string }[]
  iletisim?: { tel?: string; whatsapp?: string; eposta?: string }
  /** Başlığın üstündeki tek satır duyuru; metin yoksa çizilmez. `bag` ("Nasıl çalışır") yalnız hedef sayfa varsa verilir. */
  duyuru?: { metin: string; bag?: { ad: string; href: string } }
  kip?: 'teklif' | 'satis'
  sayac?: number
  /** Alt bilgide ve mobil menüde "Çerez tercihleri" tetikleyicisi (sayfada `CerezBandi` varsa). */
  cerezTercihi?: boolean
  /**
   * Oturum çerezinin adı (`sb-<proje>-auth-token`, adres ortamdan türetilir). TARAYICIDA hesap simgesinin baş harfini okumak içindir:
   * vitrin sayfaları statik kalır, sunucu kimlik sormaz. Yoksa (ortam kurulu değil) hesap simgesi hep insan simgesidir. Yetki vermez.
   */
  oturumAnahtari?: string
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
