/**
 * Müşteri teklif onay ekranının SUNUCU EYLEMLERİ sözleşmesi (STS-52, TSR-200): YALNIZ TİPLER.
 *
 * ⛔ Bu eylemlerin gerçekleri BU PR'DA YOKTUR ve eklenmeyecektir: kod gönderme/doğrulama (10 dk, deneme sınırı), kabul kaydı,
 * değişiklik isteği, ret ve imzalı dosya yükleme ödeme/KVKK/yetki alanıdır; AYRI kart ve AYRI güvenlik incelemesi ister
 * (yalnız belge sahibi müşteri bağlantı belirteciyle erişir; INV-AUTH-DEFINER-ANON-1). `ONAY_UCLARI_ACIK` (lib/teklif/gonderim.ts)
 * kapalıyken ekran bu eylemleri HİÇ çağırmaz ve sayfa `eylemler` vermez. Sözleşme, görünümün açık yolunun (kod gitti, yanlış kod,
 * süre doldu, kabul oldu, istek iletildi) testle kanıtlanabilmesi ve uçlar gelince tek yerden bağlanması için yazıldı.
 *
 * ÖNİZLEME KODU YOK: `kodGonder` sonucu kodun kendisini TAŞIMAZ; ekran hiçbir koşulda kod göstermez (TO-16).
 *
 * SUNUCU SÖZLEŞMESİ (uçları yazan kart için bağlayıcı):
 *  - ALICI TÜRÜ İSTEMCİDEN GELMEZ: `KabulGirdisi` `tuketici` taşımaz. Sunucu alıcının tüketici olup olmadığını teklif kaydından ve
 *    satış kipini kendisi okur; kip OKUNAMAZSA tüketici kabulünü REDDEDER (fail-closed). İstemcinin çizdiği onay kutuları yalnız
 *    arayüzdür; yasal onayın kaydı sunucuda, sunucunun kendi hükmüyle yazılır.
 *  - SÜRÜM VE TOPLAM: kabul, istek ve ret çağrıları müşterinin GÖRDÜĞÜ belge sürüm damgasını (`surum`) ve KDV HARİÇ toplamı
 *    (`gorulenToplam`; kayıttaki `total_amount` ile aynı tanım) taşır. Sunucu ikisini kayıtla karşılaştırır; uyuşmazlıkta işlemi YAPMAZ,
 *    409 (`surum_uyusmadi`) ve GÜNCEL KDV hariç toplamı döner. Sunucu tutarı İSTEMCİDEN ALMAZ: `gorulenToplam` yalnız "bunu gördüm"
 *    kanıtıdır, kayda yazılacak tutar kayıttan gelir. Ekran ve kanıt bu tutara "KDV hariç toplam" der (KDV'li tutarın kabulünün hukuki
 *    geçerliliği MEVZUAT tarafından doğrulanana dek; doğrulanmazsa KDV yayımda dondurulur ve bu cümle değişir).
 *  - KOD KANALI: kod bugün e-postayla gider (`KodGonderici`, takılabilir). SMS yalnız kanal TİPİdir; SMS uygulaması YOKTUR ve şirket kurulana
 *    dek yazılmayacaktır. Kod adresi istemciden gelmez: sunucu kodu teklifin kayıtlı iletişim adresine yollar.
 *  - YÜKSEK TUTAR: eşiğin değeri KARAR BEKLİYOR; sunucu yapılandırmadan (firma_ayar.teklif, para birimi dahil) okur, tanımsızsa kabul
 *    `beklemede` kalır (fail-closed): kabul kaydı alınır ama teklif satıcı teyidine dek `quoted` kalır.
 *  - İMZALI YÜKLEME: sunucu dosyanın İÇERİK İMZASINI (sihirli bayt) doğrular, `Content-Type` başlığına ve dosya adına güvenmez;
 *    yalnız PDF ve görüntü kabul eder, BOYUT SINIRI uygular ve dosyayı ÖZEL kovaya yazar (herkese açık adres yok). İstemci
 *    yalnız kolaylık içindir; DS `FileField` bugün `accept` almaz (Tasarım'ın bileşeni), eklenirse `application/pdf,image/*` verilir.
 */

