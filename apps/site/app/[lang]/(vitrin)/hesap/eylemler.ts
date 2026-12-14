'use server'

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
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'

/**
 * Hesabım sunucu eylemleri (STS-27): ince kabuk. Mantık `lib/hesap/form-islemleri.ts`'tedir (DI'lı, DB'siz testli); burada yalnız
 * sunucu istemcisi kurulur ve çağrı devredilir. Kimlik ÇEREZDEKİ OTURUMDAN gelir (servis `auth.getUser` ile doğrular, `user_id`
 * süzgeci ve RLS asıl kapıdır); eylem bu yüzden `unknown` doğrulayan çekirdeğe ham girdiyi aynen verir. Her çağrı kendi istemcisini
 * kurar (modül düzeyinde istemci yok, kural 2). Dışa açık her işlev bir uç noktadır: yalnız bu altı işlev dışa açılır.
 *
 * Panel kapısı (`panelKapisi`) BURADA YOK: bunlar müşteri eylemleridir (rol `user` dahil her oturum), panel rotası değil.
 * Ortam eksikliği gibi kurulum hatasında eylem reddedilir; arayüz bunu ağ metnine çevirir (ham hata kullanıcıya gitmez).
 */

export async function adresKaydetEylemi(girdi: { id?: string; alanlar: AdresAlanlari }): Promise<FormSonucu> {
  return adresFormuKaydet(await supabaseSunucuIstemcisi(), girdi)
}

export async function adresSilEylemi(id: string): Promise<FormSonucu> {
  return adresKaldir(await supabaseSunucuIstemcisi(), id)
}

export async function adresVarsayilanYapEylemi(tur: 'shipping' | 'billing', id: string): Promise<FormSonucu> {
  return adresVarsayilanYap(await supabaseSunucuIstemcisi(), tur, id)
}

export async function faturaProfiliKaydetEylemi(girdi: { id?: string; alanlar: FaturaProfiliAlanlari }): Promise<FormSonucu> {
  return faturaProfiliFormuKaydet(await supabaseSunucuIstemcisi(), girdi)
}

export async function faturaProfiliSilEylemi(id: string): Promise<FormSonucu> {
  return faturaProfiliKaldir(await supabaseSunucuIstemcisi(), id)
}

export async function faturaProfiliVarsayilanYapEylemi(id: string): Promise<FormSonucu> {
  return faturaProfiliVarsayilanYap(await supabaseSunucuIstemcisi(), id)
}
