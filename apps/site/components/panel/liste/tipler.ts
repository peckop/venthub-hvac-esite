import type { ReactNode } from 'react'

import type { DataTableHucre, DataTablePanoKart } from '@/components/ds/data'
import type { PanelEylem } from '@/components/ds/surface/Panel'
import type { PanoOzetOge } from '@/components/ds/data/PanoOzet'
import type { FilterRailBlok } from '@/components/ds/listing/FilterRail'
import type { ListeDili } from '@/lib/panel/liste/sayi'
import type { SecimKurali, TopluSonuc } from '@/lib/panel/liste/secim'
import type { MotorSutunu, Sira } from '@/lib/panel/liste/tipler'

import type { ListeMetni } from './metin'

/** Süzgeç sütunu olarak çizilen sütunun süzgeç ayarı. */
export interface ListeSuzgecAyari {
  /** Süzgeç bloğunun başlığı (varsayılan sütun adı). */
  baslik?: string
  /** Kod → görünen ad (sözlük). Verilmezse değerin kendisi. */
  etiket?: (deger: string) => string
  /** Her zaman görünen kodlar (0 sayılı da), bu sırada (örn. durum kümesi). */
  degerler?: readonly string[]
}

/** Kalıbın sütun tanımı: motorun bildiği (düz metin, sıralama, süzgeç kodu) + DataTable'ın çizdiği hücre. */
export interface ListeSutunu<T> extends MotorSutunu<T> {
  /** `ac`: bu satırın hızlı bakışını (çekmece) açar; adı bağlantı yapan hücre (`{ baglanti: { ad, alt, onClick: ac } }`) bunu kullanır. Hızlı bakış kapalıysa `ac` hiçbir şey yapmaz. */
  hucre: (kayit: T, ac: () => void) => DataTableHucre
  /** Yalnız süzgeç bloğu için var olan sütun: tabloda, sütun panelinde ve hızlı bakışta çizilmez. */
  yalnizSuzgec?: boolean
  /** Süzgeç sütunu: tanımlıysa süzgeç bloğu çizilir. */
  suzgec?: ListeSuzgecAyari
  /** Başlığa basınca sıralanır (varsayılan: eylem olmayan her sütun). */
  siralanir?: boolean
  /** Sıralama düğmesi prototip konumunda çizilir ama devre dışıdır (sıralama arka ucu yok, ör. Ürünler "Seri": RPC `p_sirala` yalnız `ad` bilir). `siralanir` yerine kullanılır. */
  siralamaKapali?: boolean
  genislik?: string
  /**
   * TSR-307 (K3): içeriğe göre tablo düzeninde (`tabloKalip`) sütunun EN AZ genişliği ve dar pencerede gizlenme tahmini; verilmezse `genislik` (bugünkü).
   * Prototipte tutar, tarih, kâr ve sorumlu sütunları içerik kadar dardır (91,3 · 83 · 41 · 64,8), `genislik` jetonu (112-136) onları şişirir ve Tarih'i erken düşürür.
   * Sabit düzende (`oran`, `tabloKalip` yok) etkisizdir.
   */
  taban?: string
  esnek?: boolean
  /** Sütun payı, yüzde (prototip oransal sütunlar); en az birinde verilirse tablo sabit düzende oranlara göre dağılır. */
  oran?: number
  oncelik?: number
  varsayilanGizli?: boolean
  /** Kart görünümünde bu sütun yazılmaz (verisiz sütun). Tabloyu etkilemez. */
  kartGizle?: boolean
  /**
   * Grup toplamı (TSR-263, Satış isteği): gruplu listede bu sütunun grup satırındaki YAZISI; grubun kayıtlarından çağıran üretir (ondalık kaybı olmasın diye biçim de çağıranındır).
   * Tanımlıysa ortak sağa yaslı birimli toplam kuralının yerine geçer; tanımsızsa kural sürer.
   */
  toplamlayici?: (kayitlar: readonly T[]) => string
}