/** Ağ ve sunucu hatası ayrımı ekrana yansımaz: hepsi `hata`dır (ham hata ekrana ve konsola gitmez). */
export type EylemSonucu = { tur: 'tamam' } | { tur: 'hata' }

export type KodGonderSonucu = EylemSonucu

/** Kod amacı: bir amaç için verilen kod başka amaçta geçmez (sunucu amaca bağlı tutar). */
export type KodAmaci = 'kabul' | 'ret' | 'istek'

/** Kod kanalı TİPİ. Bugün yalnız `eposta` uygulanır; `sms` için uygulama yoktur (boş uygulama yazılmaz). */
export type KodKanali = 'eposta' | 'sms'

/** Takılabilir kod gönderici: e-posta uygulaması bu arayüzü sağlar. Kodu ve adresi ekrana TAŞIMAZ (TO-16). */
export interface KodGonderici {
  readonly kanal: KodKanali
  gonder(amac: KodAmaci): Promise<KodGonderSonucu>
}

/** Kanal haritası: `sms` bilinçli olarak her zaman `null` (tip düzeyinde; uygulama eklemek bu tipi ve cetveli birlikte değiştirir). */
export interface KodGondericiler {
  readonly eposta: KodGonderici | null
  readonly sms: null
}

/** Bugün kodun gittiği kanal (SMS şirket kurulana dek kapalı). */
export const KOD_KANALI_SIMDI: KodKanali = 'eposta'

/** Sürüm ya da KDV hariç toplam uyuşmadı (409): işlem yapılmadı; müşteriye GÜNCEL KDV hariç toplam gösterilir. */
export interface SurumUyusmadi {
  tur: 'surum_uyusmadi'
  guncelToplam: number
}

/**
 * Kabul sonucu. `beklemede`: kabul kaydı alındı ama yüksek tutar eşiği aşıldı ya da eşik tanımsız (fail-closed); teklif satıcı teyidine
 * dek kabul edilmiş SAYILMAZ ve ekran "kabul ettiniz" DEMEZ.
 */
export type KabulSonucu = EylemSonucu | { tur: 'kod_yanlis' } | { tur: 'kod_sure' } | { tur: 'beklemede' } | SurumUyusmadi

/** İstek ve ret: kabul gibi sürüm uyuşmazlığına duyarlıdır. */
export type KararSonucu = EylemSonucu | SurumUyusmadi

/** Müşterinin gördüğü belge: sürüm damgası ve KDV HARİÇ toplam (kayıttaki `total_amount`; sunucu 409 ile karşılaştırır, tutarı buradan almaz). */
export interface GorulenBelge {
  surum: string
  gorulenToplam: number
}

export interface KabulGirdisi extends GorulenBelge {
  ad: string
  unvan: string
  /** 6 haneli doğrulama kodu (yalnız rakam). */
  kod: string
  /** İstemcide işaretlenen yasal onaylar; sunucu bunları alıcı türüne göre kendi hükmüyle ister ve kaydeder. */
  onaylar: { onBilgi: boolean; mesafeli: boolean }
}

export interface IstekGirdisi extends GorulenBelge {
  metin: string
  /** Ret ve değişiklik isteği de kod ister (§2.5.1). Ekranın bu dilimde kod adımı YOKTUR: sunucu kodsuz isteği reddeder (açık madde). */
  kod?: string
}

export interface RetGirdisi extends GorulenBelge {
  neden: string
  kod?: string
}

export type DosyaYuklemeSonucu = { tur: 'tamam'; ad: string } | { tur: 'hata' }

export interface TeklifOnayEylemleri {
  /** Teklifin kayıtlı e-postasına tek kullanımlık kod gönderir (ya da yeniden gönderir). `amac` verilmezse `kabul`. */
  kodGonder(amac?: KodAmaci): Promise<KodGonderSonucu>
  kabulEt(girdi: KabulGirdisi): Promise<KabulSonucu>
  istekGonder(girdi: IstekGirdisi): Promise<KararSonucu>
  reddet(girdi: RetGirdisi): Promise<KararSonucu>
  dosyaYukle(dosya: File): Promise<DosyaYuklemeSonucu>
}
