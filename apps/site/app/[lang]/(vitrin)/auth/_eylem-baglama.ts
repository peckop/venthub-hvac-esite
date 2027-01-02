'use server'

import type {
  GirisDurumu,
  GoogleDurumu,
  KayitDurumu,
  SifremiUnuttumDurumu,
  SifreYenileDurumu,
} from '@/lib/yetki/auth-sozlesmesi'

import { giris, google, kayit, sifremiUnuttum, sifreYenile } from './eylemler'

/**
 * Giriş ekranlarının eylem bağı: EKRANLARIN BAĞLANDIĞI TEK YER (STS-57; ALT-371 aşama 2b). Gövdeler `./eylemler`'e (ALTYAPI'nın sunucu
 * eylemleri) devredilir; sayfalar `auth-sozlesmesi.ts` imzasına bağlıdır ve bu içe aktarmaları (`girisEylemi` vb.) değiştirmez.
 * SAHTE BAŞARI YOK: kayıt aşama 3'e dek `eylemler.kayit` içinde `sunucu` hatası döner.
 *
 * STATİK İÇE AKTARMA: `auth.test.tsx` KVKK bekçisi bu dosyadaki `from './eylemler'` içe aktarmasını "kayıt gerçek uca bağlandı" sayar ve
 * formda onay kutusunu şart koşar (onay kutusu STS-64'te forma eklendi). Dinamik `import('./eylemler')` bekçiyi yazım biçimiyle atlatırdı.
 */

export async function girisEylemi(onceki: GirisDurumu, form: FormData): Promise<GirisDurumu> {
  return giris(onceki, form)
}

export async function kayitEylemi(): Promise<KayitDurumu> {
  return kayit()
}

export async function sifremiUnuttumEylemi(onceki: SifremiUnuttumDurumu, form: FormData): Promise<SifremiUnuttumDurumu> {
  return sifremiUnuttum(onceki, form)
}

export async function sifreYenileEylemi(onceki: SifreYenileDurumu, form: FormData): Promise<SifreYenileDurumu> {
  return sifreYenile(onceki, form)
}

export async function googleEylemi(onceki: GoogleDurumu, form: FormData): Promise<GoogleDurumu> {
  return google(onceki, form)
}
