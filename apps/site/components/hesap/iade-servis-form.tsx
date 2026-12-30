import { useId } from 'react'

import { SelectField, TextField } from '@/components/ds/form'
import type { HesapAdresi } from '@/lib/hesap/adres'
import type { Dil } from '@/lib/dil'
import { IADE_ACIKLAMA_UST_SINIRI } from '@/lib/hesap/iade-ortak'
import { EN_COK_FOTO, IADE_NEDENLERI, type IadeSiparisi, SERVIS_ZAMANLARI } from './iade-servis-ortak'
import type { GarantiSatiri } from './garanti-tablosu'
import type { HesapAnahtari } from './metin'
import { siparisTarihi } from './siparis-ortak'

/** Cihaz parkı seçeneğinin değer öneki (prototip `@park|`). */
export const PARK_ONEKI = 'park|'

/**
 * İade ve servis formlarının alanları (TSR-255 IS-16..IS-19). İade formu BAĞLIDIR (sipariş, ürün, miktar, neden, açıklama); fotoğraf seçilir ama
 * yüklenmez (yalnız ad görünür, IS-17 A). Servis formu ÇİZİLİR ama gönderilmez (IS-18 A). Hata satırı formun içinde değil Panel'in altındadır
 * (alan başına hata YOK, IS-16).
 */

type M = (anahtar: HesapAnahtari) => string

/** Servis adresi seçiminin gördüğü alanlar: tarayıcıya yalnız bunlar gider (ad, telefon, adres satırı, posta kodu gitmez). */
export type ServisAdresi = Pick<HesapAdresi, 'id' | 'label' | 'district' | 'city'>

export interface IadeAlanlari {
  siparis: string | null
  /** Seçilen sipariş kaleminin kimliği. */
  urun: string | null
  miktar: string
  neden: string | null
  aciklama: string
  dosyalar: string[]
}

export interface ServisAlanlari {
  cihaz: string | null
  cihazAdi: string
  seri: string
  sorun: string
  adres: string | null
  adresMetni: string
  zaman: string | null
  aciklama: string
  dosyalar: string[]
}

export const BOS_IADE: IadeAlanlari = { siparis: null, urun: null, miktar: '', neden: null, aciklama: '', dosyalar: [] }
export const BOS_SERVIS: ServisAlanlari = { cihaz: null, cihazAdi: '', seri: '', sorun: '', adres: null, adresMetni: '', zaman: null, aciklama: '', dosyalar: [] }

/** Sipariş seçeneğinin yazısı: "no · tarih" (numara yoksa yalnız tarih). */
export function siparisYazisi(s: IadeSiparisi, dil: Dil): string {
  return [s.no ?? '', siparisTarihi(s.tarih, dil)].filter((p) => p !== '').join(' · ')
}

export type IadeDogrulama = { tur: 'tamam'; kalemId: string; siparisId: string; miktar: number; neden: string } | { tur: 'hata'; kod: 'eksik' | 'uzun' } | { tur: 'hata'; kod: 'miktar'; adet: number }

/**
 * İade formunun İSTEMCİ doğrulaması (IS-19, IM-5): sipariş, ürün, miktar ve neden gerekli; miktar tam sayı ≥ 1 ve siparişteki adetten fazla olamaz.
 * Sunucu aynı kuralı yeniden denetler (`iadeTalebiOlustur`); burası yalnız kullanıcıya hızlı ve tek satırlık iletidir. Gönderilecek değerler seçilen
 * siparişin kendi kalemlerinden alınır (listede olmayan kimlik "eksik" sayılır).
 */
