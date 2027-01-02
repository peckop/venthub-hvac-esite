/**
 * Uygulama alanları sayfalarının ortak parçaları (TSR-168, şartname UA-1…UA-169). Saf modül: sözlüğe ulaşmaz (INV-YENI-SITE-SOZLUK-3);
 * metin sunucudan `metin` nesnesiyle (sözlük anahtarı → yazı) gelir, anahtar listeleri sunucu tarafının süzmesi içindir.
 */

export type UaMetinFn = (anahtar: string, deger?: Record<string, string | number>) => string

/** Eksik anahtar `⟦anahtar⟧` yazılır, başka dile düşülmez (DS metin kuralı, UA-131); `{x}` yer tutucuları doldurulur. */
export function uaMetinKur(metin: Readonly<Record<string, string>>): UaMetinFn {
  return (anahtar, deger) => {
    let s = metin[anahtar]
    if (s === undefined) return '⟦' + anahtar + '⟧'
    if (deger) for (const x of Object.keys(deger)) s = s.split('{' + x + '}').join(String(deger[x]))
    return s
  }
}

/** Liste sayfasının çizdiği sözlük anahtarları (UA-120…UA-122, UA-127). */
export const UA_LISTE_ANAHTARLARI: readonly string[] = ['ds.uygulama-alanlari', 'ds.ua-liste-alt', 'ds.n-model-n-seri', 'ua.n-model-n-seri-1', 'tx.e_anasayfa']

/** Bina ve mekân sayfasının çizdiği sözlük anahtarları (UA-120, UA-123…UA-128; kapak etiketi `ds.uygulama-alani-ust`). `ds.n-model*` seri kartındandır. */
export const UA_ALAN_ANAHTARLARI: readonly string[] = [
  'ds.uygulama-alanlari', 'tx.e_anasayfa', 'ds.uygulama-alani-ust', 'ds.mekan-foto', 'ds.bina-mekanlar', 't.teklif-iste', 'ds.n-model', 'ds.n-model-1',
]

/** SectionRail sözcükleri (`tx.e_konumN`, `ds.konum-gizli-seviyeler`, `ds.bolumler`, `ds.diger-n`); diğer gövdelerle aynı. */
export const UA_SERIT_ANAHTARLARI: readonly string[] = ['tx.e_konumN', 'ds.konum-gizli-seviyeler', 'ds.bolumler', 'ds.diger-n']

/**
 * Sayfa kabı: yan boşluk sitenin mevcut telefon değeri (`px-bosluk-16`) ve masaüstü `px-page`.
 * BİLİNÇLİ FARK (OPS kararı): prototipte `--oluk` tanımsızdı (telefonda 40 px içerik boşluğu); burada yeni değer açılmaz, site kabı kullanılır.
 * `liste-bolumleri.tsx` sözlüğe ulaştığı için sınıf yinelenir (hesapla-govdesi ile aynı); değeri `SAYFA_KABI_SINIFI` ile aynı.
 */
export const UA_SAYFA_KABI_SINIFI = 'w-full px-bosluk-16 pb-0 md:px-page md:pb-bosluk-40'

/** Sayı yazımı: TR "2.121", EN "2,121" (prototip `nf`). */
export function uaSayi(n: number, dil: 'TR' | 'EN'): string {
  return n.toLocaleString(dil === 'EN' ? 'en-GB' : 'tr-TR')
}