/** Liste kipi seçicisine ("Tablo · Kart") eklenen görünüm (Pano, Takvim…). `kapali`: seçenek görünür ama seçilemez (arka ucu yok). */
export interface ListeEkGorunumu {
  id: string
  ad: string
  kapali?: boolean
  /** Adın solunda simge adresi (prototip Pano/Takvim: 18 px simge). Verilmezse simgesiz (bugünkü). */
  simge?: string
  /** Başlık (title) ipucu; kapalı seçenekte "Henüz açık değil" adın içine yazılmaz, burada verilir (ad kısa kalır, anahtar genişlemez). */
  ipucu?: string
}

/** Ray bloğu düzenleyici: kalıbın ürettiği blok sırasını ekran değiştirir (ekler, çıkarır, yeniden sıralar). */
/** `baglam.sonucBos`: süzgeç/arama sonrası gösterilecek kayıt yok (ör. prototip Talepler: o durumda ray yalnız süzgeç blokları + İndir taşır). */
export type SuzgecBlokDuzeni = (varsayilan: FilterRailBlok[], baglam: { sonucBos: boolean }) => FilterRailBlok[]

export interface ListeEylemi {
  ad: string
  onClick?: () => void
  /** true: eylem satırın hızlı bakış çekmecesini açar (satır "Aç" eylemi); çekmece durumu çekirdekte olduğu için `onClick` yerine bu işaret kullanılır. Hızlı bakış kapalıysa `onClick` aynen kalır. */
  bakisAc?: boolean
  tehlike?: boolean
  disabled?: boolean
  onay?: boolean | { baslik?: string; metin?: string; evet?: string }
  /** ⋯ menüsünde adın solundaki 16 px simge: simge adı (`onay`, `teklif-listesi`; sunucu `panelSimgeleri()` `ui-<ad>`) ya da adres; `null`: simgesiz; verilmezse işlem adından (`islemSimge`). */
  simge?: string | null
}

export interface ListeTopluEylemi<T> {
  ad: string
  /** Seçili kayıtlarla çağrılır. Kısmi başarısızlıkta `TopluSonuc` döner (LK-19): seçim hatalı satırlarla kalır. */
  onClick: (kayitlar: T[]) => void | TopluSonuc | Promise<void | TopluSonuc>
  tehlike?: boolean
  disabled?: boolean
  onay?: boolean | { baslik?: string; metin?: string; evet?: string }
}

export interface ListeBakisi {
  baslik?: string
  alt?: string
  rozet?: ReactNode
  uyari?: ReactNode
  ozet?: Array<[string, ReactNode]>
  eylemler?: Array<{ ad: string; onClick?: () => void; ana?: boolean; disabled?: boolean }>
  govde?: ReactNode
  onAc?: () => void
  /** Çekmecenin ALTINDA sabit eylem çubuğu (Vazgeç ikincil, ana düğme): gövdenin sonuna konan eylemlerden ayrı yuva (STS-133). */
  altEylemler?: { ana?: PanelEylem; ikincil?: PanelEylem }
}

/** LK-1: varsayılan açık temel özellikler; kapatan ekran GEREKÇESİNİ yazar (boş gerekçe geçersiz). */
export type KapatilanOzellik = 'secim' | 'disaAktar' | 'gruplama' | 'ozet' | 'gorunum' | 'bakis' | 'menu' | 'arama'
export type ListeKapat = Partial<Record<KapatilanOzellik, string>>

export type ListeYuklenme = 'hazir' | 'yukleniyor' | 'hata' | 'yetkisiz'

/**
 * Sunucu kipinde dışa aktarma yuvasının sonucu (ALT-476, KVKK). Kişisel veri içeren her dışa aktarım iz bırakır ve İZ YAZILAMAZSA DOSYA VERİLMEZ: kalıp dosyayı YALNIZ
 * `ok: true` VE `iz: 'yazildi'` ile gelen sonuçtan üretir; başka her şekil (`ok: false`, eksik ya da başka `iz` değeri, fırlatılan hata, dizi olmayan `kayitlar`) dosyasız
 * bir hata iletisidir. İzi yazan, yetkiyi denetleyen ve KAYITLARI okuyan taraf yuvayı veren ekranın sunucu eylemidir; kalıp yalnız karar kapısıdır.
 */
