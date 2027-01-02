import React from 'react'
import { AcilisKatmani, type AcilisEkraniProps } from './AcilisKatmani'
import './venthub-acilis-13c.css'
import './acilis-katman.css'

export type { AcilisEkraniProps, AcilisGrubu } from './AcilisKatmani'

/**
 * Açılış marka animasyonunun dışa açık ucu (URN-212). `'use client'` YOKTUR: global CSS burada içe alınır; istemci
 * dosyasında CSS içe alımı INV-YENI-SITE-SOZLUK-3 kapanış tarayıcısında çözülemez sayılır.
 */
export function AcilisEkrani(props: AcilisEkraniProps) {
  return <AcilisKatmani {...props} />
}
