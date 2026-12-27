import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { act, cleanup, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bantAyariDilden } from './dilden-metin'
import { OTURUM_DEGISTI_OLAYI } from './oturum-gorunumu-kancasi'
import { oturumGorunumuHesapla } from './oturum-gorunumu'
import { SiteShell } from './site-shell'

/**
 * Vitrin bandı hesap simgesi: oturum çerezinden baş harf (STS-142). Çerezler SAHTEDİR (imzasız belirteç, uydurma kişi); sunucu çıktısı
 * hiçbir zaman kişisel değildir (statik vitrin), baş harf yalnız tarayıcıda gelir.
 */
const ANAHTAR = 'sb-abcdefgh-auth-token'
const URL_ORTAM = 'https://abcdefgh.supabase.co'

function oturumNesnesi(kullanici: object | null, ek: object = {}): string {
  return JSON.stringify({ access_token: 'e.y.i', refresh_token: 'yenileme', expires_at: 1, token_type: 'bearer', ...(kullanici === null ? {} : { user: kullanici }), ...ek })
}
const kodla = (metin: string): string => `base64-${Buffer.from(metin).toString('base64url')}`
const cerezMetni = (metin: string, ad = ANAHTAR): string => `${ad}=${encodeURIComponent(kodla(metin))}`
const KISI = { id: 'k-1', email: 'ayse@ornek.test', user_metadata: { full_name: 'Ayşe Yılmaz' } }

function cerezYaz(metin: string): void {
  for (const parca of metin.split('; ')) document.cookie = `${parca}; path=/`
}
function cerezleriSil(): void {
  for (const ad of [ANAHTAR, `${ANAHTAR}.0`, `${ANAHTAR}.1`]) document.cookie = `${ad}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`
}

