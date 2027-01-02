#!/usr/bin/env node
/**
 * Kart numarası kalıpları: TEK KAYNAK (ARC-412).
 *
 * Önceden dokuz yerde ayrı yazılmıştı ve ayrışmıştı (kart-kapat `I18-7` yakalamıyordu,
 * siradaki-kart-no `2026-12` başlığını kart sayıyordu, kancaların ön ek listesi iki kopyaydı).
 * Kalıplar yalnız burada tanımlanır; tüketici fabrikadan RegExp alır (global bayrakta lastIndex paylaşımı olmasın diye
 * her çağrı yeni nesne verir). Tüm kalıplar sınırlı niceleyicilidir (iç içe niceleyici yok): uzun girdide doğrusal süre.
 *
 *  - bilinenNo: serbest metinde YALNIZ bilinen departman önekleri (`UTF-8`, `SHA-256` kart sayılmaz). Kancalar kullanır.
 *  - aramaNo: serbest metinde büyük harfli her `ÖNEK-n` (bilinmeyen pano önekleri de). Denetim betikleri kullanır.
 *  - baslikNo: başlığın BAŞINDAKİ numara (yakalama grubu 1). `3D` yalnız uc3d=true ile (varsayılan Kokpit DEPARTMAN_BASLIGI ile aynı).
 *  - TAM_NO: yalnız numaradan oluşan dize (büyük harfe çevrilmiş girdi için).
 */

// docs/standards/is-kayit-duzeni-standard.md departman önekleri + Linear'dan taşınan REC.
const ONEKLER = Object.freeze(['OPS', 'ARC', 'HRT', 'URN', 'YTN', 'REC', 'ALT', 'ADM', 'KTL', 'SEO', 'EDG', 'BLG', 'TSR', 'DIL', 'MRK', 'MVZ', 'STS', 'TKP', 'MHS', 'I18', '3D'])

const SAYI = '\\d{1,5}'
const ARAMA_ONEK = '[A-Z][A-Z0-9]{1,5}'
const BASLIK_ONEK = '[A-Za-zÇĞİÖŞÜçğıöşü][A-Za-zÇĞİÖŞÜçğıöşü0-9]{1,5}'

/** Bilinen önekli numara, sözcük sınırlı. `bayrak` örn. 'g'. */
function bilinenNo(bayrak = '') {
  return new RegExp(`\\b(?:${ONEKLER.join('|')})-${SAYI}\\b`, bayrak)
}

/** Büyük harfli `ÖNEK-n` (grup 1 = numara). `sonek` örn. '[a-z]?' (ALT-37e gibi harf sonekli alt kartlar). */
function aramaNo(bayrak = 'g', sonek = '') {
  return new RegExp(`\\b(${ARAMA_ONEK}-${SAYI}${sonek})\\b`, bayrak)
}

/**
 * Başlık başındaki numara (grup 1). `bitis`: numaradan sonra ne gelemez; varsayılan rakam.
 * `uc3d`: `3D-n` de kabul edilir (numara sayaçları ve denetim için); varsayılan kapalı = Kokpit DEPARTMAN_BASLIGI ile aynı.
 */
function baslikNo(bitis = '(?!\\d)', uc3d = false) {
  return new RegExp(`^\\s*((?:${BASLIK_ONEK}${uc3d ? '|3[Dd]' : ''})-${SAYI})${bitis}`)
}

const TAM_NO = new RegExp(`^(?:${BASLIK_ONEK}|3[Dd])-${SAYI}$`)

module.exports = { ONEKLER, bilinenNo, aramaNo, baslikNo, TAM_NO }