export type SunucuDisaAktarSonucu<T> =
  | { readonly ok: true; readonly iz: 'yazildi'; readonly kayitlar: readonly T[] }
  | { readonly ok: false; readonly hata: 'yetkisiz' | 'okunamadi' | 'iz-yazilamadi' | 'gecersiz-secim' | 'cok-secim' | 'cok-istek' }

/**
 * SEÇİLİ satırların dışa aktarma yuvası (URN-435, sunucu kipi): ekranda seçili KİMLİKLER (başka sayfadaki ve süzgeç dışında kalanlar dahil) sunucuya gider; sunucu eylemi
 * kimlik biçimini ve üst sınırı doğrular, kayıtları yalnız çağıranın kiracısından kimlikle okur, İZ YAZAR ve ancak iz yazıldıysa kayıtları döner (`SunucuDisaAktarSonucu`:
 * iz yazılamazsa dosya yok). Dosyayı kalıp listenin MEVCUT sütunlarıyla üretir. Yuva yoksa kayıtları elde olmayan seçili satırlarda dışa aktarma çalışmaz (fail-closed).
 */
export type SunucuSeciliDisaAktar<T> = (kimlikler: readonly string[]) => Promise<SunucuDisaAktarSonucu<T>>

/** Sunucu kipinin süzgeç rayındaki Görünüm, Grupla ve İndir blokları (prototip PanelUrunler/PanelUrunIliski rayı); `SunucuListe` `ray` ile ister. */
export interface SunucuRayi<T> {
  /** "Henüz açık değil" (`pu.henuz-acik-degil`): arka ucu olmayan öğenin ipucu. */
  readonly henuzAcik: string
  /** Gruplama adayları (kimlik + ad): sunucu kipinde bütün kayıtlar bellekte olmadığından öğeler devre dışı gelir; verilmezse Grupla bloğu çizilmez. */
  readonly grupAdaylari?: ReadonlyArray<{ readonly id: string; readonly ad: string }>
  /**
   * Dışa aktarma yuvası: adresteki süzgeç ve aramaya uyan BÜTÜN kayıtları (yalnız sayfayı değil) iz yazarak döner. Verilmezse İndir öğesi devre dışı "Henüz açık değil" kalır
   * (arka uç yok; uydurma dosya verilmez). `sorgu` o anki `lk-` sorgusudur.
   */
  readonly disaAktar?: (istek: { readonly sorgu: string }) => Promise<SunucuDisaAktarSonucu<T>>
}

