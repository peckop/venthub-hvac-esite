'use client'

import { type FormEvent, type ReactNode, useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { TextField } from '@/components/ds/form/TextField'
import { cariGirdisiniDogrula } from '@/lib/panel/teklifler/cari-olustur'

import type { Metinler } from './yeni-teklif-tipler'

/**
 * Yeni teklif belge ekranı › "+ yeni cari" formu (STS-169; işlev `cari_yetkili_ile_olustur`, #4171). Ünvan zorunlu; vergi dairesi, vergi no, fatura e-postası ve ilk yetkili
 * (ad, telefon, e-posta) isteğe bağlıdır. SUNUMDUR: yazma çağrısı, kilit ve bekleme durumu ÜST bileşendedir (`YeniTeklif`): form kapanıp açılsa da bekleyen çağrı tektir ve sunucu
 * iletisi üst bileşende görünür kalır. Burada yalnız girdi alanları ve istemci doğrulaması vardır (sunucuyla aynı çekirdek: geçersiz girdi hiç gönderilmez).
 */
export interface YeniCariFormuProps {
  readonly metin: Metinler
  /** Yazma yapılamıyorsa (ölçüm yolu) düğme pasiftir. */
  readonly yazilabilir: boolean
  /** Üst bileşendeki bekleyen yazma (cari ya da yetkili): düğme pasif, form kapatılabilir ama ikinci çağrı yapılmaz. */
  readonly bekliyor: boolean
  readonly onGonder: (girdi: unknown) => void
  readonly onKapat: () => void
}

type Alanlar = { unvan: string; vergi_dairesi: string; vergi_no: string; fatura_eposta: string; ad: string; tel: string; eposta: string }
const BOS: Alanlar = { unvan: '', vergi_dairesi: '', vergi_no: '', fatura_eposta: '', ad: '', tel: '', eposta: '' }

export function YeniCariFormu({ metin, yazilabilir, bekliyor, onGonder, onKapat }: YeniCariFormuProps): ReactNode {
  const M = (a: string): string => metin[a] ?? ''
  const [a, setA] = useState<Alanlar>(BOS)
  const [ileti, setIleti] = useState<string | null>(null)
  const [denendi, setDenendi] = useState(false)

  const girdi = { unvan: a.unvan, vergi_dairesi: a.vergi_dairesi, vergi_no: a.vergi_no, fatura_eposta: a.fatura_eposta, yetkili: { ad: a.ad, tel: a.tel, eposta: a.eposta } }
  const yaz = (alan: keyof Alanlar) => (v: string) => {
    setA((o) => ({ ...o, [alan]: v }))
    setIleti(null)
  }
  const gonder = (e: FormEvent) => {
    e.preventDefault()
    if (bekliyor || !yazilabilir) return
    setDenendi(true)
    if (cariGirdisiniDogrula(girdi) === null) {
      setIleti(M('yen.cari-dogrulama'))
      return
    }
    onGonder(girdi)
  }

  const unvanHata = denendi && a.unvan.trim() === '' ? M('yen.zorunlu') : undefined
  return (
    <form noValidate data-yeni-cari-formu="" aria-label={M('yen.cari-baslik')} onSubmit={gonder} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-12)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))' }}>
      <b>{M('yen.cari-baslik')}</b>
      <TextField etiket={M('yen.cari-unvan')} deger={a.unvan} onDeger={yaz('unvan')} zorunlu hata={unvanHata} />
      <TextField etiket={M('yen.cari-vd')} deger={a.vergi_dairesi} onDeger={yaz('vergi_dairesi')} />
      <TextField etiket={M('yen.cari-vno')} deger={a.vergi_no} onDeger={yaz('vergi_no')} sayisal />
      <TextField etiket={M('yen.cari-feposta')} deger={a.fatura_eposta} onDeger={yaz('fatura_eposta')} tip="email" />
      <b style={{ fontSize: 'var(--size-body-small)' }}>{M('yen.yetkili-baslik')}</b>
      <TextField etiket={M('yen.yetkili-ad')} deger={a.ad} onDeger={yaz('ad')} />
      <TextField etiket={M('yen.yetkili-tel')} deger={a.tel} onDeger={yaz('tel')} tip="tel" />
      <TextField etiket={M('yen.yetkili-eposta')} deger={a.eposta} onDeger={yaz('eposta')} tip="email" />
      {ileti === null ? null : (
        <span role="alert" data-yeni-cari-hata="" style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--status-danger))' }}>
          {ileti}
        </span>
      )}
      <div style={{ display: 'flex', gap: 'var(--bosluk-8)', justifyContent: 'flex-end' }}>
        <Button tur="cerceveli" onClick={onKapat}>
          {M('tk.vazgec')}
        </Button>
        <Button tur="ana" type="submit" disabled={bekliyor || !yazilabilir}>
          {bekliyor ? M('yen.kaydediliyor') : M('yen.cari-kaydet')}
        </Button>
      </div>
    </form>
  )
}
