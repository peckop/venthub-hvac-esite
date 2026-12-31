'use client'

import { type FormEvent, type ReactNode, useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { TextField } from '@/components/ds/form/TextField'
import { yetkiliAlanlari } from '@/lib/panel/teklifler/cari-olustur'

import type { Metinler } from './yeni-teklif-tipler'

/**
 * Yeni teklif belge ekranı › Yetkili "+" formu (STS-169 üçüncü tur): seçili cariye yetkili ekler. SUNUMDUR: yazma çağrısı, kilit ve bekleme durumu üst bileşendedir (`YeniTeklif`).
 * Doğrulama sunucuyla aynı çekirdektir (`yetkiliAlanlari`: ad/telefon/e-postadan biri). Ekranda yetkili ADIYLA listelendiği için burada AD ZORUNLUDUR (adsız yetkili seçicide görünmezdi).
 */
export interface YeniYetkiliFormuProps {
  readonly metin: Metinler
  readonly yazilabilir: boolean
  readonly bekliyor: boolean
  readonly onGonder: (girdi: unknown) => void
  readonly onKapat: () => void
}

type Alanlar = { ad: string; unvan: string; tel: string; eposta: string }
const BOS: Alanlar = { ad: '', unvan: '', tel: '', eposta: '' }

export function YeniYetkiliFormu({ metin, yazilabilir, bekliyor, onGonder, onKapat }: YeniYetkiliFormuProps): ReactNode {
  const M = (a: string): string => metin[a] ?? ''
  const [a, setA] = useState<Alanlar>(BOS)
  const [ileti, setIleti] = useState<string | null>(null)
  const [denendi, setDenendi] = useState(false)
  const yaz = (alan: keyof Alanlar) => (v: string) => {
    setA((o) => ({ ...o, [alan]: v }))
    setIleti(null)
  }
  const gonder = (e: FormEvent) => {
    e.preventDefault()
    if (bekliyor || !yazilabilir) return
    setDenendi(true)
    if (a.ad.trim() === '' || yetkiliAlanlari(a).durum !== 'tamam') {
      setIleti(M('yen.yetkili-dogrulama'))
      return
    }
    onGonder(a)
  }
  const adHata = denendi && a.ad.trim() === '' ? M('yen.zorunlu') : undefined
  return (
    <form noValidate data-yeni-yetkili-formu="" aria-label={M('yen.yetkili-form-baslik')} onSubmit={gonder} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-12)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))' }}>
      <b>{M('yen.yetkili-form-baslik')}</b>
      <TextField etiket={M('yen.yetkili-ad')} deger={a.ad} onDeger={yaz('ad')} zorunlu hata={adHata} />
      <TextField etiket={M('yen.yetkili-unvan')} deger={a.unvan} onDeger={yaz('unvan')} />
      <TextField etiket={M('yen.yetkili-tel')} deger={a.tel} onDeger={yaz('tel')} tip="tel" />
      <TextField etiket={M('yen.yetkili-eposta')} deger={a.eposta} onDeger={yaz('eposta')} tip="email" />
      {ileti === null ? null : (
        <span role="alert" data-yeni-yetkili-hata="" style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--status-danger))' }}>
          {ileti}
        </span>
      )}
      <div style={{ display: 'flex', gap: 'var(--bosluk-8)', justifyContent: 'flex-end' }}>
        <Button tur="cerceveli" onClick={onKapat}>
          {M('tk.vazgec')}
        </Button>
        <Button tur="ana" type="submit" disabled={bekliyor || !yazilabilir}>
          {bekliyor ? M('yen.kaydediliyor') : M('yen.yetkili-kaydet')}
        </Button>
      </div>
    </form>
  )
}
