'use server'

import { dilMi, VARSAYILAN_DIL } from '@/lib/dil'
import { adresiOku } from '@/lib/panel/liste/adres'
import { pahaliEylemSiniri, pahaliRet } from '@/lib/panel/liste/pahali-eylem-siniri'
import { seciliDisaAktar, type SeciliDisaAktarIstegi, type SeciliDisaAktarSonucu, seciliOnKontrol } from '@/lib/panel/liste/secili-disa-aktar'
import type { KimlikSonucu } from '@/lib/panel/liste/tipler'
import { cagiranBilgisi } from '@/lib/panel/teklifler/kimlik'
import { seciliUrunDosyaSatirlari } from '@/lib/panel/urunler/secili-okuma'
import type { UrunSatiri } from '@/lib/panel/urunler/tipler'
import { seciliSerileriOku } from '@/lib/panel/urunler/seri-okuma'
import type { SeriSatiri } from '@/lib/panel/urunler/seri-tipler'
import { urunSorgusu } from '@/lib/panel/urunler/esleme'
import { urunKimlikleriOku } from '@/lib/panel/urunler/okuma'
import { seriSorgusu } from '@/lib/panel/urunler/seri-esleme'
import { seriKimlikleriOku } from '@/lib/panel/urunler/seri-okuma'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

/**
 * Ürünler ve Seriler "Süzgece uyan N satırın hepsini seç" kimlik eylemleri (URN-435). İNCE KABUK: karar `lib/panel/urunler/okuma.ts` ve `seri-okuma.ts`'tedir (DI'lı, testli).
 * Dışa açık her işlev bir uç noktadır ve HERHANGİ BİR İSTEMCİ ÇAĞIRABİLİR; bu yüzden:
 *  - ilk ifade `await panelKapisi()`;
 *  - KİRACI KİMLİĞİ İMZADA YOKTUR: liste okumasıyla AYNI yoldan (`kiraciKimligiOku`: doğrulanmış belirteç `app_metadata.tenant_id`) çözülür (kural 12);
 *  - `sorgu` istemciden gelen HAM metindir: sayfadaki gibi `adresiOku` + `urunSorgusu`/`seriSorgusu` beyaz listesinden geçer, bilinmeyen parametre sonucu etkilemez;
 *  - dönüş SABİT şekil (`KimlikSonucu`): yalnız kimlik, ham hata ve kiracı kimliği istemciye gitmez; fırlatma yoktur.
 *  - PAHALI EYLEM SINIRI (URN-437): kapıdan ve kimlikten (`cagiranBilgisi`, belirteç) sonra, ilk okumadan ÖNCE `pahaliEylemSiniri` (kullanıcı anahtarlı kayan pencere + aynı anda en çok 1 eylem);
 *    ret = `{ ok:false, hata:'cok-istek' }`, ne okuma ne iz. Kiracı, geri çağrıya sınırın aldığı belirteç kimliğiyle gelir (ikinci doğrulama yok); kimlik çözülemezse iş hiç çağrılmaz, `okunamadi` döner.
 *    Dışa aktarmada yetki ve seçim biçimi/üst sınırı (`seciliOnKontrol`, G/Ç yok) sınırdan ÖNCE koşar: geçersiz istek kotadan yemez.
 * Dosya `'use server'` olduğundan yalnız async işlev dışa açılır.
 */

/** Ürünler (model) listesinin süzgecine uyan bütün model kimlikleri. */
export async function urunKimlikleriniOku(sorgu: string): Promise<KimlikSonucu> {
  await panelKapisi()
  try {
    const supabase = await supabaseSunucuIstemcisi()
    const kim = await cagiranBilgisi(supabase)
    const sonuc = await pahaliEylemSiniri.calistir({ kiraciId: kim.kiraciId, aktorId: kim.benimId }, 'kimlik', (k, sinyal) =>
      urunKimlikleriOku(supabase, k.kiraciId, urunSorgusu(adresiOku(typeof sorgu === 'string' ? sorgu : '')), sinyal),
    )
    return sonuc.durum === 'tamam' ? sonuc.deger : pahaliRet(sonuc)
  } catch {
    return { ok: false, hata: 'okunamadi' }
  }
}

