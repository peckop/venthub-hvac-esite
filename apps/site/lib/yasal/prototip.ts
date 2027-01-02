/**
 * Yasal sayfaların metni (URN-208): prototipin `assets/ornek/yasal-icerik.json` dosyasından BİREBİR (yalnız teklif kipinde
 * çizilen sayfaların kullandığı alanlar). Hukuki metin burada yazılmaz ve birleştirilmez; değişiklik prototipten gelir.
 * `‹alan›` = şirket alanı: `PROTOTIP_DEGERLERI`nde değeri varsa o yazılır, yoksa `PROTOTIP_ALANLARI`ndaki etiketli BOŞLUK
 * çizilir (şirket henüz kurulmadı; değer uydurulmaz).
 */

import { SATICI_EPOSTA } from '@/lib/iletisim/veri'

// OPS-905, OPS-906 onayı 24 Aralık: iade sayfasındaki iki cümle (PROTOTIP_IADE) onaylı metindir; prototipteki `yasal-icerik.json` aynı cümlelere
// çekilir (Tasarım). `‹sellerEmail›` değeri tek sabitten (`SATICI_EPOSTA`) gelir; öteki şirket alanları boş kalır.

/** Paragraf, madde listesi ya da küçük puntolu paragraf. */
export type PrototipBlok = string | readonly string[] | { readonly s: string }

export interface PrototipBolum {
  readonly h?: string
  readonly b: readonly PrototipBlok[]
}

export const PROTOTIP_DEGERLERI: Readonly<Record<string, string>> = {
  "lastUpdated": "2026-08-15",
  "websiteUrl": "venthub.com.tr",
  "sellerEmail": SATICI_EPOSTA
}

/** `[Türkçe, İngilizce]` alan etiketleri. */
export const PROTOTIP_ALANLARI: Readonly<Record<string, readonly [string, string]>> = {
  "sellerTitle": [
    "Ticari unvan",
    "Trade name"
  ],
  "sellerAddress": [
    "Adres",
    "Address"
  ],
  "sellerEmail": [
    "E-posta",
    "E-mail"
  ],
  "sellerPhone": [
    "Telefon",
    "Phone"
  ],
  "mersis": [
    "MERSİS no",
    "MERSİS no."
  ],
  "tradeRegistryNo": [
    "Ticaret sicil no",
    "Trade registry no."
  ],
  "etbisNo": [
    "ETBİS no",
    "ETBİS no."
  ]
}

