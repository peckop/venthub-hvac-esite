import type { CariSonucu } from '@/lib/panel/teklifler/cari-olustur'
import type { YetkiliSonucu } from '@/lib/panel/teklifler/yetkili-ekle'
import type { YerOzeti, YetkiliOzeti, Okuma } from '@/lib/panel/teklifler/musteri-okuma'
import type { TaslakGuncelleSonucu, TaslakSurumSonucu } from '@/lib/panel/teklifler/taslak-guncelle'
import type { TaslakSonucu } from '@/lib/panel/teklifler/taslak-yazma'
import type { UrunAramaSonucu } from '@/lib/panel/teklifler/urun-arama'

export type { YeniTeklifVerisi } from '@/lib/panel/teklifler/yeni-veri'

/**
 * Yeni teklif belge ekranı ortak tipleri (STS-169 parça A). Sunucu eylemleri DI ile gelir (sayfa gerçek eylemleri, ölçüm yolu örnek eylemleri, test sahtesi verir);
 * hiçbiri verilmezse (eylemsiz çizim) okuma zincirleri çalışmaz ve Kaydet devre dışıdır.
 */
export interface YeniTeklifEylemleri {
  readonly urunAra: (yazi: string) => Promise<UrunAramaSonucu>
  /** Verilmezse (ölçüm yolu) Kaydet devre dışıdır ve hiçbir yazma çağrısı yapılmaz. */
  readonly taslakAc?: (girdi: unknown) => Promise<TaslakSonucu>
  /** İlk Kaydet'ten sonraki Kaydet'ler aynı taslağı günceller (STS-177). Verilmezse güncelleme yapılamaz: Kaydet ilk kayıttan sonra pasif kalır. */
  readonly taslakGuncelle?: (girdi: unknown) => Promise<TaslakGuncelleSonucu>
  /** İlk Kaydet'ten hemen sonra teklifin sürümünü (`updated_at`, METİN) okur; sonraki sürümler yalnız `taslakGuncelle` yanıtından gelir. Verilmezse sürüm bilinmez, güncelleme kör yazılmaz. */
  readonly taslakSurumu?: (teklifId: string) => Promise<TaslakSurumSonucu>
  /** Verilmezse (ölçüm yolu) "+ yeni cari" formu açılır ama kaydetmez (düğme pasif); hiçbir yazma çağrısı yapılmaz. */
  readonly cariOlustur?: (girdi: unknown) => Promise<CariSonucu>
  /** Mevcut cariye yetkili ekler (servis katmanından doğrudan ekleme). Verilmezse "+" formu açılır ama kaydetmez. */
  readonly yetkiliEkle?: (cariId: string, girdi: unknown) => Promise<YetkiliSonucu>
  readonly yetkilileri: (cariId: string) => Promise<Okuma<readonly YetkiliOzeti[]>>
  readonly yerleri: (projeId: string | null) => Promise<Okuma<readonly YerOzeti[]>>
}

export type Metinler = Readonly<Record<string, string>>

export function doldur(s: string, o: Readonly<Record<string, string | number>>): string {
  return Object.entries(o).reduce((t, [k, v]) => t.split(`{${k}}`).join(String(v)), s)
}
