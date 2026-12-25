'use client'

import { useState } from 'react'

import { Button } from '@/components/ds/button'

import { type HesapAnahtari, type HesapMetni, hesapMetni } from './metin'

/**
 * Siparişlerim "Faturayı indir" (STS-82; prototip Hesap.dc `faturaIndir`, geçişte-önce-çalışmalı tablosu kuralı: arka ucu olmayan öğe ÇİZİLİR,
 * basınca sözlükten "Henüz açık değil" der, sahte indirme ya da başarı yok). Fatura PDF'i için müşteri okuma politikası (`order_invoices`, ALT-401 K2)
 * yok; bu yüzden düğme hiçbir ağ çağrısı yapmaz. Bağlanınca bu bileşen gerçek indirme bağlantısıyla değişir.
 */
export interface FaturaIndirProps {
  metin: HesapMetni
}

export function FaturaIndir({ metin }: FaturaIndirProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  const [basildi, setBasildi] = useState(false)
  return (
    <>
      <Button tur="sade" onClick={() => setBasildi(true)}>
        {m('hf.fatura-indir')}
      </Button>
      <span aria-live="polite" data-fatura-indir-iletisi="" style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))' }}>
        {basildi ? m('odeme.henuz-acik-degil') : null}
      </span>
    </>
  )
}
