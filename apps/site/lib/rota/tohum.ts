import { z } from 'zod'
import { DILLER, type Dil } from '../dil'
import { BOLUMLER, TUR_BOLUMU, adresUret } from './kural'
import type { AdresKaydi, RotaKaydi, RotaTuru } from './tipler'

/**
 * Tohum yükleyici (plan §2.8 madde 2). `tohum/adres.json` Vitrin-ERP prototipinin adres dosyasının OLDUĞU GİBİ
 * kopyasıdır (sha256 81cc76e2173c66385968791154f9d1a7ec38bf2c2a36d6815dc509a3613ff4df, LF satır sonuyla; 15 Aralık 2026 sürümü, URN-201; 22 Aralık 2026 KTL-209: 9 modelin 18 adresinde yalnız ölçü sözcüğü düzeltildi, önceki özet dd259850...; 23 Aralık 2026 KTL-241: 15 modelin ürün kodu yeni kodla değişti (90 yer, yalnız kod; eski kodlu adresler 308, `lib/yonlendirme/model-kodu.ts`), önceki özet 5f63759a...).
 * Özet depodaki LF'li içerik üzerinden ölçülür (`git show HEAD:<yol> | sha256sum`); Windows'ta CRLF'li çalışma kopyasının özeti farklı çıkar.
 * Dalga 0'da veritabanı yoktur: `ROTA_TABLOSU` bu dosyadan üretilir.
 * Rota çözümünün veritabanından (`katalog_*` slug kolonları) gelmesi sonraki dalgadır; o gün `AdresKaydi` kaynağı
 * değişir, adres kuralı (`kural.ts`) ve tablo biçimi (`RotaKaydi`) değişmez.
 *
 * Yükleyici fail-closed: beklenen bölüm önekini taşımayan ya da kuralın yeniden ürettiği adresten farklı olan HER
 * tohum adresi yüklemeyi durdurur; sessiz düzeltme yok.
 */
const adresUcu = z.object({ tr: z.string(), en: z.string().nullable() })
const bolumKayitlari = z.record(z.string(), adresUcu)
const mekanKayitlari = z.record(
  z.string(),
  adresUcu.extend({ yonlen: z.string().optional(), hedef: z.string().optional() }),
)

/** Tohum dosyasının yükleyicinin kullandığı kısmı; geri kalan alanlar (görsel, sayım, çeviri, yönlendirme) yok sayılır. */
export const tohumSemasi = z.object({
  kategori: bolumKayitlari,
  aileSayfa: bolumKayitlari,
  aile: bolumKayitlari,
  model: bolumKayitlari,
  uygulama: z.object({ mekan: mekanKayitlari, bina: bolumKayitlari }),
  kok: bolumKayitlari,
  marka: bolumKayitlari,
  rehber: bolumKayitlari,
  sabit: bolumKayitlari,
})

export type Tohum = z.infer<typeof tohumSemasi>

type AdresUcu = z.infer<typeof adresUcu>

/** Tohumdaki liste sayfaları (`_liste`) marka ve rehber sayımına girmez; ilgili bölümün kök kaydı olurlar. */
const LISTE_ANAHTARI = '_liste'

function tohumHatasi(tur: RotaTuru, kimlik: string, dil: Dil, neden: string): Error {
  return new Error(`rota tohumu: ${tur}:${kimlik} (${dil}) ${neden}`)
}

/** Tohum adresinden slug'ı ayırır; bölüm öneki beklenenle başlamıyorsa fırlatır. */
function slugCikar(tur: RotaTuru, kimlik: string, dil: Dil, adres: string): string {
  if (tur === 'kok') return ''
  const onek = tur === 'sabit' ? `/${dil}/` : `/${dil}/${BOLUMLER[TUR_BOLUMU[tur]][dil]}/`
  if (!adres.startsWith(onek)) throw tohumHatasi(tur, kimlik, dil, `adres "${adres}" "${onek}" ile başlamıyor`)
  return adres.slice(onek.length)
}

