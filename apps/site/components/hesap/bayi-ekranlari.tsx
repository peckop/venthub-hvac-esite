'use client'

import { useState } from 'react'
import { Button } from '@/components/ds/button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { SelectField, Segmented, TextField } from '@/components/ds/form'
import { Card } from '@/components/ds/surface'
import { hesapMetni, type HesapAnahtari, type HesapMetni } from './metin'

/**
 * Bayi (cari bağlı) hesabının dört ekranı (TSR-199, HB-14..26): Hızlı sipariş, Hesap durumu, Belgelerim, Kişiler. Cari, ekstre, belge ve
 * kişi kaynakları yeni sitede YOK; bu yüzden ekranlar UÇSUZ çizilir (karar: veri olmayan yer boş durum): sayılar tire, listeler boş durum
 * metniyle, yazma düğmeleri "Gönderim henüz açık değil" der ve hiçbir ağ çağrısı, sunucu eylemi ya da dosya indirme yapılmaz.
 * Görünürlük kapısı `bayi-kapi.ts`tir; ekran kapıyı kendisi sormaz (sayfa yalnız geçen sekmeyi çizer).
 */

interface EkranProps {
  metin: HesapMetni
}

const KART: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-grid)',
  padding: 'var(--bosluk-16)',
  boxSizing: 'border-box',
  background: 'hsl(var(--surface-card))',
  border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
  borderRadius: 'var(--radius-kart)',
}

const BOLUM: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)' }
const BOLUM_12: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }

const SOLUK: React.CSSProperties = { margin: 0, fontSize: 'var(--size-body)', color: 'hsl(var(--text-body))' }

/** Yazma düğmesinin "Gönderim henüz açık değil" durumu (HT onaylı karar 6 ile aynı). */
function Kapali({ metin, acik }: { metin: HesapMetni; acik: boolean }) {
  return acik ? (
    <p role="status" style={{ margin: 0, fontSize: 'var(--size-body)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>
      {hesapMetni(metin, 'geriarama.kapali')}
    </p>
  ) : null
}

/** HB-14..16: model kodu ve adet girişi, "Listeye ekle", "Eski siparişi tekrarla" (boş). */
export function HizliSiparis({ metin }: EkranProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  const [giris, setGiris] = useState('')
  const [kapali, setKapali] = useState(false)
  return (
    <>
      <div style={KART}>
        <TextField etiket={m('hb.hizli-alan')} aciklama={m('hb.hizli-ac')} deger={giris} onDeger={setGiris} cokSatir />
        <div>
          <Button tur="ana" type="button" onClick={() => setKapali(true)}>
            {m('hb.hizli-ekle')}
          </Button>
        </div>
        <Kapali metin={metin} acik={kapali} />
      </div>
      <section style={BOLUM} aria-label={m('hb.tekrar')}>
        <SectionHeading seviye={2} baslik={m('hb.tekrar')} />
        <p style={{ ...KART, ...SOLUK }}>{m('hb.tekrar-bos')}</p>
      </section>
    </>
  )
}

/** HB-17, HB-18: bakiye ve vadesi geçen kartları (tire) ve hesap hareketleri (boş). Kalan limit yalnız cari limiti varsa çizilir: limit verisi yok. */
export function HesapDurumu({ metin }: EkranProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 10rem), 1fr))', gap: 'var(--space-grid)' }}>
        {(['hb.bakiye', 'hb.vadesi-gecen'] as const).map((anahtar) => (
          <div key={anahtar} style={{ ...KART, gap: 'var(--bosluk-4)' }}>
            <strong style={{ fontSize: 'var(--size-h3)', fontVariantNumeric: 'tabular-nums' }}>–</strong>
            <span style={SOLUK}>{m(anahtar)}</span>
          </div>
        ))}
      </div>
      <section style={BOLUM} aria-label={m('hb.hareketler')}>
        <SectionHeading seviye={2} baslik={m('hb.hareketler')} />
        <p style={{ ...KART, ...SOLUK }}>{m('hb.hareket-bos')}</p>
      </section>
    </>
  )
}

