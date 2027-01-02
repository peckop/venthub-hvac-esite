'use server'

import type { Dil } from '@/lib/dil'
import type { AdresAlanlari, FaturaProfiliAlanlari } from '@/lib/hesap/form-dogrulama'
import {
  adresFormuKaydet,
  adresKaldir,
  adresVarsayilanYap,
  faturaProfiliFormuKaydet,
  faturaProfiliKaldir,
  faturaProfiliVarsayilanYap,
  type FormSonucu,
} from '@/lib/hesap/form-islemleri'
import { type IadeEylemSonucu, iadeTalebiIslemi } from '@/lib/hesap/iade-islemleri'
import { izinGeriAlIslemi, izinVerIslemi } from '@/lib/hesap/izin-islemleri'
import { rizaMetinKaniti } from '@/lib/hesap/izin-metin'
import { hata } from '@/lib/hesap/ortak'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'

/**
 * Hesabım sunucu eylemleri (STS-27): ince kabuk. Mantık `lib/hesap/form-islemleri.ts`'tedir (DI'lı, DB'siz testli); burada yalnız
 * sunucu istemcisi kurulur ve çağrı devredilir. Kimlik ÇEREZDEKİ OTURUMDAN gelir (servis `auth.getUser` ile doğrular, `user_id`
 * süzgeci ve RLS asıl kapıdır); eylem bu yüzden `unknown` doğrulayan çekirdeğe ham girdiyi aynen verir. Her çağrı kendi istemcisini
 * kurar (modül düzeyinde istemci yok, kural 2). Dışa açık her işlev bir uç noktadır: yalnız bu dokuz işlev dışa açılır (altısı adres ve fatura, biri iade talebi ALT-409, ikisi iletişim izni, ALT-399).
 *
 * Panel kapısı (`panelKapisi`) BURADA YOK: bunlar müşteri eylemleridir (rol `user` dahil her oturum), panel rotası değil.
 * Ortam eksikliği gibi kurulum hatasında eylem reddedilir; arayüz bunu ağ metnine çevirir (ham hata kullanıcıya gitmez).
 */

/**
 * Ölçüm ortamı açıkken (yerel, `VENTHUB_OLCUM_HESAP=dolu|bos`; kapı `lib/hesap-olcum`) eylem GERÇEK istemci kurmadan reddedilir: ölçüm oturumu sahtedir,
 * ama çerezde gerçek bir oturum varsa yazım canlı veritabanına giderdi. Dinamik içe alma `NODE_ENV !== 'production'` koşulunun İÇİNDEDİR: üretim
 * derlemesinde koşul sabit yanlıştır ve ölçüm modülü pakete GİRMEZ (`ortam.test.ts` bu bağı kaynakta kilitler).
 */
async function olcumAcik(): Promise<boolean> {
  if (process.env.NODE_ENV !== 'production') {
    const { olcumAcikMi } = await import('@/lib/hesap-olcum/ortam')
    return olcumAcikMi()
  }
  return false
}

export async function adresKaydetEylemi(girdi: { id?: string; alanlar: AdresAlanlari }): Promise<FormSonucu> {
  if (await olcumAcik()) return hata('veri_hatasi')
  return adresFormuKaydet(await supabaseSunucuIstemcisi(), girdi)
}

export async function adresSilEylemi(id: string): Promise<FormSonucu> {
  if (await olcumAcik()) return hata('veri_hatasi')
  return adresKaldir(await supabaseSunucuIstemcisi(), id)
}

export async function adresVarsayilanYapEylemi(tur: 'shipping' | 'billing', id: string): Promise<FormSonucu> {
  if (await olcumAcik()) return hata('veri_hatasi')
  return adresVarsayilanYap(await supabaseSunucuIstemcisi(), tur, id)
}

export async function faturaProfiliKaydetEylemi(girdi: { id?: string; alanlar: FaturaProfiliAlanlari }): Promise<FormSonucu> {
  if (await olcumAcik()) return hata('veri_hatasi')
  return faturaProfiliFormuKaydet(await supabaseSunucuIstemcisi(), girdi)
}

export async function faturaProfiliSilEylemi(id: string): Promise<FormSonucu> {
  if (await olcumAcik()) return hata('veri_hatasi')
  return faturaProfiliKaldir(await supabaseSunucuIstemcisi(), id)
}

export async function faturaProfiliVarsayilanYapEylemi(id: string): Promise<FormSonucu> {
  if (await olcumAcik()) return hata('veri_hatasi')
  return faturaProfiliVarsayilanYap(await supabaseSunucuIstemcisi(), id)
}

/**
 * İade talebi (ALT-409, TSR-255): istemci yalnız sipariş, kalem, miktar, neden (altı sabit kod) ve açıklama yollar. Durum, tutar, yönetici notu,
 * kullanıcı ve tenant yollanamaz (katı şema reddeder); kimlik oturumdan, ürün adı kalemden okunur, miktar ve sahiplik sunucuda yeniden doğrulanır.
 */
export async function iadeTalebiEylemi(girdi: unknown): Promise<IadeEylemSonucu> {
  if (await olcumAcik()) return hata('veri_hatasi')
  return iadeTalebiIslemi(await supabaseSunucuIstemcisi(), girdi)
}

/**
 * İletişim izni (ALT-399): istemci yalnız `tur` (ve vermede `dil`) yollar; kullanıcı kimliği DB'de `auth.uid()`, zaman `now()`, kaynak sabit `hesap`, metin sürümü ve özeti
 * SUNUCUDA sözlükten hesaplanır (`izin-islemleri.ts`). Fazladan alan reddedilir.
 */
export async function izinVerEylemi(girdi: { tur: 'sepet_hatirlatma'; dil: Dil }): Promise<FormSonucu> {
  if (await olcumAcik()) return hata('veri_hatasi')
  return izinVerIslemi(await supabaseSunucuIstemcisi(), girdi, rizaMetinKaniti)
}

export async function izinGeriAlEylemi(girdi: { tur: 'sepet_hatirlatma' }): Promise<FormSonucu> {
  if (await olcumAcik()) return hata('veri_hatasi')
  return izinGeriAlIslemi(await supabaseSunucuIstemcisi(), girdi)
}