function kayitUret(
  tur: RotaTuru,
  kimlik: string,
  uc: AdresUcu,
  yonlenir?: AdresKaydi['yonlenir'],
): AdresKaydi {
  const slug = {
    tr: slugCikar(tur, kimlik, 'tr', uc.tr),
    en: uc.en === null ? null : slugCikar(tur, kimlik, 'en', uc.en),
  } satisfies Record<Dil, string | null>
  const kayit: AdresKaydi = yonlenir === undefined ? { tur, kimlik, slug } : { tur, kimlik, slug, yonlenir }
  // Geri üretim: kural tohumun yazdığı adresi aynen yeniden üretmeli (aksi halde kural ile tohum ayrışmıştır).
  for (const dil of DILLER) {
    const beklenen = uc[dil]
    const uretilen = adresUret(kayit, dil)
    if (uretilen !== beklenen) {
      throw tohumHatasi(tur, kimlik, dil, `kural "${String(uretilen)}" üretti, tohum "${String(beklenen)}" diyor`)
    }
  }
  return kayit
}

/** Tohum -> slug biçimli kayıtlar (kural girdisi). Sıra belirlenimcidir: kök, kategori, aile sayfası, seri, model, ... */
export function tohumdanAdresKayitlari(tohum: Tohum): AdresKaydi[] {
  const cikti: AdresKaydi[] = []
  for (const [kimlik, uc] of Object.entries(tohum.kok)) cikti.push(kayitUret('kok', kimlik, uc))
  const liste = (kayitlar: Tohum['marka'], bolum: 'markalar' | 'bilgi-merkezi'): void => {
    const uc = kayitlar[LISTE_ANAHTARI]
    if (uc === undefined) throw new Error(`rota tohumu: ${bolum} liste sayfası (${LISTE_ANAHTARI}) yok`)
    cikti.push(kayitUret('kok', bolum, uc))
  }
  liste(tohum.marka, 'markalar')
  liste(tohum.rehber, 'bilgi-merkezi')
  for (const [kimlik, uc] of Object.entries(tohum.kategori)) cikti.push(kayitUret('kategori', kimlik, uc))
  for (const [kimlik, uc] of Object.entries(tohum.aileSayfa)) cikti.push(kayitUret('aileSayfa', kimlik, uc))
  for (const [kimlik, uc] of Object.entries(tohum.aile)) cikti.push(kayitUret('aile', kimlik, uc))
  for (const [kimlik, uc] of Object.entries(tohum.model)) cikti.push(kayitUret('urun', kimlik, uc))
  for (const [kimlik, uc] of Object.entries(tohum.uygulama.mekan)) {
    // Ayrı sayfa açılmayan mekân (sığınak) bir ürün grubuna yönlenir; hedef tohumda olmalı.
    let yonlenir: AdresKaydi['yonlenir']
    if (uc.yonlen === 'grup') {
      if (uc.hedef === undefined || !Object.hasOwn(tohum.kategori, uc.hedef)) {
        throw tohumHatasi('uygulama', kimlik, 'tr', `yönlenen ürün grubu tohumda yok: ${String(uc.hedef)}`)
      }
      yonlenir = { tur: 'kategori', kimlik: uc.hedef }
    } else if (uc.yonlen !== undefined) {
      throw tohumHatasi('uygulama', kimlik, 'tr', `bilinmeyen yonlen değeri: ${uc.yonlen}`)
    }
    cikti.push(kayitUret('uygulama', kimlik, uc, yonlenir))
  }
  for (const [kimlik, uc] of Object.entries(tohum.uygulama.bina)) cikti.push(kayitUret('uygulama', kimlik, uc))
  for (const [kimlik, uc] of Object.entries(tohum.marka)) {
    if (kimlik !== LISTE_ANAHTARI) cikti.push(kayitUret('marka', kimlik, uc))
  }
  for (const [kimlik, uc] of Object.entries(tohum.rehber)) {
    if (kimlik !== LISTE_ANAHTARI) cikti.push(kayitUret('rehber', kimlik, uc))
  }
  for (const [kimlik, uc] of Object.entries(tohum.sabit)) cikti.push(kayitUret('sabit', kimlik, uc))
  return cikti
}

/** Slug biçimli kayıtlardan tablo: her dilin adresi kuraldan üretilir; sayfası olmayan dil boş dizge. */
export function tabloUret(kayitlar: readonly AdresKaydi[]): RotaKaydi[] {
  return kayitlar.map((kayit) => {
    const adres = Object.fromEntries(DILLER.map((dil) => [dil, adresUret(kayit, dil) ?? ''])) as Record<Dil, string>
    return kayit.yonlenir === undefined
      ? { tur: kayit.tur, kimlik: kayit.kimlik, adres }
      : { tur: kayit.tur, kimlik: kayit.kimlik, adres, yonlenir: kayit.yonlenir }
  })
}

export function tohumdanTablo(tohum: Tohum): RotaKaydi[] {
  return tabloUret(tohumdanAdresKayitlari(tohum))
}
