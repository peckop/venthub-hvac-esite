/// <reference types="next/image-types/global" />
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import kilitKoyuDosyasi from '@/components/kabuk/varlik/venthub-kilit-yatay-tamrenk-koyu.svg'
import { AUTH_ANAHTARLARI, type AuthAnahtari, type AuthMetni } from './auth-tipler'

/**
 * Giriş ekranlarının metni (STS-57, kural 7): YALNIZ sunucuda (sayfa) çağrılır; sözlükten çözülür, düz metin `m` olarak 'use client' formlara
 * prop geçer. 'use client' dosyalar bu modülü içe ALMAZ (sözlük istemci paketine sızmasın, INV-YENI-SITE-SOZLUK-3); anahtar listesi ve türler
 * `auth-tipler.ts`tedir.
 */
export function authMetni(dil: Dil): AuthMetni {
  const s = sozluk(dil)
  return Object.fromEntries(AUTH_ANAHTARLARI.map((a: AuthAnahtari) => [a, s[a]])) as Record<AuthAnahtari, string>
}

/** Next içe aktarımı `{src}`, vitest düz adres verir. Sayfada çözülür, istemciye düz adres olarak geçer. */
export const MARKA_LOGOSU: string = typeof kilitKoyuDosyasi === 'string' ? kilitKoyuDosyasi : (kilitKoyuDosyasi as { src: string }).src

/** `next` sorgusu: dizi gelirse ilki; yalnız aldığını döndürür, doğrulama eylemin işidir. Boşsa null. */
export function sonrakiDeger(ham: string | string[] | undefined): string | null {
  const d = Array.isArray(ham) ? ham[0] : ham
  return d === undefined || d === '' ? null : d
}
