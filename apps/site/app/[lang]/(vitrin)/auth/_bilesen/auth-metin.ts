/// <reference types="next/image-types/global" />
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import kilitKoyuDosyasi from '@/components/kabuk/varlik/venthub-kilit-yatay-tamrenk-koyu.svg'

/**
 * Giriş ekranlarının metni (STS-57, kural 7): sunucuda sözlükten çözülür, düz metin olarak 'use client' formlara geçer
 * ('use client' dosya `i18n/` içe almaz). Sayfa yalnız bu listedeki anahtarları taşır; eksik anahtar testte kırmızıdır.
 */
export const AUTH_ANAHTARLARI = [
  'tx.e_anasayfa',
  'pn.konum',
  'gr.baslik',
  'gr.eposta',
  'gr.eposta-ph',
  'gr.sifre',
  'gr.sifre-ph',
  'gr.giris-yap',
  'gr.uye',
  'gr.unuttum',
  'gr.marka-alt',
  'gr.marka-dip',
  'gr.a1-b',
  'gr.h-bos',
  'gr.h-eposta',
  'gr.h-giris',
  'gr.h-sunucu',
  'gr.h-cok-deneme',
  'gr.h-baglanti',
  'hs.baslik',
  'hs.google',
  'hs.ya-da',
  'hs.kayit',
  'hs.kayit-et',
  'hs.ad',
  'hs.giris',
  'sy.baslik',
  'sy.ipucu',
  'sy.yeni-ph',
  'sy.tekrar',
  'sy.tekrar-ph',
  'sy.kaydet',
  'sy.geri',
  'sy.basari-b',
  'sy.basari-a',
  'sy.girise-git',
  'sy.suresi-b',
  'sy.suresi-a',
  'sy.yeni-bag',
  'sy.destek',
  'sy.h-kisa',
  'sy.h-ayni',
  'sy.a1-a',
  'sy.a1-b',
  'sy.a2-a',
  'sy.a2-b',
  'sy.a3-a',
  'sy.a3-b',
  'auth.h-ad',
  'auth.h-sifre-kural',
  'auth.sifre-kural-baslik',
  'auth.kural-uzunluk',
  'auth.kural-kucuk',
  'auth.kural-buyuk',
  'auth.kural-rakam',
  'auth.kural-sembol',
  'auth.kural-eksik',
  'auth.kayit-gonderildi',
  'auth.unuttum-ac',
  'auth.unuttum-gonderildi',
] as const

export type AuthAnahtari = (typeof AUTH_ANAHTARLARI)[number]
export type AuthMetni = Readonly<Record<AuthAnahtari, string>>

export function authMetni(dil: Dil): AuthMetni {
  const s = sozluk(dil)
  return Object.fromEntries(AUTH_ANAHTARLARI.map((a) => [a, s[a]])) as Record<AuthAnahtari, string>
}

/** Marka adı özel addır (sözlük metni değil); alt bilgi ve üst bant da aynı sabiti kullanır. */
export const MARKA_ADI = 'VentHub'

/** Next içe aktarımı `{src}`, vitest düz adres verir. */
export const MARKA_LOGOSU: string = typeof kilitKoyuDosyasi === 'string' ? kilitKoyuDosyasi : (kilitKoyuDosyasi as { src: string }).src

/** `next` sorgusu: dizi gelirse ilki; yalnız aldığını döndürür, doğrulama eylemin işidir. Boşsa null. */
export function sonrakiDeger(ham: string | string[] | undefined): string | null {
  const d = Array.isArray(ham) ? ham[0] : ham
  return d === undefined || d === '' ? null : d
}
