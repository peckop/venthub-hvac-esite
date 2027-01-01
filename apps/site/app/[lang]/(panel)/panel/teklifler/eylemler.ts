'use server'

import { dilMi, VARSAYILAN_DIL } from '@/lib/dil'
import { type CariSonucu, cariOlustur } from '@/lib/panel/teklifler/cari-olustur'
import { type DisaAktarSonucu, teklifDisaAktar } from '@/lib/panel/teklifler/disa-aktar'
import { cagiranBilgisi } from '@/lib/panel/teklifler/kimlik'
import { csvMetniDilden } from '@/lib/panel/teklifler/metin'
import { type Okuma, type YerOzeti, type YetkiliOzeti, yerleriOku, yetkilileriOku } from '@/lib/panel/teklifler/musteri-okuma'
import { sorumluyuZorla } from '@/lib/panel/teklifler/sorumlu-kurali'
import { type TaslakGuncelleSonucu, type TaslakSurumSonucu, taslakGuncelle, taslakSurumuOku } from '@/lib/panel/teklifler/taslak-guncelle'
import { manuelTaslakAc, type TaslakSonucu } from '@/lib/panel/teklifler/taslak-yazma'
import { type UrunAramaSonucu, urunAra } from '@/lib/panel/teklifler/urun-arama'
import { type YetkiliSonucu, yetkiliEkle } from '@/lib/panel/teklifler/yetkili-ekle'
import { type AdayOkumasi, type SorumluSonucu, sorumluAdaylariOku, sorumluAta } from '@/lib/panel/teklifler/sorumlu-yazma'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

/**
 * Panel › Satış › Teklifler sunucu eylemi (STS-141): YALNIZ CSV. İNCE KABUK: kararlar `lib/panel/teklifler/disa-aktar.ts`'tedir (DI'lı, çerezsiz testli).
 * Dışa açık her işlev bir uç noktadır ve HERHANGİ BİR İSTEMCİ ÇAĞIRABİLİR; bu yüzden:
 *  - ilk ifade `await panelKapisi()` (INV-YENI-SITE-PANEL-KAPI-1);
 *  - rol, kiracı ve kendi kimliğimiz YALNIZ doğrulanmış belirteçten gelir (`cagiranBilgisi`); düğmenin gizli olması yetki değildir;
 *  - kiracı ve kimlik imzada YOKTUR (istemci veremez); dil istemciden gelir ama doğrulanır; süzgeç (hızlı görünüm, tarih, kaynak, durum, arama) istemciden gelir ve
 *    `teklifDisaAktar`ta doğrulanır (geçersizse ret); arama metni yalnız bu çağrının gövdesindedir, sunucuda uygulanır, izde ve adreste YOKTUR;
 *  - dönüş SABİT şekildir: ham hata metni ve SQL istemciye gitmez, yalnız kod.
 * Yazma eylemleri: `teklifSorumluAta` (STS-154; YALNIZ `quote_sorumlu_ata`), `teklifTaslakAc` (STS-169; YALNIZ `quote_manual_taslak_olustur`) ve `teklifTaslakGuncelle` (STS-177; YALNIZ `quote_manual_taslak_guncelle`);
 * kapı (yetki, kiracı, hedef personel, denetim) işlevlerin içindedir. `teklifTaslakSurumu` yalnız okur (teklifin `updated_at` sürümü, metin). Gönder, Kabul, Siparişe, Revize,
 * Kayıp, İptal, Sil bu dilimde kapalıdır. Dosya `'use server'` olduğundan yalnız async işlev dışa açılır.
 */
export async function teklifCsvIndir(dil: string, suzgec?: unknown, secili?: unknown): Promise<DisaAktarSonucu> {
  await panelKapisi()
  const gercekDil = dilMi(dil) ? dil : VARSAYILAN_DIL
  const supabase = await supabaseSunucuIstemcisi()
  const kim = await cagiranBilgisi(supabase)
  // `secili` (toplu Dışa aktar: seçili kimlikler) de HAM değerdir: dizi, kimlik biçimi, sayı sınırı ve kiracı süzgeci `teklifDisaAktar`ta uygulanır.
  // `suzgec` istemciden gelen HAM değerdir (ekranda süzülen küme; arama metni dahil): burada yorumlanmaz, `teklifDisaAktar` kapalı kümelere karşı doğrular, geçersizse reddeder.
  return teklifDisaAktar(supabase, { oturumRolu: kim.oturumRolu, kiraciId: kim.kiraciId, aktorId: kim.benimId, metin: csvMetniDilden(gercekDil), dil: gercekDil, suzgec, secili })
}

/**
 * Seçili tekliflerin sorumlusunu atar (prototip 170: Ata). Kapı ilk ifade; kiracı ve kimlik imzada YOKTUR (işlev oturumdan çözer, kural 12). Girdi `unknown` gibi doğrulanır
 * (`sorumluAta`): UUID olmayan kimlik RPC'ye gitmez. Dönüş sabit şekil: yalnız kod, ham hata metni yok.
 */
export async function teklifSorumluAta(teklifler: readonly string[], kullanici: string): Promise<SorumluSonucu> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  return sorumluAta(supabase, { teklifler, kullanici })
}