export const PROTOTIP_KULLANIM: { readonly tr: readonly PrototipBolum[]; readonly enBaslik: readonly string[] } = {
  "tr": [
    {
      "h": "Hizmet Sağlayıcı ve Kabul",
      "b": [
        "www.‹websiteUrl› sitesi ‹sellerTitle› tarafından işletilmektedir. Siteyi kullanarak bu koşulları kabul etmiş sayılırsınız.",
        {
          "s": "Adres: ‹sellerAddress› | E-posta: ‹sellerEmail› | Telefon: ‹sellerPhone›"
        },
        {
          "s": "MERSİS: ‹mersis› | Ticaret Sicil No: ‹tradeRegistryNo› | ETBİS Kayıt No: ‹etbisNo›"
        }
      ]
    },
    {
      "h": "Hizmet Kapsamı",
      "b": [
        "Site üzerinden ürün bilgileri, teknik hesaplama araçları, sipariş işlemleri ve müşteri destek hizmetleri sunulur. Satış işlemleri Mesafeli Satış Sözleşmesi ve Ön Bilgilendirme Formu hükümlerine tabidir."
      ]
    },
    {
      "h": "Üyelik ve Hesap Güvenliği",
      "b": [
        "Üyelik sırasında verdiğiniz bilgilerin doğru ve güncel olmasından siz sorumlusunuz. Hesap parolanızın gizliliğini korumak ve hesabınız üzerinden yapılan işlemlerden sorumlu olmak kullanıcıya aittir. Yetkisiz bir kullanım fark ettiğinizde derhâl ‹sellerEmail› adresine bildiriniz."
      ]
    },
    {
      "h": "Ürün Bilgileri ve Teknik Araçlar",
      "b": [
        "Ürün görselleri tanıtım amaçlıdır; üretici kaynaklı revizyonlar nedeniyle görsel ile teslim edilen ürün arasında renk/detay farkı bulunabilir. Bağlayıcı olan, sipariş özetindeki marka-model-teknik veri bilgisidir.",
        "Site’de sunulan hesaplama araçları (debi, kanal, ısı geri kazanım vb.) **ön boyutlandırma** amaçlıdır; proje hesabı, uygulama uygunluğu ve mevzuata uyum sorumluluğu kullanıcıya/proje müellifine aittir. Kesin hesaplar için bir HVAC mühendisine danışınız."
      ]
    },
    {
      "h": "Fiyat ve Stok",
      "b": [
        "Fiyatlar ve stok bilgileri güncel tutulmaya çalışılır; ancak sistem veya besleme kaynaklı bariz maddi hata hâlinde Satıcı, siparişi iptal ederek tahsil edilmiş bedeli eksiksiz iade etme hakkını saklı tutar. Ayrıntı için Mesafeli Satış Sözleşmesi §5’e bakınız."
      ]
    },
    {
      "h": "Fikri Mülkiyet",
      "b": [
        "Sitedeki tüm içerikler (metin, görsel, tasarım, yazılım, veri tabanı vb.) ‹sellerTitle› veya lisans verenlerine aittir; izinsiz kopyalanamaz, çoğaltılamaz, dağıtılamaz veya türev çalışma üretiminde kullanılamaz. Ürün marka ve model adları ilgili hak sahiplerine aittir."
      ]
    },
    {
      "h": "Yasaklı Kullanım",
      "b": [
        [
          "Hukuka aykırı içerik paylaşımı veya sistem güvenliğini tehlikeye atacak eylemler",
          "Veri kazıma (scraping), otomatik toplu erişim ve yetkisiz otomasyon",
          "Tersine mühendislik, güvenlik önlemlerini aşma girişimleri",
          "Spam, yanıltıcı içerik ve kötüye kullanım"
        ],
        {
          "s": "Bu koşulların ihlali hâlinde Şirket, hesabı geçici olarak askıya alabilir veya kapatabilir ve gerekli hukuki yollara başvurabilir."
        }
      ]
    },
    {
      "h": "Sorumluluk Reddi",
      "b": [
        "Site “olduğu gibi” sunulur; kesintisiz veya hatasız çalışacağı taahhüt edilmez. Dolaylı ve sonuçsal zararlardan ‹sellerTitle› sorumlu tutulamaz. Tüketici mevzuatından doğan haklarınız ile Şirketin kast ve ağır ihmalinden doğan sorumluluğu saklıdır; bu bölüm söz konusu hakları sınırlandıracak şekilde yorumlanamaz."
      ]
    },
    {
      "h": "Kişisel Veriler",
      "b": [
        "Kişisel verilerinizin işlenmesine ilişkin bilgi için KVKK Aydınlatma Metni ve Gizlilik Politikası metinlerimizi inceleyiniz."
      ]
    },
    {
      "h": "Uyuşmazlık Çözümü",
      "b": [
        "Uyuşmazlıklarda Türk hukuku uygulanır. Tüketici sıfatına sahip kullanıcılar, ilan edilen parasal sınırlar çerçevesinde Tüketici Hakem Heyetlerine veya Tüketici Mahkemelerine başvurabilir; diğer hâllerde Satıcının merkezinin bulunduğu yer mahkemeleri ve icra daireleri yetkilidir."
      ]
    },
    {
      "h": "Değişiklikler",
      "b": [
        "Bu koşullar ‹lastUpdated› tarihinde güncellenmiştir. Siteyi kullanmaya devam ederek güncel koşulları kabul etmiş sayılırsınız."
      ]
    }
  ],
  "enBaslik": [
    "Service Provider and Acceptance",
    "Scope of Service",
    "Membership and Account Security",
    "Product Information and Technical Tools",
    "Price and Stock",
    "Intellectual Property",
    "Prohibited Use",
    "Disclaimer",
    "Personal Data",
    "Dispute Resolution",
    "Changes"
  ]
}

