'use server'

import { dilMi, VARSAYILAN_DIL } from '@/lib/dil'
import { cagiranBilgisi } from '@/lib/panel/kullanicilar/kimlik'
import { type DisaAktarIstegi, type DisaAktarSonucu, kullaniciDisaAktar, kullaniciOnKontrol } from '@/lib/panel/kullanicilar/disa-aktar'
import { pahaliEylemSiniri } from '@/lib/panel/liste/pahali-eylem-siniri'
import { type KullaniciSonucu, type TopluSonucu, kullaniciRolKaydet, kullaniciTopluRolKaydet } from '@/lib/panel/kullanicilar/yazma'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

import { csvMetniDilden } from './metin-dilden'

/**
 * Panel › Kullanıcılar sunucu eylemleri (STS-126). İNCE KABUK: kararlar `lib/panel/kullanicilar/` altındadır (DI'lı, çerezsiz testli). Dışa açık her işlev bir uç
 * noktadır ve HERHANGİ BİR İSTEMCİ ÇAĞIRABİLİR; bu yüzden:
 *  - ilk ifade `await panelKapisi()` (INV-YENI-SITE-PANEL-KAPI-1);
 *  - rol, kiracı ve kendi kimliğimiz YALNIZ doğrulanmış belirteçten gelir (`cagiranBilgisi`); düğmenin gizli olması yetki değildir, yalnız `super_admin` yazar ve indirir;
 *  - kiracı kimliği ve kendi kimliğimiz imzada YOKTUR (istemci veremez);
 *  - dönüş SABİT şekildir: ham hata metni ve SQL istemciye gitmez, yalnız kod.
 * Rol yazma TEK yoldan geçer (`rolKaydet` → `set_user_admin_role`). Dosya `'use server'` olduğundan yalnız async işlev dışa açılır.
 */

/** Tek kişinin rolünü kaydeder. */
export async function kaydetKullaniciRol(hedefId: string, yeniRol: string): Promise<KullaniciSonucu> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  return kullaniciRolKaydet(supabase, { ...(await cagiranBilgisi(supabase)), hedefId, yeniRol })
}

/** Seçilenlerin rolünü SIRALI kaydeder; sonuç "N başarılı, M başarısız" özetidir. */
export async function topluKullaniciRol(hedefIdler: string[], yeniRol: string): Promise<TopluSonucu> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  return kullaniciTopluRolKaydet(supabase, { ...(await cagiranBilgisi(supabase)), hedefIdler, yeniRol })
}

/** Kullanıcı CSV'si: önce denetim izi yazılır, iz yazılamazsa dosya verilmez. Dil istemciden gelir ama doğrulanır. */
export async function kullaniciCsvIndir(dil: string): Promise<DisaAktarSonucu> {
  await panelKapisi()
  return disaAktar(dil, 'csv')
}

/**
 * Kullanıcı Excel dosyası (STS-135): CSV ile AYNI kapı, aynı kolonlar, aynı iz-önce-dosya kuralı; yalnız biçim `.xlsx`. İçerik base64 metindir (ikili dosya
 * sunucu eylemi sınırından metin olarak geçer; istemci çözüp indirir).
 */
export async function kullaniciExcelIndir(dil: string, suzgec?: string): Promise<DisaAktarSonucu> {
  await panelKapisi()
  return disaAktar(dil, 'xlsx', suzgec)
}

/**
 * Kapı YOK: yalnız yukarıdaki iki dışa açık işlev çağırır ve ikisi de ilk ifadede kapıyı geçer. `suzgec` istemciden gelen HAM değerdir; izinli kodlara karşı
 * `kullaniciDisaAktar` içinde doğrulanır (bilinmeyen kod reddedilir, tüm liste verilmez).
 */
async function disaAktar(dil: string, bicim: 'csv' | 'xlsx', suzgec?: string): Promise<DisaAktarSonucu> {
  const gercekDil = dilMi(dil) ? dil : VARSAYILAN_DIL
  const supabase = await supabaseSunucuIstemcisi()
  const kim = await cagiranBilgisi(supabase)
  const istek: DisaAktarIstegi = { oturumRolu: kim.oturumRolu, kiraciId: kim.kiraciId, aktorId: kim.benimId, metin: csvMetniDilden(gercekDil), dil: gercekDil, bicim, suzgec }
  // PAHALI EYLEM SINIRI (URN-438): dar yetki ve süzgeç ön kontrolü SINIRDAN önce (yetkisiz ya da geçersiz istek kotadan yemez, kilit almaz);
  // sonra kullanıcı anahtarlı oran sınırı ve tek eşzamanlı eylem kilidi. Ret = `cok-istek` (okuma ve iz yok); fırlatma yolu eskisi gibi yukarı çıkar.
  const on = kullaniciOnKontrol(istek)
  if (on !== null) return on
  const sonuc = await pahaliEylemSiniri.calistir({ kiraciId: kim.kiraciId, aktorId: kim.benimId }, 'disa-aktar', (_k, sinyal) => kullaniciDisaAktar(supabase, istek, sinyal))
  if (sonuc.durum === 'tamam') return sonuc.deger
  // Süre aşımı (URN-439) yeni kod AÇMAZ: mevcut `okunamadi` (iz yazılmadan ya da dosya verilmeden).
  if (sonuc.durum === 'cok-istek') return { ok: false, hata: { kod: 'cok-istek' } }
  return { ok: false, hata: { kod: sonuc.durum === 'zaman-asimi' ? 'okunamadi' : 'yetkisiz' } }
}
