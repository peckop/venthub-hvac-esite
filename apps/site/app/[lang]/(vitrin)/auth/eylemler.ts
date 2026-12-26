'use server'

import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'

import { siteKoku } from '@/lib/rota/site-koku'
import { silmesiz, supabaseAuthIstemcisi } from '@/lib/supabase/auth-istemcisi'
import {
  dilBelirle,
  girisYap,
  googleIleDevam,
  kayitKapali,
  sifremiUnuttum as sifremiUnuttumKarari,
  sifreYenile as sifreYenileKarari,
  type EylemBagimliliklari,
  type EylemSonucu,
  type FormDegerleri,
} from '@/lib/yetki/auth-eylemleri'
import { AUTH_ALANLARI } from '@/lib/yetki/auth-sozlesmesi'
import { hesapIpucuCerezeYaz } from '@/lib/yetki/hesap-cerezi'
import { girisHesapListesi } from '@/lib/yetki/hesap-okuma'
import type { GirisDurumu, GoogleDurumu, KayitDurumu, SifremiUnuttumDurumu, SifreYenileDurumu } from '@/lib/yetki/auth-sozlesmesi'
import { KURTARMA_CEREZ_ADI } from '@/lib/yetki/kurtarma-isareti'
import { EPOSTA_KILIDI } from '@/lib/yetki/eposta-kilidi'
import { anahtarliHataKaydet, anahtarliRezerve, anahtarliRezervasyonuBirak, anahtarliSifirla, oranSiniri } from '@/lib/yetki/oran-siniri'
import { googleAcikMi } from '@/lib/yetki/oturum-isaretleri'
import { oturumCerezAdlari, oturumCerezAnahtari } from '@/lib/yetki/oturum-cerezi'

/**
 * Giriş sunucu eylemleri (ALT-371 aşama 2b; sözleşme `lib/yetki/auth-sozlesmesi.ts`). İnce kabuk: karar `lib/yetki/auth-eylemleri.ts`'tedir
 * (DI'lı, çerezsiz testli); burada yalnız çerez/başlık bağı ve yönlendirme kurulur. Dışa açık her işlev bir uç noktadır: yalnız bu beş.
 * Eylemler `useActionState` kalıbıdır `(onceki, form)`; başarıda `redirect`, aksi hâlde yalnız hata KODU döner (metin ekranda sözlükten).
 * Şifre, e-posta ve belirteç günlüğe yazılmaz. Kayıt aşama 3'tür (KVKK onayı + migration): bu sürümde `sunucu` döner.
 */

function metin(form: FormData, ad: string): string {
  const deger = form.get(ad)
  return typeof deger === 'string' ? deger : ''
}

function formDegerleri(form: FormData): FormDegerleri {
  const next = metin(form, AUTH_ALANLARI.next)
  return {
    eposta: metin(form, AUTH_ALANLARI.eposta),
    sifre: metin(form, AUTH_ALANLARI.sifre),
    tekrar: metin(form, AUTH_ALANLARI.tekrar),
    next: next === '' ? null : next,
  }
}

