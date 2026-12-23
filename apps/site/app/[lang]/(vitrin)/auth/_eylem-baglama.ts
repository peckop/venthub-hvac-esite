'use server'

import type {
  GirisDurumu,
  GoogleDurumu,
  KayitDurumu,
  SifremiUnuttumDurumu,
  SifreYenileDurumu,
} from '@/lib/yetki/auth-sozlesmesi'

/**
 * Giriş ekranlarının eylem bağı: EKRANLARIN BAĞLANDIĞI TEK YER (STS-57). Uçlar henüz yok (ALT-371 aşama 2-3: `auth/eylemler.ts`,
 * ALTYAPI'nın dosyası); bu dosya onun yerine geçmez, yalnız ekranları dürüst tutar: her eylem `sunucu` hatası döner ve ekran
 * "şu an açılamıyor" der. SAHTE BAŞARI YOK, sahte oturum yok, istemci depolamada kilit yok (kilit sunucuda olacak, GS-19).
 * Uçlar yazılınca yalnız bu dosyanın gövdesi değişir: sayfalar `auth-sozlesmesi.ts` imzasına bağlıdır, bu içe aktarmaları değiştirmez.
 *
 * Çıkış sonrası bu dosya şifre, e-posta ya da belirteci günlüğe yazmaz (hiçbir şey okumaz).
 */

export async function girisEylemi(): Promise<GirisDurumu> {
  return { durum: 'hata', kod: 'sunucu' }
}

export async function kayitEylemi(): Promise<KayitDurumu> {
  return { durum: 'hata', kod: 'sunucu' }
}

export async function sifremiUnuttumEylemi(): Promise<SifremiUnuttumDurumu> {
  return { durum: 'hata', kod: 'sunucu' }
}

export async function sifreYenileEylemi(): Promise<SifreYenileDurumu> {
  return { durum: 'hata', kod: 'sunucu' }
}

export async function googleEylemi(): Promise<GoogleDurumu> {
  return { durum: 'hata', kod: 'sunucu' }
}
