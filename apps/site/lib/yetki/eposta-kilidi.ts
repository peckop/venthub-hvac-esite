import { createHmac } from 'node:crypto'

import type { OranSiniriAyari } from './oran-siniri'

/**
 * E-posta başına giriş denemesi kilidi (ALT-471 dilim 1, aşama B; şartname §2c; prototip giris.js:3). IP sınırının (`GIRIS_SINIRI`) YANINA eklenir:
 * aynı e-postada 5 başarısız deneme → 15 dakika kilit. Sayaç mekanizması `oran-siniri.ts`'in açık anahtarlı hata kilididir (paralel ikinci
 * mekanizma yok); bu dosya yalnız ayarı ve anahtar türetmeyi taşır.
 *
 * Anahtar: e-posta düz metin SAYAÇ ANAHTARINDA DURMAZ (bellek dökümü, hata ayıklama çıktısı ya da izleme anahtarı okursa e-posta görünmesin): anahtar
 * `e1.` + HMAC-SHA256(alan ayrımı + e-posta) özetinin base64url'üdür (46 karakter; `ANAHTAR_UZUNLUK_USTSINIR` altında). Anahtar `AUTH_ISARET_ANAHTARI`
 * (kurtarma işaretiyle aynı ortam sırrı, `isaretAnahtari`; yeni sır adı yok); alan ayrımı öneki farklıdır, başka amaçla türetilmiş özetle çakışmaz.
 * Sır yoksa ya da 32 bayttan kısaysa anahtar ÜRETİLMEZ (`null`) ve çağıran girişi REDDEDER (kapalı karar): "sır yoksa kilitsiz geç" kilidi sessizce
 * kaldırırdı.
 *
 * Hesap varlığı sızmaz: kayıtsız e-posta da aynı sayaçla sayılır (hata türüne ve hesabın var olup olmadığına bakılmaz; yalnız GoTrue çağrısı sonucu "giriş
 * hatası" ise sayılır, ağ/5xx arızası sayılmaz), aynı ileti (`cok-deneme`) ve aynı süredir.
 */

/** 5 başarısız deneme (azami) → 15 dakika (pencereMs) kilit. Uç adı sabit literaldir (istemci değeri `uc`'ye girmez). */
export const EPOSTA_KILIDI: OranSiniriAyari = { uc: 'auth-giris-eposta', pencereMs: 900_000, azami: 5 }

const ALAN_AYRIMI = 'vh-giris-eposta-kilidi-v1'
const ONEK = 'e1.'

/**
 * `eposta` çağıranın normalleştirdiği (kırpılmış, küçük harf) adrestir (`epostaDuzelt`). `anahtar`: `isaretAnahtari(...)` sonucu. Anahtar yoksa `null`.
 */
export function epostaKilitAnahtari(eposta: string, anahtar: Buffer | null): string | null {
  if (anahtar === null || eposta === '') return null
  return `${ONEK}${createHmac('sha256', anahtar).update(`${ALAN_AYRIMI}.${eposta}`).digest('base64url')}`
}
