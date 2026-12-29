import { CEREZ_DEPO_ANAHTARI, CEREZ_SURUMU } from '@/components/kabuk/cerez-kayit'
import { SON_GEZ_ANAHTARI } from './son-gezilen'

/**
 * "Son baktıklarınız" yer tutucusu için boyama öncesi işaret (URN-336; ana sayfa açılış sıçraması, geçmişli ziyaretçide 0,286).
 *
 * Şerit tarayıcı kaydından (`localStorage['vh-son-gez']`) çizildiği için sunucu çıktısında YOKTUR; hidrasyondan sonra gelince kapağı ve
 * altındaki her şeyi aşağı iter (masaüstünde yaklaşık 458, telefonda 367 px). Çözüm: sayfa gövdesinin hemen başında çalışan bu küçük
 * satır içi betik, kayıt geçerli görünüyorsa `<html data-vh-son>` yazar; `app/globals.css` YALNIZ bu işaret varken yer tutucuya
 * (`[data-as-son-yer]`) şerit yüksekliği kadar `min-height` verir. Kayıt yoksa ya da bozuksa işaret konmaz ve HİÇ yer ayrılmaz.
 * Şerit çizilince (hidrasyon sonrası) yer tutucu kalkar, şerit aynı yerde devralır.
 *
 * Betik tek yerdedir (burası) ve `son-gez-on-isaret.test.ts` ile korunur. Betik veri YAZMAZ ve ağa çıkmaz; erişim hatası (gizli kip,
 * depo kapalı) sessizce işaretsiz kalır (try/catch). Geçerlilik ölçütü `sonGezilenleriCoz`un en gevşek parçasıdır: en az bir satırın
 * boş olmayan metin `sku`su var.
 */
export const SON_GEZ_ISARET_OZELLIGI = 'data-vh-son'

/** Yer tutucu öğenin işareti (`mahal-secici.tsx` basar, `globals.css` boyutlar). */
export const SON_GEZ_YER_OZELLIGI = 'data-as-son-yer'

export const SON_GEZ_ON_ISARET_BETIGI =
  // ALT-488: kayıt İŞLEVSEL çerez grubundandır; izin yoksa şerit çizilmeyeceği için yer de ayrılmaz (`kayitCoz` ile aynı koşul: güncel sürüm ve islevsel === true).
  "try{var i=JSON.parse(window.localStorage.getItem('" +
  CEREZ_DEPO_ANAHTARI +
  "')||'null');var h=i&&i.surum===" +
  CEREZ_SURUMU +
  "&&i.islevsel===true?window.localStorage.getItem('" +
  SON_GEZ_ANAHTARI +
  "'):null;if(h){var v=JSON.parse(h);if(Array.isArray(v)&&v.some(function(s){return !!s&&typeof s.sku==='string'&&s.sku!==''}))document.documentElement.setAttribute('" +
  SON_GEZ_ISARET_OZELLIGI +
  "','')}}catch(e){}"