/** Seri seviyesi listesinin süzgecine uyan bütün seri kimlikleri; sıra için dil doğrulanır. */
export async function seriKimlikleriniOku(sorgu: string, dil: string): Promise<KimlikSonucu> {
  await panelKapisi()
  try {
    const gercekDil = dilMi(dil) ? dil : VARSAYILAN_DIL
    const supabase = await supabaseSunucuIstemcisi()
    const kim = await cagiranBilgisi(supabase)
    const sonuc = await pahaliEylemSiniri.calistir({ kiraciId: kim.kiraciId, aktorId: kim.benimId }, 'kimlik', (k, sinyal) =>
      seriKimlikleriOku(supabase, k.kiraciId, seriSorgusu(adresiOku(typeof sorgu === 'string' ? sorgu : ''), gercekDil === 'en' ? 'en' : 'tr'), sinyal),
    )
    return sonuc.durum === 'tamam' ? sonuc.deger : pahaliRet(sonuc)
  } catch {
    return { ok: false, hata: 'okunamadi' }
  }
}

/**
 * SEÇİLİ modellerin dışa aktarması (URN-435; ALT-476 iz yazan yuva kalıbı). Kapı ilk ifade; rol, kiracı ve kendi kimliğimiz YALNIZ doğrulanmış belirteçten gelir (`cagiranBilgisi`);
 * seçili kimlikler HAM değerdir ve `seciliDisaAktar`ta biçim ve üst sınıra karşı doğrulanır (ret = ne okuma ne iz). Kayıtlar yalnız bu kiracının RPC'sinden gelir; iz yazılamazsa
 * kayıt (dosya) yoktur. Dönüş SABİT şekil: ham hata ve kiracı kimliği istemciye gitmez; fırlatma yoktur.
 */
export async function urunSecilileriDisaAktar(kimlikler: unknown, dil: string): Promise<SeciliDisaAktarSonucu<UrunSatiri>> {
  await panelKapisi()
  try {
    const gercekDil = dilMi(dil) && dil === 'en' ? 'en' : 'tr'
    const supabase = await supabaseSunucuIstemcisi()
    const kim = await cagiranBilgisi(supabase)
    const istek: SeciliDisaAktarIstegi<UrunSatiri> = {
      oturumRolu: kim.oturumRolu,
      kiraciId: kim.kiraciId,
      aktorId: kim.benimId,
      secili: kimlikler,
      tablo: 'katalog_model',
      liste: 'Urunler',
      oku: (s, kiraci, ids, sinyal) => seciliUrunDosyaSatirlari(s, kiraci, ids, gercekDil, sinyal),
    }
    // Ucuz ön kontrol (yetki, biçim, 10.000 sınırı) SINIRDAN önce: geçersiz istek kotadan yemez ve kilit almaz.
    const on = seciliOnKontrol(istek)
    if (on !== null) return on
    const sonuc = await pahaliEylemSiniri.calistir({ kiraciId: kim.kiraciId, aktorId: kim.benimId }, 'disa-aktar', (_k, sinyal) => seciliDisaAktar(supabase, istek, sinyal))
    return sonuc.durum === 'tamam' ? sonuc.deger : pahaliRet(sonuc)
  } catch {
    return { ok: false, hata: 'okunamadi' }
  }
}

/** SEÇİLİ serilerin dışa aktarması: `urunSecilileriDisaAktar` ile aynı güvence; kayıtlar `katalog_aile`'den (kiracı süzgeçli) okunur. */
export async function seriSecilileriDisaAktar(kimlikler: unknown): Promise<SeciliDisaAktarSonucu<SeriSatiri>> {
  await panelKapisi()
  try {
    const supabase = await supabaseSunucuIstemcisi()
    const kim = await cagiranBilgisi(supabase)
    const istek: SeciliDisaAktarIstegi<SeriSatiri> = { oturumRolu: kim.oturumRolu, kiraciId: kim.kiraciId, aktorId: kim.benimId, secili: kimlikler, tablo: 'katalog_aile', liste: 'Seriler', oku: seciliSerileriOku }
    const on = seciliOnKontrol(istek)
    if (on !== null) return on
    const sonuc = await pahaliEylemSiniri.calistir({ kiraciId: kim.kiraciId, aktorId: kim.benimId }, 'disa-aktar', (_k, sinyal) => seciliDisaAktar(supabase, istek, sinyal))
    return sonuc.durum === 'tamam' ? sonuc.deger : pahaliRet(sonuc)
  } catch {
    return { ok: false, hata: 'okunamadi' }
  }
}
