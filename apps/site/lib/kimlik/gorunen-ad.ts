/**
 * Görünen ad ve baş harf kuralı: TEK YER (STS-143). Vitrin bandı hesap simgesi, panel avatarı, mobil alt çubuk ve Hesabım rozeti aynı işlevi
 * çağırır; başka bir yerde baş harf çıkarılmaz. Saf işlevdir (React, `next/headers` ve tarayıcı bağımlılığı yok): sunucudan ve istemciden
 * içe alınabilir.
 *
 * Kural prototipin `basHarf` işlevidir (`kaynak/bundle.js`, "header hesap simgesi ve alt çubuk aynı kuraldan"): iki ya da daha çok kelimede ilk
 * kelimenin ilk harfi ile SON kelimenin ilk harfi; tek kelimede ilk iki harf; `@` içeren değerde (e-posta) yalnız ilk harf; büyütme tr-TR.
 * Tek fark: harfler kod noktası olarak alınır (UTF-16 birimi değil), böylece birim çifti olan bir karakter yarım kesilmez.
 */

const AD_UZUNLUK_USTSINIRI = 120

/** Baş harf(ler). Ad yoksa e-postanın KENDİSİ verilir ("ali@ornek.test" → "A"); boşsa boş dizge (çağıran yuvarlak çizmez). */
export function basHarf(ad: string | null | undefined): string {
  const s = (ad ?? '').trim()
  if (s === '') return ''
  if (s.includes('@')) return (Array.from(s)[0] ?? '').toLocaleUpperCase('tr-TR')
  const parcalar = s.split(/\s+/).filter((p) => p !== '')
  const ilk = parcalar[0] ?? ''
  const son = parcalar[parcalar.length - 1] ?? ''
  const harfler = parcalar.length > 1 ? (Array.from(ilk)[0] ?? '') + (Array.from(son)[0] ?? '') : Array.from(ilk).slice(0, 2).join('')
  return harfler.toLocaleUpperCase('tr-TR')
}

/** Görünen adda tutulmayan karakter: denetim karakterleri, çift yönlü yazım ve sıfır genişlikli işaretler. */
function atilacakMi(kod: number): boolean {
  return (
    kod <= 0x1f || (kod >= 0x7f && kod <= 0x9f) || kod === 0xad || kod === 0x61c || (kod >= 0x200b && kod <= 0x200f) ||
    (kod >= 0x2028 && kod <= 0x202e) || (kod >= 0x2060 && kod <= 0x2069) || kod === 0xfeff
  )
}

/**
 * Dışarıdan gelen adı (oturum nesnesinin `user_metadata`sı gibi doğrulanmamış kaynak) GÖSTERİME hazırlar: atılacak karakterleri boşluğa çevirir,
 * boşlukları sadeleştirir, uzunluğu sınırlar; dize değilse ya da boşsa `null`. Çıktı düz metindir; HTML değildir, React metni olarak basılır.
 * Yetki ya da kiracı kararına GİRMEZ (kural 12: yetki `app_metadata`dan).
 */
export function adiTemizle(ham: unknown): string | null {
  if (typeof ham !== 'string') return null
  const temiz = Array.from(ham, (k) => (atilacakMi(k.codePointAt(0) ?? 0) ? ' ' : k)).join('').replace(/\s+/g, ' ').trim()
  return temiz === '' ? null : Array.from(temiz).slice(0, AD_UZUNLUK_USTSINIRI).join('')
}