export const PROTOTIP_IADE: { readonly tr: readonly PrototipBolum[]; readonly en: readonly PrototipBolum[] } = {
  "tr": [
    {
      "b": [
        "Ürünü teslim aldığınız tarihten itibaren 14 gün içinde cayma hakkınızı kullanabilirsiniz. Ürünü tüm aksesuarlarıyla birlikte iade ediniz; niteliğine, teknik özelliklerine ve kullanma talimatına uygun kullandıysanız, bundan doğan değişiklik ve bozulmalardan sorumlu olmazsınız.",
        "Cayma bildiriminizi sipariş numaranızla birlikte ‹sellerEmail› adresine e-postayla ya da örnek cayma formuyla gönderin; hakkınızı kullanmak için onay beklemeniz gerekmez. Kargo talimatları bildiriminizin ardından paylaşılacaktır."
      ]
    }
  ],
  "en": [
    {
      "b": [
        "You may use your right of withdrawal within 14 days of receiving the product. Please return the product with all its accessories; if you have used it in line with its nature, technical characteristics and instructions for use, you are not liable for changes or deterioration resulting from that use.",
        "Please send your withdrawal notice with your order number by e-mail to ‹sellerEmail›, or using the sample withdrawal form; you do not need to wait for approval to exercise your right. Shipping instructions will be provided after your notice."
      ]
    }
  ]
}

/** Metni henüz olmayan sayfaların başlık yedeği: içeriği olan başlık çizilir, olmayan çizilmez (prototiple aynı). */
export const PROTOTIP_KVKK_BASLIKLARI = {
  "tr": [
    "Veri sorumlusu",
    "İşlenen veriler",
    "İşleme amacı ve hukuki sebep",
    "Aktarım",
    "Saklama süresi",
    "Haklarınız ve başvuru"
  ],
  "en": [
    "Data controller",
    "Data processed",
    "Purpose and legal basis",
    "Transfers",
    "Retention",
    "Your rights and how to apply"
  ]
}

/** KVKK "İşlenen veriler" bölümünün tek paragrafı. */
export const PROTOTIP_KVKK_FORM = {
  "tr": "Teklif ve destek formlarına yazdığınız ad, e-posta, telefon, şirket ve mesaj bilgileri ile yüklediğiniz dosyalar.",
  "en": "The name, e-mail, phone, company and message you type into the quote and support forms, and the files you upload."
}

/** Destek grubu sayfaları (TSR-202): `yasal-icerik.json` `icerik.garanti` ve `icerik.teslimat` BİREBİR (başlıksız tek bölüm, iki paragraf). `cta: 1` yalnız garantide: destek düğmesi. */
export const PROTOTIP_DESTEK_METINLERI: Readonly<Record<'garanti' | 'teslimat', { readonly tr: readonly PrototipBolum[]; readonly en: readonly PrototipBolum[] }>> = {
  "garanti": {
    "tr": [
      {
        "b": [
          "Garanti kapsamı üretici/ithalatçı firmaya göre değişiklik gösterebilir. Lütfen garanti belgesi ve kullanım kılavuzunu saklayınız.",
          "Servis bilgisi veya arıza kaydı için destek ekibimizle iletişime geçin."
        ]
      }
    ],
    "en": [
      {
        "b": [
          "Warranty coverage may vary by manufacturer/importer. Please keep the warranty card and user manual.",
          "For service info or malfunction records, contact our support team."
        ]
      }
    ]
  },
  "teslimat": {
    "tr": [
      {
        "b": [
          "Teslim süresi sipariş onayında ürün ve stok durumuna göre bildirilir.",
          "Kargo ücreti ve firması teklifinizde belirtilir. Takip numarası e-posta ile iletilir."
        ]
      }
    ],
    "en": [
      {
        "b": [
          "The delivery time is notified at order confirmation, depending on the product and stock status.",
          "The shipping fee and carrier are stated in your quote. Tracking number will be sent via email."
        ]
      }
    ]
  }
}
