import { kimlikAdi, rozetHarfleri } from '@/components/hesap/sekmeler'
import type { CerezOgesi } from '@/lib/yetki/oturum-cerezi'

/**
 * Vitrin bandındaki hesap simgesinin GÖRÜNÜM ipucu (saf çekirdek; tarayıcı çerezini okuyan kanca `oturum-gorunumu-kancasi.ts`).
 *
 * Neden tarayıcıda: vitrin sayfaları statik kalır (`rendering-cache-standard.md`); sunucu çıktısı kişisel olamaz, bu yüzden baş harf sunucuda
 * hesaplanmaz. Oturum çerezi (`sb-<proje>-auth-token`) BİLEREK httpOnly değildir (`lib/supabase/cerez-secenekleri.ts`) ve oturum nesnesi
 * kullanıcının adını (`user.user_metadata`) taşır; ek işaret, ek çerez ve veritabanı sorgusu yoktur.
 *
 * Güven sınırı: çerez imza denetlenmeden okunur. Bu yalnız "hesap simgesi baş harf mi insan mı" kararıdır, YETKİ DEĞİLDİR (yetki
 * `lib/yetki` sunucu kapısındadır). Sahte çerez en kötü ihtimalle KENDİ tarayıcısında kendi uydurduğu harfi gösterir. Ad yalnız metin olarak
 * basılır (kanca çıktısı React metnidir, HTML değil); biçim bozuksa `null` (insan simgesi). Çözümleme `lib/yetki/oturum-cerezi.ts`
 * `cerezdekiOturum` ile aynı kuralları izler (parça birleştirme, üst sınırlar); o dosya Altyapı şeridindedir, çekirdek ortak çıkarılana dek
 * küçük kopya burada durur.
 */

export interface OturumGorunumu {
  /** Yuvarlakta görünen baş harf(ler) (Hesabım rozetiyle aynı kural: `rozetHarfleri`). */
  readonly harf: string
  /** Görünen ad (üstüne gelince); profilde ad yoksa `undefined` (e-posta ADI gibi gösterilmez). */
  readonly ad?: string
}

const PARCA_USTSINIRI = 16
const DEGER_UZUNLUK_USTSINIRI = 64 * 1024
const AD_UZUNLUK_USTSINIRI = 120
const BASE64_ONEKI = 'base64-'

/** `document.cookie` metnini ad/değer çiftlerine ayırır; bozuk kaçışlı değer olduğu gibi kalır. */
export function cerezMetnindenOgeler(cerezMetni: string): CerezOgesi[] {
  return cerezMetni
    .split(';')
    .map((parca) => parca.trim())
    .filter((parca) => parca !== '')
    .flatMap((parca) => {
      const esit = parca.indexOf('=')
      if (esit <= 0) return []
      const name = parca.slice(0, esit)
      const ham = parca.slice(esit + 1)
      try {
        return [{ name, value: decodeURIComponent(ham) }]
      } catch {
        return [{ name, value: ham }]
      }
    })
}

function degeriTopla(cerezler: readonly CerezOgesi[], anahtar: string): string | null {
  const bul = (ad: string) => cerezler.find((c) => c.name === ad)?.value
  const tek = bul(anahtar)
  if (tek !== undefined) return tek
  let toplam = ''
  for (let i = 0; i < PARCA_USTSINIRI; i++) {
    const parca = bul(`${anahtar}.${i}`)
    if (parca === undefined) return i === 0 ? null : toplam
    toplam += parca
    if (toplam.length > DEGER_UZUNLUK_USTSINIRI) return null
  }
  return toplam
}

function base64urlCoz(metin: string): string | null {
  try {
    const duz = metin.replace(/-/g, '+').replace(/_/g, '/')
    const ikili = atob(duz + '='.repeat((4 - (duz.length % 4)) % 4))
    return new TextDecoder().decode(Uint8Array.from(ikili, (k) => k.charCodeAt(0)))
  } catch {
    return null
  }
}

function alan(nesne: unknown, ad: string): unknown {
  return typeof nesne === 'object' && nesne !== null ? Object.getOwnPropertyDescriptor(nesne, ad)?.value : undefined
}

/** Görünen adda tutulmayan karakter: denetim karakterleri, çift yönlü yazım ve sıfır genişlikli işaretler. */
function atilacakMi(kod: number): boolean {
  return (
    kod <= 0x1f || (kod >= 0x7f && kod <= 0x9f) || kod === 0xad || kod === 0x61c || (kod >= 0x200b && kod <= 0x200f) ||
    (kod >= 0x2028 && kod <= 0x202e) || (kod >= 0x2060 && kod <= 0x2069) || kod === 0xfeff
  )
}

/** Atılacak karakterleri boşluğa çevirir, boşlukları sadeleştirir, uzunluğu sınırlar; boşsa `null`. */
function adiTemizle(ham: unknown): string | null {
  if (typeof ham !== 'string') return null
  const temiz = Array.from(ham, (k) => (atilacakMi(k.codePointAt(0) ?? 0) ? ' ' : k)).join('').replace(/\s+/g, ' ').trim()
  return temiz === '' ? null : Array.from(temiz).slice(0, AD_UZUNLUK_USTSINIRI).join('')
}

/**
 * Çerez metninden (`document.cookie`) görünüm ipucu: oturum nesnesi okunabiliyor, iki belirteç dizeyse ve kullanıcı kimliği varsa dolu;
 * aksi hâlde `null`. Ad sırası: `user_metadata.full_name`, sonra `name`; ikisi de yoksa harf e-postanın `@` öncesinden gelir (Hesabım ile aynı:
 * `kimlikAdi`). Harf boşsa (ad ve e-posta harf içermiyor) `null`: boş yuvarlak çizilmez.
 */
export function oturumGorunumuHesapla(cerezMetni: string, anahtar: string | null | undefined): OturumGorunumu | null {
  if (anahtar === null || anahtar === undefined || anahtar === '' || cerezMetni === '') return null
  const ham = degeriTopla(cerezMetnindenOgeler(cerezMetni), anahtar)
  if (ham === null || ham.length > DEGER_UZUNLUK_USTSINIRI) return null
  const metin = ham.startsWith(BASE64_ONEKI) ? base64urlCoz(ham.slice(BASE64_ONEKI.length)) : ham
  if (metin === null) return null
  let oturum: unknown
  try {
    oturum = JSON.parse(metin)
  } catch {
    return null
  }
  const erisim = alan(oturum, 'access_token')
  const yenileme = alan(oturum, 'refresh_token')
  if (typeof erisim !== 'string' || erisim === '' || typeof yenileme !== 'string' || yenileme === '') return null
  const kullanici = alan(oturum, 'user')
  const kimlik = alan(kullanici, 'id')
  if (typeof kimlik !== 'string' || kimlik === '') return null
  const veri = alan(kullanici, 'user_metadata')
  const ad = adiTemizle(alan(veri, 'full_name')) ?? adiTemizle(alan(veri, 'name'))
  const eposta = adiTemizle(alan(kullanici, 'email'))
  const harf = rozetHarfleri(kimlikAdi(ad, eposta))
  if (harf === '') return null
  return ad === null ? { harf } : { harf, ad }
}