export function iadeDogrula(d: IadeAlanlari, siparisler: readonly IadeSiparisi[]): IadeDogrulama {
  const siparis = siparisler.find((s) => s.id === d.siparis)
  const kalem = siparis?.kalemler.find((k) => k.id === d.urun)
  const metin = d.miktar.trim()
  if (siparis === undefined || kalem === undefined || d.neden === null || !/^\d+$/.test(metin) || Number(metin) < 1) return { tur: 'hata', kod: 'eksik' }
  const miktar = Number(metin)
  if (miktar > kalem.adet) return { tur: 'hata', kod: 'miktar', adet: kalem.adet }
  // Açıklama sınırı sunucuyla aynıdır (kırpılmış uzunluk, `IADE_ACIKLAMA_UST_SINIRI`): aşarsa tek satır hata ve ağa çıkılmaz.
  if (d.aciklama.trim().length > IADE_ACIKLAMA_UST_SINIRI) return { tur: 'hata', kod: 'uzun' }
  return { tur: 'tamam', siparisId: siparis.id, kalemId: kalem.id, miktar, neden: d.neden }
}

/** Seçilen dosya adlarını gösterir; her ad yanında 44 px "Fotoğrafı kaldır" düğmesi vardır. Dosyalar yüklenmez (A). */
/** "Fotoğraf gönderimi henüz açık değil": ayrı sözlük anahtarı yok; mevcut "Fotoğraflar" ve "Gönderim henüz açık değil" anahtarlarından kurulur (GEÇİCİ, raporda). */
export function fotoKapaliMetni(m: M): string {
  return `${m('isv.fotolar')}: ${m('geriarama.kapali')}`
}

/**
 * Fotoğraf alanı (prototip: yerel dosya girişi `accept="image/*" multiple`, en az 44 yüksek, body-small yazı). Yükleme ucu YOK: giriş KAPALI (disabled), seçilen dosya
 * kaybolurdu; yanında "Fotoğraflar: Gönderim henüz açık değil" yazar. Sahte başarı ve önizleme yoktur; etiket erişilebilirdir (label for).
 */
function FotoAlani({ m }: { m: M }) {
  const kimlik = useId()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)' /* prototip etiket ile giriş arası 6 */ }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--bosluk-8)' /* 320 px: sığmazsa yazı alt satıra iner */ }}>
        <label htmlFor={kimlik} style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))', whiteSpace: 'nowrap' }}>
          {m('isv.f-foto').replace('{n}', String(EN_COK_FOTO))}
        </label>
        <span id={`${kimlik}-kapali`} data-foto-kapali="" style={{ fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--primary-navy))', whiteSpace: 'nowrap' }}>
          {m('geriarama.kapali')}
        </span>
      </div>
      <input id={kimlik} type="file" accept="image/*" multiple disabled aria-describedby={`${kimlik}-kapali`} style={{ minHeight: 'var(--bosluk-44)', fontSize: 'var(--size-body-small)' }} />
    </div>
  )
}

const KOLON = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' } as const /* prototip alan aralığı 12 */

export function IadeFormu({
  m,
  dil,
  d,
  g,
  siparisler,
  okunamadi,
}: {
  m: M
  dil: Dil
  d: IadeAlanlari
  g: (e: Partial<IadeAlanlari>) => void
  siparisler: readonly IadeSiparisi[]
  /** Sipariş okuması başarısızsa true: seçenek listesi boştur ve bunun "sipariş yok" olmadığı söylenir. */
  okunamadi: boolean
}) {
  const siparis = siparisler.find((s) => s.id === d.siparis)
  return (
    <div style={KOLON}>
      {okunamadi ? (
        <p role="alert" style={{ margin: 0, fontSize: 'var(--size-body)', color: 'hsl(var(--text-body))' }}>
          {m('hesap.liste.okunamadi')}
        </p>
      ) : null}
      {/* Sipariş değişince ürün sıfırlanır (IS-17); seçenekler yalnız kullanıcının kendi siparişleri ve o siparişin kalemleridir (IM-6). */}
      <SelectField
        baslik={m('isv.f-siparis')}
        secenekler={siparisler.map((s) => ({ deger: s.id, ad: siparisYazisi(s, dil) }))}
        secili={d.siparis}
        onSec={(siparisId) => g({ siparis: siparisId, urun: null, miktar: '' })}
        yerTutucu={m('isv.f-sec')}
      />
      <SelectField
        baslik={m('isv.f-urun')}
        secenekler={(siparis?.kalemler ?? []).map((k) => ({ deger: k.id, ad: `${k.ad} (${k.adet})` }))}
        secili={d.urun}
        onSec={(urun) => g({ urun })}
        yerTutucu={m('isv.f-sec')}
      />
      <TextField etiket={m('isv.f-miktar')} deger={d.miktar} onDeger={(miktar) => g({ miktar })} sayisal />
      <SelectField
        baslik={m('isv.f-neden')}
        secenekler={IADE_NEDENLERI.map((n) => ({ deger: n.deger, ad: m(n.anahtar) }))}
        secili={d.neden}
        onSec={(neden) => g({ neden })}
        yerTutucu={m('isv.f-sec')}
      />
      <TextField etiket={m('isv.f-aciklama')} deger={d.aciklama} onDeger={(aciklama) => g({ aciklama })} cokSatir />
      <FotoAlani m={m} />
    </div>
  )
}