/** İki kipin ortak ekran sözleşmesi. */
export interface ListeOrtak<T> {
  /** Liste adı: dosya adı, sıra kaydı ve görünüm tercihi anahtarı. */
  ad: string
  etiket: string
  sutunlar: readonly ListeSutunu<T>[]
  kimlik: (kayit: T) => string
  /**
   * ZORUNLU, varsayılanı YOK (URN-435): seçim arama, süzgeç, sayfa değişince düşer mi (`'dusur'`: prototip urunler-mantik, teklifler-mantik, cariler-mantik, panel-fiyatlar `yaz` → `secili: []`)
   * yoksa kalır mı (`'kal'`: prototip ortak liste-kalip.js). Sıralama iki kuralda da seçimi düşürmez. Her liste kendi prototip kaynağına göre seçer (`lib/panel/liste/secim.ts`).
   */
  secimKurali: SecimKurali
  metin: ListeMetni
  dil: ListeDili
  varsayilanSira?: Sira
  /** Yeni sütuna ilk basışta yön (LK-12 varsayılan artan). */
  ilkYon?: 'artan' | 'azalan'
  /** DataTable sütun düzeni anahtarı (varsayılan `vh-liste-sutun-<ad>`). */
  sutunAnahtar?: string
  /** LK-18: kayıt hiç yoksa / süzgeç sonucu boşsa metinler. */
  bos?: string
  bosSuzgec?: string
  /**
   * Boş metni seçili süzgece göre verir (prototip Talepler: durum "Yeni" iken `tl.bos-yeni`, değilse `tl.bos`). Dönen metin `bos` ve `bosSuzgec`in önüne geçer;
   * `undefined` dönerse ya da prop verilmezse bugünkü kural sürer (süzgeç ya da arama varsa `bosSuzgec`, yoksa `bos`).
   */
  bosSecimli?: (durum: { suzgec: Readonly<Record<string, string>>; arama: string }) => string | undefined
  bosEylem?: { ad: string; onClick: () => void; tur?: 'ana' | 'cerceveli' | 'sade' }
  aramaYerTutucu?: string
  /**
   * "Nerede aransın" (prototip Teklifler, f-96): yazarken alan önerisi menüsü (Müşteri, Proje, Ürün…, en altta "Bütün alanlarda"); seçilen alan arama kutusunda çip olur ve arama yalnız o alanda yürür.
   * `aramaAlanMetni` ile birlikte verilir; verilmezse menü ve çip çizilmez (bugünkü). `tur`: yazılanın sınıfına uyan alan önce gelir (sayi · metin · kod).
   */
  aramaAlanlari?: readonly { id: string; ad: string; tur?: 'sayi' | 'metin' | 'kod' | Array<'sayi' | 'metin' | 'kod'> }[]
  /** Seçili alanda aranacak kayıt metni (alan kimliğiyle). `aramaAlanlari` ile birlikte. */
  aramaAlanMetni?: (kayit: T, alanId: string) => string
  /** false: arama metni satırda vurgulanmaz (varsayılan açık, LK-15). Hücre metnini bölen vurgu istemeyen ekran için. */
  aramaVurgusu?: boolean
  /** Doluysa arama ya da süzgeç etkinken araç çubuğunun altında tek "temizle" bağlantısı (arama, süzgeçlerin hepsini siler). Metin sözlükten. */
  temizleAd?: string
  /** Doluysa tablo ve sol süzgeç sütunu yerine çizilir; araç çubuğu ve sayfalama kalır (ör. boş katalog başlangıç kartları). */
  tabloYerine?: ReactNode
  /** Tablo · Kart anahtarının 18 px simge adresleri (sunucu `panelSimgeleri()`: `gorunumTablo`, `gorunumKart`). Verilmezse anahtar yalnız yazıdır (geniş yan boşluk). */
  gorunumSimgeleri?: { tablo: string; kart: string }
  /** Süzgeç düğmelerinin yeri: 'sol' (varsayılan) sol süzgeç sütunu, 'arac' araç çubuğunda düğme (prototip Ürünler, TSR-259 AS-8). Yalnız sunucu kipi. */
  suzgecYeri?: 'sol' | 'arac'
  bakis?: (kayit: T) => ListeBakisi
  satirEylemleri?: (kayit: T) => ListeEylemi[]
  /** `numaraMenusu` açıkken numara hücresinin menüsü bu maddelerle açılır (prototipte satır ⋯ menüsünden ayrı, Teklifler: belge.js noMenuOgeler); verilmezse `satirEylemleri`. */
  numaraEylemleri?: (kayit: T) => ListeEylemi[]
  topluEylemler?: readonly ListeTopluEylemi<T>[]
  /** TSR-307 (OPS-979): satırın kart içeriği (cari başlıklı kart: durum rozeti, gün çipi, Sıradaki, tutar, sorumlu avatarı). Verilirse Kart görünümü, Pano ve telefon kartı bunu çizer; verilmezse bugünkü etiket-değer kartı kalır. */
  panoKart?: (kayit: T) => DataTablePanoKart | undefined
  satirDurumu?: (kayit: T) => { soluk?: boolean; vurgu?: 'uyari' | 'gecikti' }
  onSatir?: (kayit: T) => void
  /**
   * Kaydı AÇAR (STS-178; prototip `teklifler-kalip.js` 115-116): satır çift tıkı, Enter ve numara bağlantısı `onAc`'ı çağırır; tek tık bugünkü önizleme/seçimde (`onSatir`/bakış) kalır.
   * Kart ve Pano görünümünde tek tık da açar. `onAc` VERİLMEYEN listede davranış birebir öncekiyle aynıdır (`onSatir` hem tek tık hem açma).
   */
  onAc?: (kayit: T) => void
  /** LK-21 belge listesi tablo kalıbı: içeriğe göre genişlik ve toplam satırı (satır varsa). */
  tabloKalip?: { toplam?: Record<string, string | number | null> }
  kapat?: ListeKapat
  yuklenme?: ListeYuklenme
  onYenidenDene?: () => void
  /** Listenin üstünde (araç çubuğundan önce) çizilen ekran bildirimi. */
  ust?: ReactNode
  /** Araç çubuğunun SOLUNDA, aynı satırda çizilir (ör. Seri · Model seçici); arama ve süzgeçlerle tek satır olur (prototip Ürünler). */
  aracOnu?: ReactNode
  /**
   * Telefonda (< 768) kayıt sayısı durum satırının YERİ (varsayılan `arac`: araç çubuğunda, bugünkü). `baslik`: sayfa başlığının alt yazısının hemen altında (prototip
   * PanelShell `durum`; Ürün ilişkileri, Kullanıcılar, Teklifler), araç çubuğundaki arama tam genişlik kalır. Yalnız `ListeSayfasi` içinde çalışır; sayfa kabuğu yoksa `arac`a düşer.
   */
  durumYeri?: 'arac' | 'baslik'
  /** Alttaki yapışkan durum şeridinin yazısı (ör. "N model · N gizli · süzgeçte N"); verilmezse `{n} kayıt` (`ms.p-kayit-n`). */
  durumMetni?: string
  /**
   * Numara (ilk) hücresine basınca satırın "⋯" menüsünü açar (Satış isteği; prototipte karşılığı yok, API yuvası). `satirEylemleri` verilmiş ve menü kapatılmamışsa etkindir;
   * açıkken numara hücresi `onSatir` yerine menüyü açar (satır çift tıkı ve Enter `onSatir`i yine çağırır).
   */
  numaraMenusu?: boolean
  /** Sıralama arka ucu olmayan sütunda (ListeSutunu.siralamaKapali) düğmeye basılınca çağrılır. */
  onKapaliSirala?: (id: string) => void
  /**
   * Alt durum şeridi (`data-liste-durum`, "N kayıt"): varsayılan AÇIK (prototip Ürünler). `false`: bu ekranın prototipinde şerit yoktur, hiç çizilmez
   * (telefondaki araç çubuğu sayısı da çizilmez). Satış isteği (Kullanıcılar ekranı).
   */
  altDurum?: boolean
  /**
   * Alt durum şeridinin görünümü (TSR-304): `serit` (varsayılan, Ürünler: tam genişlik, kart zemini, üst çizgi, yapışkan) ya da `yazi` (prototip Talepler: yalnız yazı, aynı satırda x=24, zemin ve çizgi yok, akışta).
   * Prototip `desen="kuyruk"` durum satırı yazısıdır; Talepler çağıranı (Satış) `durumGorunumu="yazi"` verir.
   */
  durumGorunumu?: 'serit' | 'yazi'
  /** Alt durum yazısı şeridin SAĞ kenarında (prototip Kullanıcılar: "4 etkin · 0 davet bekliyor" x1440 @1604); varsayılan false (solda). */
  durumSagda?: boolean
  /**
   * Araç satırı → tablo dikey aralığı (TSR-304): `varsayilan` (20, Ürünler) ya da `dar` (16; prototip Talepler şablonu içerik aralığı `--bosluk-16`). Tablo → sayfalama aralığı değişmez (20).
   * Talepler çağıranı (Satış) `aracAraligi="dar"` verir. TSR-307 (K1): `siki` (8; prototip Teklifler: araç satırı → tablo 44 = 36 + 8).
   */
  aracAraligi?: 'varsayilan' | 'dar' | 'siki'
  /**
   * TSR-307 (K2): araç satırının sağ yuvası (`aracSag`: Grupla · Önizleme) `son` (varsayılan; Sütunlar düğmesinden sonra) ya da `gorunumden-sonra`
   * (prototip Teklifler: Tablo · Kart · Pano · Takvim anahtarından HEMEN sonra; "Görünümü kaydet" ve Sütunlar sağa yaslı kalır).
   */
  aracSagYeri?: 'son' | 'gorunumden-sonra'
  /**
   * TSR-307 (K2): "Sütunlar" düğmesi yalnız Tablo görünümünde çizilir (prototip Teklifler: Kart ve Pano'da yok). Varsayılan false (bütün görünümlerde).
   */
  sutunYalnizTabloda?: boolean
  /** TSR-307: false iken tablo altında "Dar pencere: … gizlendi" notu yazılmaz (prototip Teklifler: sütun düşünce not yok; kaydırıcı tam alan yüksekliğinde). Varsayılan true. */
  gizlenenNotu?: boolean
  /**
   * TSR-307 (K4): telefonda araç satırı sarar: arama kabı tam genişlik (1. satır), süzgeç düğmeleri ve ⋯ alt satırda (prototip Teklifler 375: araç satırı iki satır).
   * Varsayılan false (en çok iki süzgeçte arama, süzgeç ve ⋯ tek satır).
   */
  telefonAraSarar?: boolean
  /**
   * Araç satırının yeri (TSR-304b): `ust-arac` (varsayılan, bugünkü; Ürünler, Talepler: satır ızgaranın ÜSTÜNDE, altında rail + tablo) ya da `rail-yanda` (prototip Kullanıcılar:
   * araç satırı rail ile AYNI y'de, tablo sütununda, tablonun hemen üstünde; araç → tablo aralığı 0, `aracAraligi` anlamsız). Telefonda ve tablo dışı gövdede `ust-arac`.
   */
  panelYerlesimi?: 'ust-arac' | 'rail-yanda'
  /** "Görünümü kaydet" düğmesi (varsayılan true; telefonda tek öğeli Diğer menüsü de buna bağlı). Kullanıcılar prototipinde yok: `false`. */
  gorunumKaydet?: boolean
  /** Telefonda "N kayıt" yazısı (varsayılan `goster`: araç çubuğunda ya da `durumYeri="baslik"` ile başlıkta). `yok`: hiçbir yere yazılmaz (prototip 375'te yok); masaüstü alt durum çubuğu etkilenmez. */
  telefonSayi?: 'goster' | 'yok'
  /**
   * TSR-307 (prototip teklifler-mantik: `hizli` → ListToolbar `gorunumler`): telefonda süzgeç rayının `gorunum` bloğu araç satırının üstünde YATAY HAP ŞERİDİ olur (32 px, ad + sayı, kayar; ★ kayıtlı görünümler ListToolbar'ın kendisinden).
   * Blok `suzgecBlokDuzeni` çıktısından okunur (masaüstü rayıyla aynı kaynak). Varsayılan false: telefonda görünümler çizilmez.
   */
  telefonHaplar?: boolean
  /**
   * TSR-307 (prototip teklifler-mantik `RAILT`): telefonda liste kabının ilk öğesi `vh-tel-ust` bandı: `durum` rayı bloğu yatay durum sekmeleri (boş durum yok) + `telefonOzet` (PanoÖzet). Blok `suzgecBlokDuzeni` çıktısından okunur.
   * Varsayılan false: telefonda yalnız süzgeç blokları dikey iner (bugünkü).
   */
  telefonDurumBandi?: boolean
  /** `telefonDurumBandi` bandındaki PanoÖzet öğeleri (prototip: ilk öğe + ortalama kâr). Boşsa özet çizilmez. */
  telefonOzet?: PanoOzetOge[]
  /** `telefonDurumBandi` ilk sekmesinin yazısı (prototip: "Tümü"; verilmezse rayın kendi yazısı, masaüstüyle aynı "Bütün durumlar"). */
  telefonDurumTumu?: string
  /** TSR-304d: "Sütunlar" düğmesi araç satırının SAĞ kenarında (`ListToolbar.sutunSagda`; prototip Kullanıcılar). Varsayılan false. */
  sutunSagda?: boolean
  /** TSR-304d: "Sütunlar" düğmesi telefonda da çizilir (prototip Kullanıcılar 375). Varsayılan false (Talepler'de telefonda yok). */
  sutunTelefonda?: boolean
  /** TSR-307: "Sütunlar" düğmesi masaüstünde de araç satırında değil DataTable'ın kendi şeridinde (tablo kartının İÇİNDE ilk satır; prototip Kullanıcılar). Varsayılan false. */
  sutunKartta?: boolean
  /** TSR-307: telefonda araç satırında ⋯ düğmesi arama kabından 16 px ayrılır, kap kalan genişliği doldurur (prototip Ürün ilişkileri 375: kap 293,5; Kullanıcılar ve Talepler'de bugünkü 300 ölçüsü kalır). Varsayılan false. */
  telefonAraGenis?: boolean
  /**
   * TSR-307: `serit` görünümünde de şerit akışa yükseklik katmaz (prototip Ürün ilişkileri: şerit main dışında; akış aralığı 20 + şerit 32 − main alt dolgusu 40 = +12 px sayfa boyu farkı doğuyordu).
   * `yazi` görünümü bunu zaten yapar. Varsayılan false.
   */
  durumYerTutmaz?: boolean
  /**
   * TSR-304d: alt durum şeridini liste çizmez, metin kabuğun durum çubuğuna (`DurumCubuguBaglam`, PanelShell `data-panel-durum-cubugu`: main dışında, ekran alt kenarında) yazılır
   * (prototip Talepler ve Kullanıcılar). Kabuk yoksa (bağlam null) şerit eskisi gibi listede çizilir. `durumGorunumu="yazi"` ile birlikte kullanılmaz. Varsayılan false.
   */
  durumKabukta?: boolean
  /** TSR-304d: süzgeç ya da arama açıkken boş durumda "Süzgeçleri temizle" eylemi eklenir (varsayılan true); false: `bosEylem` olduğu gibi kalır. */
  bosTemizle?: boolean
  /**
   * Süzgeç rayını (sol sütun) üreten blok listesini ekran düzenler (TSR-263, Satış isteği): kalıp önce kendi bloklarını üretir
   * (süzgeçler + gruplama/görünüm/indir), ekran bunları ekler, çıkarır ya da yeniden sıralar (ör. "Kayıtlı görünümler" bloğu).
   */
  suzgecBlokDuzeni?: SuzgecBlokDuzeni
  /**
   * Liste · Pano · Takvim gibi ek görünümler: "Tablo · Kart" ile AYNI hap seçicide çizilir. Seçilen ek görünümün gövdesini `govdeYerine` verir
   * (verilmezse tablo/kart gövdesi kalır).
   */
  ekGorunumler?: readonly ListeEkGorunumu[]
  /**
   * Araç satırının en sağı (TSR-304c yuva 2; prototip Teklifler `aracSag`: Grupla · Önizleme düğmeleri), Sütunlar düğmesinden sonra. Verilmezse hiçbir şey çizilmez. Telefonda çizilmez.
   */
  aracSag?: ReactNode
  /**
   * Tablonun SAĞINDA sabit panel (TSR-304c yuva 3; prototip Teklifler: iç genişlik >= 1008 ve tercih açıkken çizilen önizleme paneli). `DataTable.sagPanel`e geçer;
   * yalnız tablo/kart gövdesinde (ek görünümde ve telefonda çizilmez). Koşulu (genişlik, tercih) çağıran verir: verilmezse çizilmez.
   */
  sagPanel?: ReactNode
  /**
   * Ek görünümün (Pano, Takvim) gövdesinin SOLUNDA süzgeç sütunu (TSR-304c yuva 7; prototip Teklifler: Pano da aynı sol paneli kullanır). `govdeYerine` gövdesi tablo
   * gövdesiyle aynı ızgarada (`.vh-liste-yan`) sağ sütuna girer. Telefonda çizilmez. Verilmezse gövde tam genişlik (bugünkü).
   */
  ekGorunumSolPanel?: ReactNode
  /** Ek görünüm seçiliyken tablonun yerine çizilen gövde (`kip` = ek görünüm kimliği). */
  govdeYerine?: (kip: string) => ReactNode
}