/** HB-19..22: fiyat listesi kartı ve üç belge grubu (Faturalar, İrsaliyeler, Proformalar; boş). */
export function Belgelerim({ metin }: EkranProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  const [kapsam, setKapsam] = useState<string | null>('tum')
  const [kapali, setKapali] = useState(false)
  return (
    <>
      {/* Prototip Hesap.dc belSekme: bölümler aralık 12; başlık altı açıklama SectionHeading.alt; kart (20) içinde seçici ve iki düğme tek esnek satırda (alta hizalı); belge grubu kartı dolgu 8/16, boş yazı body-small. */}
      <section style={BOLUM_12} aria-label={m('hb.fl')}>
        <SectionHeading seviye={2} baslik={m('hb.fl')} alt={m('hb.fl-ac')} />
        <Card>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 'var(--bosluk-12)' }}>
            <div style={{ flex: '1 1 var(--kolon-dar)', minWidth: 0 }}>
              <SelectField baslik={m('hb.fl-kapsam')} secenekler={[{ deger: 'tum', ad: m('hb.fl-tum') }]} secili={kapsam} onSec={setKapsam} />
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-12)' }}>
              <Button tur="ana" type="button" onClick={() => setKapali(true)}>
                {m('hb.fl-pdf')}
              </Button>
              <Button tur="cerceveli" type="button" onClick={() => setKapali(true)}>
                {m('hb.fl-excel')}
              </Button>
            </div>
          </div>
          <Kapali metin={metin} acik={kapali} />
        </Card>
      </section>
      {(['hb.b-fatura', 'hb.b-irsaliye', 'hb.b-proforma'] as const).map((anahtar) => (
        <section key={anahtar} style={BOLUM_12} aria-label={m(anahtar)}>
          <SectionHeading seviye={2} baslik={m(anahtar)} />
          <Card dolgu="var(--bosluk-8) var(--bosluk-16)">
            <span style={{ padding: 'var(--bosluk-12) 0', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{m('hb.belge-bos')}</span>
          </Card>
        </section>
      ))}
    </>
  )
}

const ROLLER = [
  { deger: 'yetkili', ad: 'hb.rol-yetkili', aciklama: 'hb.rol-ac-yetkili' },
  { deger: 'onaylayici', ad: 'hb.rol-onaylayici', aciklama: 'hb.rol-ac-onaylayici' },
  { deger: 'satinalma', ad: 'hb.rol-satinalma', aciklama: 'hb.rol-ac-satinalma' },
  { deger: 'muhasebe', ad: 'hb.rol-muhasebe', aciklama: 'hb.rol-ac-muhasebe' },
] as const

/** HB-23..26: kişi ekleme formu (ad soyad, e-posta, rol); kişi listesi kaynağı yok. Yazma kapalıdır. */
export function Kisiler({ metin }: EkranProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  const [ad, setAd] = useState('')
  const [eposta, setEposta] = useState('')
  const [rol, setRol] = useState<(typeof ROLLER)[number]['deger']>('satinalma')
  const [kapali, setKapali] = useState(false)
  const secili = ROLLER.find((r) => r.deger === rol) ?? ROLLER[2]
  return (
    <>
      {/* Prototip Hesap.dc kisSekme: kişi listesi kartı (dolgu 8/16) her durumda çizilir; satır kaynağı (cari kullanıcıları) yeni sitede yok, liste boş: kart boş kalır (prototipte de sc-for boşken aynı kart). */}
      <Card dolgu="var(--bosluk-8) var(--bosluk-16)" data-hesap-kisi-liste="">
        <div style={{ display: 'flex', flexDirection: 'column' }} />
      </Card>
    <section style={BOLUM_12} aria-label={m('hb.kisi-ekle')}>
      <SectionHeading seviye={2} baslik={m('hb.kisi-ekle')} />
      {/* Prototip Hesap.dc kisSekme: kart (20) içinde aralık 12; iki alan \`--izgara-form-site\` ızgarasında, rol seçici (etiket = erişilebilir ad), rol açıklaması caption, düğme. */}
      <Card>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-form-site)', gap: 'var(--bosluk-12)' }}>
            <TextField etiket={m('hs.ad')} deger={ad} onDeger={setAd} otomatik="off" />
            <TextField etiket={m('hs.eposta')} deger={eposta} onDeger={setEposta} tip="email" otomatik="off" />
          </div>
          <Segmented
            tur="secim"
            baslik={m('hb.kisi-rol')}
            secenekler={ROLLER.map((r) => ({ id: r.deger, ad: m(r.ad) }))}
            secili={rol}
            onSec={(id) => setRol(ROLLER.find((r) => r.deger === id)?.deger ?? 'satinalma')}
          />
          <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{m(secili.aciklama)}</span>
          <div style={{ display: 'flex' }}>
            <Button tur="ana" type="button" onClick={() => setKapali(true)}>
              {m('hb.kisi-ekle')}
            </Button>
          </div>
          <Kapali metin={metin} acik={kapali} />
        </div>
      </Card>
    </section>
    </>
  )
}