describe('oturumGorunumuHesapla (saf çekirdek)', () => {
  it('adı olan oturum: iki harf ve ad', () => {
    expect(oturumGorunumuHesapla(cerezMetni(oturumNesnesi(KISI)), ANAHTAR)).toEqual({ harf: 'AY', ad: 'Ayşe Yılmaz' })
  })
  it('ad yoksa harf e-postanın KENDİSİNDEN tek harf olur (@ öncesi parçalanmaz) ve ad gösterilmez', () => {
    const g = oturumGorunumuHesapla(cerezMetni(oturumNesnesi({ id: 'k', email: 'ayse@ornek.test', user_metadata: {} })), ANAHTAR)
    expect(g).toEqual({ harf: 'A' })
    const noktali = oturumGorunumuHesapla(cerezMetni(oturumNesnesi({ id: 'k', email: 'zeynep.kaya@ornek.test', user_metadata: {} })), ANAHTAR)
    expect(noktali).toEqual({ harf: 'Z' })
  })
  it('tek kural: üç kelimede ilk ve SON kelimenin harfi, tek kelimede ilk iki harf (panel ve Hesabım ile aynı)', () => {
    const harf = (ad: string) => oturumGorunumuHesapla(cerezMetni(oturumNesnesi({ id: 'k', user_metadata: { full_name: ad } })), ANAHTAR)?.harf
    expect(harf('Ayşe Nur Yılmaz')).toBe('AY')
    expect(harf('Ayşe Nur Kaya')).toBe('AK')
    expect(harf('Mert')).toBe('ME')
  })
  it('name alanı full_name yokken kullanılır; Türkçe büyük harf kuralı', () => {
    expect(oturumGorunumuHesapla(cerezMetni(oturumNesnesi({ id: 'k', user_metadata: { name: 'ilker şahin' } })), ANAHTAR)).toEqual({ harf: 'İŞ', ad: 'ilker şahin' })
  })
  it('parçalı çerez (.0/.1) birleştirilir', () => {
    const tam = kodla(oturumNesnesi(KISI))
    const yarim = Math.ceil(tam.length / 2)
    const parcali = `${ANAHTAR}.0=${encodeURIComponent(tam.slice(0, yarim))}; ${ANAHTAR}.1=${encodeURIComponent(tam.slice(yarim))}`
    expect(oturumGorunumuHesapla(parcali, ANAHTAR)?.harf).toBe('AY')
  })
  it('çerez yok, anahtar yok, başka çerezler: null', () => {
    expect(oturumGorunumuHesapla('', ANAHTAR)).toBeNull()
    expect(oturumGorunumuHesapla(cerezMetni(oturumNesnesi(KISI)), null)).toBeNull()
    expect(oturumGorunumuHesapla(cerezMetni(oturumNesnesi(KISI)), undefined)).toBeNull()
    expect(oturumGorunumuHesapla('a=1; b=2', ANAHTAR)).toBeNull()
    expect(oturumGorunumuHesapla(cerezMetni(oturumNesnesi(KISI), 'sb-baska-auth-token'), ANAHTAR)).toBeNull()
  })
  it('bozuk biçimler null: kodlama, JSON, nesne olmayan, belirteçsiz, kullanıcısız, kimliksiz, eksik parça', () => {
    expect(oturumGorunumuHesapla(`${ANAHTAR}=base64-@@@`, ANAHTAR)).toBeNull()
    expect(oturumGorunumuHesapla(`${ANAHTAR}=duz-metin`, ANAHTAR)).toBeNull()
    expect(oturumGorunumuHesapla(cerezMetni('[]'), ANAHTAR)).toBeNull()
    expect(oturumGorunumuHesapla(cerezMetni('"metin"'), ANAHTAR)).toBeNull()
    expect(oturumGorunumuHesapla(cerezMetni(oturumNesnesi(KISI, { access_token: 1 })), ANAHTAR)).toBeNull()
    expect(oturumGorunumuHesapla(cerezMetni(oturumNesnesi(KISI, { refresh_token: '' })), ANAHTAR)).toBeNull()
    expect(oturumGorunumuHesapla(cerezMetni(oturumNesnesi(null)), ANAHTAR)).toBeNull()
    expect(oturumGorunumuHesapla(cerezMetni(oturumNesnesi({ id: '', user_metadata: { full_name: 'X Y' } })), ANAHTAR)).toBeNull()
    expect(oturumGorunumuHesapla(`${ANAHTAR}.1=abc`, ANAHTAR)).toBeNull()
  })
  it('harf çıkarılamayan kullanıcı (ad ve e-posta yok) null: boş yuvarlak çizilmez', () => {
    expect(oturumGorunumuHesapla(cerezMetni(oturumNesnesi({ id: 'k', user_metadata: {} })), ANAHTAR)).toBeNull()
  })
  it('aşırı büyük değer çözülmez', () => {
    expect(oturumGorunumuHesapla(`${ANAHTAR}=base64-${'A'.repeat(70_000)}`, ANAHTAR)).toBeNull()
  })
  it('ad temizlenir: denetim ve yön karakterleri atılır, uzunluk sınırlanır', () => {
    const g = oturumGorunumuHesapla(cerezMetni(oturumNesnesi({ id: 'k', user_metadata: { full_name: `Ali\u202e\u0007 Veli\n${'x'.repeat(400)}` } })), ANAHTAR)
    expect(g?.ad).not.toMatch(/[\u0000-\u001f\u202e]/)
    expect(g?.ad?.startsWith('Ali Veli x')).toBe(true)
    expect(Array.from(g?.ad ?? '').length).toBeLessThanOrEqual(120)
    // Üç kelime ("Ali", "Veli", "xxx…"): ilk ve SON kelimenin harfi.
    expect(g?.harf).toBe('AX')
  })
  it('görünmez birleştirici ve Arapça yön işareti atılır; yalnız onlardan oluşan ad yoktur sayılır', () => {
    const yalniz = oturumGorunumuHesapla(cerezMetni(oturumNesnesi({ id: 'k', user_metadata: { full_name: '\u2060\u00ad\u061c' } })), ANAHTAR)
    expect(yalniz?.ad).toBeUndefined()
    const karisik = oturumGorunumuHesapla(cerezMetni(oturumNesnesi({ id: 'k', user_metadata: { full_name: '\u061cAli\u2060 Veli' } })), ANAHTAR)
    expect(karisik?.ad).toBe('Ali Veli')
    expect(karisik?.harf).toBe('AV')
  })
})

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', URL_ORTAM)
  cerezleriSil()
})
afterEach(() => {
  cleanup()
  cerezleriSil()
  vi.unstubAllEnvs()
  document.getElementById('kirilim')?.remove()
  document.body.innerHTML = ''
})

