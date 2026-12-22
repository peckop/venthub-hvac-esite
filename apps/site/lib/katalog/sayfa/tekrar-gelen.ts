import { listeDeposu } from '@/lib/teklif/liste-deposu'
import { SON_GEZILENLER } from './son-gezilen'

/**
 * İlk gelen ↔ tekrar gelen ziyaretçi (URN-262 AN-4/5). Prototip `_tk` (AnaSayfa.dc.html satır 117): teklif listesi dolu VEYA "son baktıklarınız"
 * kaydı dolu ise tekrar gelendir; karar sayfa AÇILIŞINDA BİR KEZ verilir, sonra listeye ürün eklemek ya da "Temizle" düzeni DEĞİŞTİRMEZ.
 *
 * Sunucu çıktısı (statik, ISR) HER ZAMAN ilk gelen hâlidir; kayıt tarayıcıdadır, sunucuya kişisel veri gitmez. İstemci ucu bunu
 * `useSyncExternalStore(tekrarAbone, tekrarOku, tekrarSunucu)` ile okur: hidrasyonun ilk geçişi sunucu anlığıdır (uyuşmazlık yok), sonra
 * tarayıcıdaki karar gelir. Abonelik bırakılınca (sayfadan çıkış) karar sıfırlanır: ana sayfaya dönüş yeni bir açılıştır.
 */

/** Tarayıcı deposuna bakar: liste ya da son bakılan kaydı boş değilse `true`. */
export function tekrarGelenMi(): boolean {
  return listeDeposu().al().length > 0 || SON_GEZILENLER.al().length > 0
}

/** Açılışta verilmiş karar; `null` = henüz okunmadı. */
const acilis: { karar: boolean | null } = { karar: null }

/** Sunucu ve hidrasyonun ilk geçişi: ilk gelen. */
export const tekrarSunucu = (): boolean => false

/** Abonelik hiçbir olayı dinlemez (karar donuktur); bırakılınca kararı sıfırlar. */
export const tekrarAbone = (): (() => void) => () => {
  acilis.karar = null
}

/** Açılış kararı: ilk okumada depoya bakılır, sonra donuk kalır. */
export function tekrarOku(): boolean {
  acilis.karar ??= tekrarGelenMi()
  return acilis.karar
}
