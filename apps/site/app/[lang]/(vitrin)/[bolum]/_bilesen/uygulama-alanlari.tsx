import type { ReactElement } from 'react'
import { notFound } from 'next/navigation'
import { alanSimgesi } from '@/components/ds/varlik/alan-simge'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { UYGULAMA_ALANLARI_BOLUMU } from '@/lib/katalog/sayfa/anasayfa-adres'
import { uygulamaListeVerisi, uygulamaSayfaVerisi } from '@/lib/katalog/sayfa/uygulama-alanlari'
import { UYGULAMA_ALANLARI_YUKLEYICILERI } from '@/lib/katalog/sayfa/uygulama-alanlari-yukleyiciler'
import { adresCoz, rotaAdresi } from '@/lib/rota'
import { MekanIziYazici } from './mekan-izi-yazici'
import { UygulamaAlaniGovdesi } from './uygulama-alani-govdesi'
import { UygulamaAlanlariGovdesi } from './uygulama-alanlari-govdesi'
import { UA_ALAN_ANAHTARLARI, UA_LISTE_ANAHTARLARI, UA_SERIT_ANAHTARLARI } from './uygulama-alanlari-ortak'

/**
 * Uygulama alanları sayfaları (URN-233 liste, URN-234 bina ve mekân; şartname UA-141…UA-149). Statik: çerez, başlık ve `searchParams` okunmaz.
 * Veri `lib/katalog/sayfa/uygulama-alanlari.ts`'ten (toplu okuma, mekân başına sorgu yok); sunum Tasarım'ın gövdeleridir. Gövdeler sözlük almaz:
 * metin burada sözlükten süzülüp `metin` nesnesiyle geçilir (INV-YENI-SITE-SOZLUK-3). Okuma hatası fırlatılır, sayfa önbelleğe girmez.
 */

/** Sözlükten yalnız gövdenin çizdiği anahtarlar (eksik anahtar gövdede `⟦anahtar⟧` görünür, TR'ye düşülmez). */
function suz(dil: Dil, anahtarlar: readonly string[]): Record<string, string> {
  const S: Readonly<Record<string, string>> = sozluk(dil)
  const sonuc: Record<string, string> = {}
  for (const anahtar of anahtarlar) {
    const deger = S[anahtar]
    if (deger !== undefined) sonuc[anahtar] = deger
  }
  return sonuc
}

const kokAdresi = (dil: Dil): string => rotaAdresi('kok', UYGULAMA_ALANLARI_BOLUMU, dil) ?? `/${dil}`

/** Liste sayfası: `/tr/uygulama-alanlari`, `/en/applications`. */
export async function uygulamaAlanlariGovdesi(dil: Dil): Promise<ReactElement> {
  const karolar = await uygulamaListeVerisi(dil, UYGULAMA_ALANLARI_YUKLEYICILERI)
  return (
    <UygulamaAlanlariGovdesi
      dil={dil === 'en' ? 'EN' : 'TR'}
      anasayfaHref={`/${dil}`}
      metin={suz(dil, UA_LISTE_ANAHTARLARI)}
      serit={suz(dil, UA_SERIT_ANAHTARLARI)}
      karolar={karolar.map((k) => ({
        kimlik: k.kimlik,
        ad: k.ad,
        bolumler: k.bolumler,
        seriSayisi: k.seriSayisi,
        modelSayisi: k.modelSayisi,
        simge: alanSimgesi(k.simgeKimligi),
        href: k.href,
      }))}
    />
  )
}

export interface UygulamaGovdeGirdisi {
  dil: Dil
  /** Çözümün kanonik adresi (`cozum.adres`): mahal kodu rota tablosundan okunur (kayıt kimliği). */
  adres: string
  /** Sayfa çözümünün türü (`cozum.tur`); yalnız `uygulama` bu gövdeyi çizer. */
  tur: string
}

/** Adres bir uygulama alanına (bina türü ya da mekân) aitse sayfanın gövdesi, değilse `null`. Çözümden sonra mahal okunamazsa 404. */
export async function uygulamaGovdesiVarsa({ dil, adres, tur }: UygulamaGovdeGirdisi): Promise<ReactElement | null> {
  if (tur !== 'uygulama') return null
  const kod = adresCoz(adres)?.kimlik
  if (kod === undefined) notFound()
  const veri = await uygulamaSayfaVerisi(dil, kod, UYGULAMA_ALANLARI_YUKLEYICILERI)
  if (veri === null) notFound()
  const teklifHref = rotaAdresi('sabit', 'teklif-iste', dil)
  return (
    <>
      <MekanIziYazici kod={kod} ad={veri.ad} dil={dil} />
      <UygulamaAlaniGovdesi
        dil={dil === 'en' ? 'EN' : 'TR'}
        tur={veri.tur}
        ad={veri.ad}
        anasayfaHref={`/${dil}`}
        kokHref={kokAdresi(dil)}
        metin={suz(dil, UA_ALAN_ANAHTARLARI)}
        serit={suz(dil, UA_SERIT_ANAHTARLARI)}
        hikaye={veri.hikaye}
        mekanKartlari={veri.mekanKartlari}
        {...(teklifHref === null ? {} : { teklifHref })}
        bolumler={veri.bolumler}
      />
    </>
  )
}

const ACIKLAMA_SINIRI = 155

/** Açıklamayı sözcük sınırında keser (arama sonucu snippet'i ~155 karakter); kesilirse "…" ile biter. */
function aciklamaKes(metin: string): string {
  const tek = metin.replace(/\s+/g, ' ').trim()
  if (tek.length <= ACIKLAMA_SINIRI) return tek
  const kes = tek.slice(0, ACIKLAMA_SINIRI - 1)
  return `${kes.slice(0, Math.max(kes.lastIndexOf(' '), 1)).replace(/[\s,.;:–-]+$/u, '')}…`
}

/**
 * Bina türü ve mekân sayfalarının `description` metni (UA-136): sayfada çizilen hikâye metni, yoksa hikâye başlığı ("<ad>: <başlık>"). İkisi de yoksa `null`
 * (uydurma açıklama yazılmaz; sayfa title ile kalır). Uygulama alanı değilse ya da okunamazsa `null` (üst veri hatası sayfayı düşürmez).
 */
export async function uygulamaAciklamasi({ dil, adres, tur }: UygulamaGovdeGirdisi): Promise<string | null> {
  if (tur !== 'uygulama') return null
  const kod = adresCoz(adres)?.kimlik
  if (kod === undefined) return null
  const veri = await uygulamaSayfaVerisi(dil, kod, UYGULAMA_ALANLARI_YUKLEYICILERI).catch(() => null)
  const hikaye = veri?.hikaye
  if (veri === null || hikaye === null || hikaye === undefined) return null
  const metin = hikaye.metin?.trim() ?? ''
  if (metin !== '') return aciklamaKes(metin)
  return hikaye.baslik.trim() === '' ? null : aciklamaKes(`${veri.ad}: ${hikaye.baslik}`)
}
