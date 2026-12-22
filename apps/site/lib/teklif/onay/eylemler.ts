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
 */

/** Ağ ve sunucu hatası ayrımı ekrana yansımaz: hepsi `hata`dır (ham hata ekrana ve konsola gitmez). */
export type EylemSonucu = { tur: 'tamam' } | { tur: 'hata' }

export type KodGonderSonucu = EylemSonucu

export type KabulSonucu = EylemSonucu | { tur: 'kod_yanlis' } | { tur: 'kod_sure' }

export interface KabulGirdisi {
  ad: string
  unvan: string
  /** 6 haneli doğrulama kodu (yalnız rakam). */
  kod: string
  tuketici: boolean
  onaylar: { onBilgi: boolean; mesafeli: boolean }
}

export type DosyaYuklemeSonucu = { tur: 'tamam'; ad: string } | { tur: 'hata' }

export interface TeklifOnayEylemleri {
  /** Teklifin gönderildiği e-posta ya da telefona tek kullanımlık kod gönderir (ya da yeniden gönderir). */
  kodGonder(): Promise<KodGonderSonucu>
  kabulEt(girdi: KabulGirdisi): Promise<KabulSonucu>
  istekGonder(metin: string): Promise<EylemSonucu>
  reddet(neden: string): Promise<EylemSonucu>
  dosyaYukle(dosya: File): Promise<DosyaYuklemeSonucu>
}
