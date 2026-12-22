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
 *  - SÜRÜM VE TOPLAM: kabul, istek ve ret çağrıları müşterinin GÖRDÜĞÜ belge sürüm damgasını (`surum`) ve genel toplamı
 *    (`gorulenToplam`) taşır. Sunucu ikisini kayıtla karşılaştırır; uyuşmazlıkta işlemi YAPMAZ, 409 ve GÜNCEL toplamı döner.
 *    Sunucu tutarı İSTEMCİDEN ALMAZ: `gorulenToplam` yalnız "bunu gördüm" kanıtıdır, kayda yazılacak tutar kayıttan gelir.
 *  - İMZALI YÜKLEME: sunucu dosyanın İÇERİK İMZASINI (sihirli bayt) doğrular, `Content-Type` başlığına ve dosya adına güvenmez;
 *    yalnız PDF ve görüntü kabul eder, BOYUT SINIRI uygular ve dosyayı ÖZEL kovaya yazar (herkese açık adres yok). İstemci
 *    yalnız kolaylık içindir; DS `FileField` bugün `accept` almaz (Tasarım'ın bileşeni), eklenirse `application/pdf,image/*` verilir.
 */

/** Ağ ve sunucu hatası ayrımı ekrana yansımaz: hepsi `hata`dır (ham hata ekrana ve konsola gitmez). */
export type EylemSonucu = { tur: 'tamam' } | { tur: 'hata' }

export type KodGonderSonucu = EylemSonucu

export type KabulSonucu = EylemSonucu | { tur: 'kod_yanlis' } | { tur: 'kod_sure' }

/** Müşterinin gördüğü belge: sürüm damgası ve genel toplam (sunucu 409 ile karşılaştırır, tutarı buradan almaz). */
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
}

export interface RetGirdisi extends GorulenBelge {
  neden: string
}

export type DosyaYuklemeSonucu = { tur: 'tamam'; ad: string } | { tur: 'hata' }

export interface TeklifOnayEylemleri {
  /** Teklifin gönderildiği e-posta ya da telefona tek kullanımlık kod gönderir (ya da yeniden gönderir). */
  kodGonder(): Promise<KodGonderSonucu>
  kabulEt(girdi: KabulGirdisi): Promise<KabulSonucu>
  istekGonder(girdi: IstekGirdisi): Promise<EylemSonucu>
  reddet(girdi: RetGirdisi): Promise<EylemSonucu>
  dosyaYukle(dosya: File): Promise<DosyaYuklemeSonucu>
}