/** jsdom Tailwind yüklemez: `md` kırılımının görünürlük sınıfları stil olarak yazılır (bant.test.tsx ile aynı kural). */
function kirilim(mobil: boolean): void {
  document.getElementById('kirilim')?.remove()
  const stil = document.createElement('style')
  stil.id = 'kirilim'
  stil.textContent = mobil ? '.hidden{display:none}' : '.md\\:hidden{display:none}.hidden{display:none}.hidden.md\\:block{display:block}'
  document.head.appendChild(stil)
}
function ekran(mobil: boolean): void {
  kirilim(mobil)
  vi.stubGlobal('matchMedia', (sorgu: string) => ({
    matches: sorgu.includes('max-width') ? mobil : !mobil,
    media: sorgu,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}
const kabuk = (dil: 'tr' | 'en') => (
  <SiteShell bant={bantAyariDilden(dil)}>
    <main id="icerik">Sayfa</main>
  </SiteShell>
)

describe('bant hesap simgesi (tarayıcıda çerezden)', () => {
  it.each([
    ['tr', 'Hesabım', 'Giriş yap'],
    ['en', 'My account', 'Sign in'],
  ] as const)('%s: oturum varken baş harfli yuvarlak, bağlantı adı "%s", üstüne gelince ad; yokken insan simgesi "%s"', (dil, hesabim, girisYap) => {
    ekran(false)
    render(kabuk(dil))
    const yok = screen.getByRole('button', { name: girisYap })
    expect(yok.querySelector('svg')).not.toBeNull()
    expect(screen.queryByText('AY')).toBeNull()
    cleanup()

    cerezYaz(cerezMetni(oturumNesnesi(KISI)))
    render(kabuk(dil))
    const var_ = screen.getByRole('button', { name: hesabim })
    expect(var_.textContent).toBe('AY')
    expect(var_.getAttribute('title')).toBe('Ayşe Yılmaz')
    expect(var_.querySelector('svg')).toBeNull()
    expect(screen.queryByRole('button', { name: girisYap })).toBeNull()
  })

  it('simge kutusu iki durumda aynı ölçüdedir (yer kayması yok)', () => {
    ekran(false)
    render(kabuk('tr'))
    const insan = screen.getByRole('button', { name: 'Giriş yap' })
    const insanKutu = [insan.style.minWidth || insan.style.width, insan.style.height]
    cleanup()
    cerezYaz(cerezMetni(oturumNesnesi(KISI)))
    render(kabuk('tr'))
    const harf = screen.getByRole('button', { name: 'Hesabım' })
    expect([harf.style.minWidth || harf.style.width, harf.style.height]).toEqual(insanKutu)
    expect(insanKutu).toEqual(['var(--hedef-min)', 'var(--hedef-min)'])
  })

  it('sunucu çıktısı kişisel değildir: çerez olsa bile renderToString insan simgesi verir', () => {
    cerezYaz(cerezMetni(oturumNesnesi({ id: 'k-2', user_metadata: { full_name: 'Zeynep Aksoy' } })))
    const html = renderToString(kabuk('tr'))
    expect(html).not.toContain('Zeynep')
    expect(html).not.toContain('>ZA<')
    expect(html).toContain('aria-label="Giriş yap"')
  })

  it('ad HTML olarak yorumlanmaz: kaçışsız etiket metindir', () => {
    ekran(false)
    cerezYaz(cerezMetni(oturumNesnesi({ id: 'k', user_metadata: { full_name: '<img src=x onerror=alert(1)> Zeki' } })))
    render(kabuk('tr'))
    const dugme = screen.getByRole('button', { name: 'Hesabım' })
    expect(dugme.querySelector('img')).toBeNull()
    expect(document.querySelector('img[onerror]')).toBeNull()
    expect(dugme.getAttribute('title')).toContain('<img')
  })

  it('bozuk çerez: insan simgesi', () => {
    ekran(false)
    cerezYaz(`${ANAHTAR}=base64-@@@`)
    render(kabuk('tr'))
    expect(screen.getByRole('button', { name: 'Giriş yap' })).toBeTruthy()
  })

  it('çıkışta çerez silinip olay gelince hemen insan simgesine döner; giriş olayında harfe geçer', () => {
    ekran(false)
    cerezYaz(cerezMetni(oturumNesnesi(KISI)))
    render(kabuk('tr'))
    expect(screen.getByRole('button', { name: 'Hesabım' }).textContent).toBe('AY')
    act(() => {
      cerezleriSil()
      window.dispatchEvent(new Event(OTURUM_DEGISTI_OLAYI))
    })
    expect(screen.getByRole('button', { name: 'Giriş yap' })).toBeTruthy()
    expect(screen.queryByText('AY')).toBeNull()
    act(() => {
      cerezYaz(cerezMetni(oturumNesnesi(KISI)))
      window.dispatchEvent(new Event('pageshow'))
    })
    expect(screen.getByRole('button', { name: 'Hesabım' }).textContent).toBe('AY')
  })

  it('geri/ileri önbelleğinden dönüşte (pageshow) ve sekmeye dönüşte (focus) çerez yeniden okunur', () => {
    ekran(false)
    cerezYaz(cerezMetni(oturumNesnesi(KISI)))
    render(kabuk('tr'))
    act(() => {
      cerezleriSil()
      window.dispatchEvent(new Event('pageshow'))
    })
    expect(screen.getByRole('button', { name: 'Giriş yap' })).toBeTruthy()
    act(() => {
      cerezYaz(cerezMetni(oturumNesnesi(KISI)))
      window.dispatchEvent(new Event('focus'))
    })
    expect(screen.getByRole('button', { name: 'Hesabım' }).textContent).toBe('AY')
  })

  it('375: alt çubuktaki Hesap sekmesi de baş harfi gösterir; oturum yokken insan simgesi', () => {
    ekran(true)
    render(kabuk('tr'))
    const sekme = () => document.querySelector('nav a[href="/tr/hesap"]')
    expect(sekme()?.textContent).toBe('Hesap')
    expect(sekme()?.querySelector('svg')).not.toBeNull()
    cleanup()
    cerezYaz(cerezMetni(oturumNesnesi(KISI)))
    render(kabuk('tr'))
    expect(sekme()?.textContent).toBe('AYHesap')
    expect(sekme()?.querySelector('svg')).toBeNull()
  })

  it('bağlantı hedefi iki durumda da Hesabım adresidir (oturum yoksa sayfa giriş ekranına yönlendirir)', () => {
    ekran(true)
    render(kabuk('en'))
    expect(document.querySelector('nav a[href="/en/account"]')).not.toBeNull()
  })

  it('anahtar yoksa (ortam kurulu değil) çerez olsa da insan simgesi', () => {
    vi.unstubAllEnvs()
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    ekran(false)
    cerezYaz(cerezMetni(oturumNesnesi(KISI)))
    render(kabuk('tr'))
    expect(screen.getByRole('button', { name: 'Giriş yap' })).toBeTruthy()
  })
})

describe('bant ayarı ve statiklik', () => {
  it('oturum çerezi adı ortamdaki Supabase adresinden türer; ortam yoksa alan hiç yoktur', () => {
    expect(bantAyariDilden('tr').oturumAnahtari).toBe(ANAHTAR)
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    expect('oturumAnahtari' in bantAyariDilden('tr')).toBe(false)
  })

  it('vitrin düzeni ve bant dosyaları sunucuda çerez/başlık okumaz (sayfalar statik kalır)', () => {
    const dosyalar = ['../../app/[lang]/(vitrin)/layout.tsx', './site-shell.tsx', './site-ust-bant.tsx', './oturum-gorunumu.ts', './oturum-gorunumu-kancasi.ts', './dilden-metin.ts']
    for (const yol of dosyalar) {
      const kaynak = readFileSync(fileURLToPath(new URL(yol, import.meta.url)), 'utf8')
      const kod = kaynak.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
      expect(kod, yol).not.toMatch(/next\/headers|\bcookies\s*\(|\bheaders\s*\(/)
    }
  })
})