/** Atama panelinin aday listesi (prototip 172). Kiracı yalnız doğrulanmış belirteçten gelir. */
export async function teklifSorumluAdaylari(): Promise<AdayOkumasi> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  const kim = await cagiranBilgisi(supabase)
  return sorumluAdaylariOku(supabase, kim.kiraciId)
}

/**
 * "Yeni teklif" Kaydet (STS-169): elle teklif TASLAĞI açar. YALNIZ `quote_manual_taslak_olustur` (kapı işlevin içinde: `erp_yetki_alan_k('teklif','ekle')`, kiracı canlı profilden).
 * Girdi HAM değerdir: `manuelTaslakAc` işlevle aynı sınırlarda doğrular, geçersiz girdi RPC'ye gitmez. Kiracı ve açan kimlik imzada YOKTUR (istemci veremez).
 * SORUMLU kuralı sunucudadır: oturum rolü yönetici (`super_admin`/`admin`) değilse istekteki `sorumlu_id` çağıranın kendi kimliğiyle DEĞİŞTİRİLİR (rol yalnız belirteçten, kural 12).
 * Dönüş sabit şekil: kimlik ya da kod.
 */
export async function teklifTaslakAc(girdi: unknown): Promise<TaslakSonucu> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  const kim = await cagiranBilgisi(supabase)
  return manuelTaslakAc(supabase, sorumluyuZorla(girdi, kim))
}

/**
 * Mevcut elle teklif TASLAĞINI günceller (STS-177). YALNIZ `quote_manual_taslak_guncelle` (kapı işlevin içinde: `erp_yetki_alan_k('teklif','degistir')`, kiracı canlı profilden, yalnız taslak,
 * yönetici ya da sorumlu). Girdi HAM değerdir: `taslakGuncelle` işlevle aynı sınırlarda doğrular (sürüm METİN, başlıkta açık liste, `cari_id`/`sorumlu_id`/`contact_*` reddedilir); geçersiz girdi RPC'ye gitmez.
 * Kiracı ve kimlik imzada YOKTUR (işlev oturumdan çözer, kural 12). Dönüş sabit şekil: kimlik + yeni sürüm metni ya da kod (ham hata metni yok).
 */
export async function teklifTaslakGuncelle(girdi: unknown): Promise<TaslakGuncelleSonucu> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  return taslakGuncelle(supabase, girdi)
}

/** Kayıt ekranının `beklenen_surum` kaynağı: teklifin güncel `updated_at` değeri METİN olarak (Date'e çevrilmez). Kiracı yalnız doğrulanmış belirteçten; başka kiracının teklifi `bulunamadi`. */
export async function teklifTaslakSurumu(teklifId: unknown): Promise<TaslakSurumSonucu> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  const kim = await cagiranBilgisi(supabase)
  return taslakSurumuOku(supabase, kim.kiraciId, teklifId)
}

/**
 * "Yeni teklif" › "+ yeni cari" (STS-169): YALNIZ `cari_yetkili_ile_olustur` (kapı işlevin içinde: `erp_yetki_k('cari','ekle')`; doğrudan INSERT yok). Girdi HAM değerdir, çekirdek işlevle aynı
 * sınırlarda doğrular. Kiracı imzada YOKTUR. Dönüş sabit şekil: kimlikler ya da kod.
 */
export async function teklifCariOlustur(girdi: unknown): Promise<CariSonucu> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  return cariOlustur(supabase, girdi)
}

/**
 * "Yeni teklif" › Yetkili "+" (STS-169): mevcut cariye yetkili ekler (servis katmanından doğrudan `cari_yetkili` ekleme; yetki ve kiracı kapısı veritabanı politikasındadır).
 * `panelKapisi` ilk ifade. Kiracı YALNIZ doğrulanmış belirteçten çözülür (imzada yok); `cari_id` serviste kiracıda ve okunabilir cariler arasında doğrulanır. Dönüş sabit şekil.
 */
export async function teklifYetkiliEkle(cariId: unknown, girdi: unknown): Promise<YetkiliSonucu> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  const kim = await cagiranBilgisi(supabase)
  return yetkiliEkle(supabase, kim.kiraciId, cariId, girdi)
}

/** Cari seçilince yetkilileri okur (prototip "Yetkili"). Kiracı yalnız belirteçten; yazı ham gider, doğrulama serviste (geçersiz kimlik ağa çıkmaz). */
export async function teklifYetkilileri(cariId: unknown): Promise<Okuma<readonly YetkiliOzeti[]>> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  const kim = await cagiranBilgisi(supabase)
  return yetkilileriOku(supabase, kim.kiraciId, cariId)
}

/** Proje seçilince (ya da temizlenince) yerleri okur (prototip "Yer"). Kiracı yalnız belirteçten. */
export async function teklifYerleri(projeId: unknown): Promise<Okuma<readonly YerOzeti[]>> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  const kim = await cagiranBilgisi(supabase)
  return yerleriOku(supabase, kim.kiraciId, projeId)
}

/** "Yeni teklif" hızlı ürün ekleme (prototip TB-7): kiracıdaki ürünlerde ara. Kiracı yalnız doğrulanmış belirteçten gelir; maliyet sütunları okunmaz. */
export async function teklifUrunAra(yazi: unknown): Promise<UrunAramaSonucu> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  const kim = await cagiranBilgisi(supabase)
  return urunAra(supabase, kim.kiraciId, yazi)
}
