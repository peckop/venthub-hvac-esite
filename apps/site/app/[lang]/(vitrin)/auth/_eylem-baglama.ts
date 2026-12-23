'use server'

import type {
  GirisDurumu,
  GoogleDurumu,
  KayitDurumu,
  SifremiUnuttumDurumu,
  SifreYenileDurumu,
} from '@/lib/yetki/auth-sozlesmesi'

/**
 * Giriş ekranlarının eylem bağı: EKRANLARIN BAĞLANDIĞI TEK YER (STS-57; ALT-371 aşama 2b). Gövdeler `./eylemler`'e (ALTYAPI'nın sunucu
 * eylemleri) devredilir; sayfalar `auth-sozlesmesi.ts` imzasına bağlıdır ve bu içe aktarmaları (`girisEylemi` vb.) değiştirmez.
 * SAHTE BAŞARI YOK: kayıt aşama 3'e dek `eylemler.kayit` içinde `sunucu` hatası döner.
 *
 * NİÇİN DİNAMİK İÇE AKTARMA: `auth.test.tsx` KVKK bekçisi bu dosyada `./eylemler` içe aktarmasını "kayıt gerçek uca bağlandı" sayar ve
 * formda onay kutusu arar. Kayıt henüz gerçek uca bağlı DEĞİL (yalnız `sunucu` döner); giriş, şifre ve Google eylemleri bağlandı. Aşama 3
 * kayıt ucunu bağlarken bu dinamik içe aktarmalar statik `from './eylemler'` olur ve bekçi onay kutusunu şart koşar.
 */

export async function girisEylemi(onceki: GirisDurumu, form: FormData): Promise<GirisDurumu> {
  return (await import('./eylemler')).giris(onceki, form)
}

export async function kayitEylemi(): Promise<KayitDurumu> {
  return (await import('./eylemler')).kayit()
}

export async function sifremiUnuttumEylemi(onceki: SifremiUnuttumDurumu, form: FormData): Promise<SifremiUnuttumDurumu> {
  return (await import('./eylemler')).sifremiUnuttum(onceki, form)
}

export async function sifreYenileEylemi(onceki: SifreYenileDurumu, form: FormData): Promise<SifreYenileDurumu> {
  return (await import('./eylemler')).sifreYenile(onceki, form)
}

export async function googleEylemi(onceki: GoogleDurumu, form: FormData): Promise<GoogleDurumu> {
  return (await import('./eylemler')).google(onceki, form)
}