export function ServisFormu({
  m,
  dil,
  adresler,
  siparisler,
  d,
  g,
  park = [],
}: {
  m: M
  dil: Dil
  adresler: readonly ServisAdresi[]
  siparisler: readonly IadeSiparisi[]
  d: ServisAlanlari
  g: (e: Partial<ServisAlanlari>) => void
  /** Cihaz parkı (garantili cihazlar; prototipte seçeneklerin başında `@park|id`). Kaynak yokken boştur. */
  park?: readonly GarantiSatiri[]
}) {
  // Cihaz seçenekleri: önce cihaz parkı (varsa), sonra siparişlerdeki ürünler ve elle yazma seçeneği.
  const parkSecenekleri = park.map((c) => ({ deger: `${PARK_ONEKI}${c.id}`, ad: [c.ad, c.seri ?? '', siparisTarihi(c.sevk, dil)].filter((p) => p !== '').join(' · ') }))
  const cihazlar = parkSecenekleri.concat(siparisler.flatMap((s) => s.kalemler.map((k) => ({ deger: `${s.id}|${k.id}`, ad: [k.ad, s.no ?? siparisTarihi(s.tarih, dil)].filter((p) => p !== '').join(' · ') }))))
  return (
    <div style={KOLON}>
      <SelectField
        baslik={m('isv.f-cihaz')}
        secenekler={[...cihazlar, { deger: 'elle', ad: m('isv.f-cihaz-elle') }]}
        secili={d.cihaz}
        onSec={(cihaz) => g({ cihaz })}
        yerTutucu={m('isv.f-sec')}
      />
      {d.cihaz === 'elle' ? <TextField etiket={m('isv.f-cihaz-ad')} deger={d.cihazAdi} onDeger={(cihazAdi) => g({ cihazAdi })} /> : null}
      <TextField etiket={m('isv.f-seri')} deger={d.seri} onDeger={(seri) => g({ seri })} />
      <TextField etiket={m('isv.f-sorun')} deger={d.sorun} onDeger={(sorun) => g({ sorun })} cokSatir yerTutucu={m('isv.f-sorun-ipucu')} />
      <SelectField
        baslik={m('isv.f-adres')}
        secenekler={[
          ...adresler.map((a) => ({ deger: a.id, ad: [a.label, a.district, a.city].filter((p) => p !== null && p !== '').join(' · ') })),
          { deger: 'baska', ad: m('isv.f-adres-elle') },
        ]}
        secili={d.adres}
        onSec={(adres) => g({ adres })}
        yerTutucu={m('isv.f-sec')}
      />
      {d.adres === 'baska' ? <TextField etiket={m('isv.f-adres-yaz')} deger={d.adresMetni} onDeger={(adresMetni) => g({ adresMetni })} cokSatir /> : null}
      <SelectField
        baslik={m('isv.f-zaman')}
        secenekler={SERVIS_ZAMANLARI.map((z) => ({ deger: z.deger, ad: m(z.anahtar) }))}
        secili={d.zaman}
        onSec={(zaman) => g({ zaman })}
        yerTutucu={m('isv.f-sec')}
      />
      <TextField etiket={m('isv.f-aciklama')} deger={d.aciklama} onDeger={(aciklama) => g({ aciklama })} cokSatir />
      <FotoAlani m={m} />
    </div>
  )
}