async function bagimliliklar(): Promise<EylemBagimliliklari> {
  const cerezler = await cookies()
  const basliklar = await headers()
  const kok = siteKoku()
  const anahtar = oturumCerezAnahtari(process.env.NEXT_PUBLIC_SUPABASE_URL)
  const yazilan = new Set<string>()
  /** Girişi yapan istemci: hesap listesi AYNI istemciyle (bellekteki oturumla) okunur; çerezin istek içinde geri okunmasına güvenilmez. */
  let sonIstemci: ReturnType<typeof supabaseAuthIstemcisi> | null = null
  return {
    yazilanCerezAdlari: () => yazilan,
    istemci: (secenek) => {
      const depo = {
        getAll: () => cerezler.getAll().map((c) => ({ name: c.name, value: c.value })),
        setAll: (liste: { name: string; value: string; options: Record<string, unknown> }[]) => {
          for (const { name, value, options } of liste) {
            cerezler.set(name, value, options)
            if (value !== '' && options.maxAge !== 0) yazilan.add(name)
          }
        },
      }
      const yeni = supabaseAuthIstemcisi(secenek?.silmesiz === true ? silmesiz(depo) : depo)
      sonIstemci = yeni
      return yeni
    },
    hesapListesiOku: async () => (sonIstemci === null ? ({ tur: 'hata' } as const) : girisHesapListesi(sonIstemci)),
    hesapIpucuYaz: (kimlikId, hesap) => hesapIpucuCerezeYaz(cerezler, process.env.AUTH_ISARET_ANAHTARI, kimlikId, hesap, Date.now()),
    basliklar,
    siteKoku: kok,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    isaretAnahtariHam: process.env.AUTH_ISARET_ANAHTARI,
    kurtarmaCerezi: cerezler.get(KURTARMA_CEREZ_ADI)?.value,
    googleAcik: googleAcikMi(),
    oturumCerezAdlari: anahtar === null ? [] : oturumCerezAdlari(cerezler.getAll(), anahtar),
    cerezleriSil: (adlar) => {
      for (const ad of adlar) cerezler.delete(ad)
    },
    kurtarmaCereziniSil: () => cerezler.delete(KURTARMA_CEREZ_ADI),
    sinirla: oranSiniri,
    epostaKilidiBak: (anahtar) => anahtarliRezerve(EPOSTA_KILIDI, anahtar),
    epostaRezervasyonuBirak: (anahtar) => anahtarliRezervasyonuBirak(EPOSTA_KILIDI, anahtar),
    epostaHatasiKaydet: (anahtar) => anahtarliHataKaydet(EPOSTA_KILIDI, anahtar),
    epostaKilidiniSifirla: (anahtar) => anahtarliSifirla(EPOSTA_KILIDI, anahtar),
    simdiMs: () => Date.now(),
    bekle: (ms) => new Promise((coz) => setTimeout(coz, ms)),
    rastgele: () => Math.random(),
    dil: dilBelirle(basliklar, kok),
  }
}

function sonuclandir<D>(sonuc: EylemSonucu<D>): D {
  if (sonuc.tur === 'yonlendir') redirect(sonuc.hedef)
  return sonuc.durum
}

/**
 * Bağımlılıklar kurulamazsa (istek bağlamı yok, ortam eksik) eylem ÇÖKMEZ: `sunucu` durumu döner ve ayrıntı kullanıcıya gitmez.
 * `redirect` bilerek bu korumanın DIŞINDADIR (NEXT_REDIRECT istisnası yutulmaz).
 */
async function calistir<D>(karar: (bag: EylemBagimliliklari) => Promise<EylemSonucu<D>>, kurulamadi: NoInfer<D>): Promise<D> {
  let bag: EylemBagimliliklari
  try {
    bag = await bagimliliklar()
  } catch {
    return kurulamadi
  }
  return sonuclandir(await karar(bag))
}

const SUNUCU_HATASI = { durum: 'hata', kod: 'sunucu' } as const

export async function giris(_onceki: GirisDurumu, form: FormData): Promise<GirisDurumu> {
  return calistir((bag) => girisYap(formDegerleri(form), bag), SUNUCU_HATASI)
}

export async function kayit(): Promise<KayitDurumu> {
  return sonuclandir(kayitKapali())
}

export async function sifremiUnuttum(_onceki: SifremiUnuttumDurumu, form: FormData): Promise<SifremiUnuttumDurumu> {
  return calistir((bag) => sifremiUnuttumKarari(formDegerleri(form), bag), SUNUCU_HATASI)
}

export async function sifreYenile(_onceki: SifreYenileDurumu, form: FormData): Promise<SifreYenileDurumu> {
  return calistir((bag) => sifreYenileKarari(formDegerleri(form), bag), SUNUCU_HATASI)
}

export async function google(_onceki: GoogleDurumu, form: FormData): Promise<GoogleDurumu> {
  return calistir((bag) => googleIleDevam(formDegerleri(form), bag), SUNUCU_HATASI)
}
