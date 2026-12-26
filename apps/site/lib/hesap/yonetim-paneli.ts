import { panelKarari } from '@/lib/yetki/kapi'
import type { KimlikIstemcisi } from '@/lib/yetki/oturum'

/**
 * Hesabım'daki "Yönetim paneli" satırının görünürlük kararı (STS-142). Karar panelin kendi kapısındadır: `panelKarari`
 * (`lib/yetki/kapi.ts`; doğrulanmış kimlik + `app_metadata.user_role` ∈ `PANEL_ROLLERI`). Burada ikinci bir rol listesi YOK.
 *
 * Kapalı karar: yalnız `'gec'` true verir; `'reddet'`, kimlik yok, doğrulama hatası ya da fırlatma false'tur (satır çizilmez; fırlatmayı kapının kendisi yutar).
 * Bu yalnız bir UI ipucudur: panel rotası kendi kapısını (`panelKapisi`) her istekte yine çalıştırır, satırı görmek yetki vermez.
 * Sunucuda çağrılır (Hesabım sayfası zaten dinamik ve oturumludur); sonuç istemci bileşene yalnız bir bağlantı olarak iner.
 */
export async function yonetimPaneliGorunurMu(supabase: KimlikIstemcisi): Promise<boolean> {
  // Ayrı try/catch YOK: `panelKarari` → `dogrulanmisKimlik` fırlatmayı kendi içinde yutar (null kimlik → 'reddet'); testte ölçüldü (ağ hatası dalları).
  return (await panelKarari(supabase)) === 'gec'
}
