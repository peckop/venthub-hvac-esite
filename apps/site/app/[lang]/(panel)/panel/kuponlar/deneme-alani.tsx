'use client'

import { useState } from 'react'
import { TextField } from '@/components/ds/form/TextField'
import { kuponDene, tutarCoz, type KuponKurali } from '@/lib/panel/kuponlar/deneme'

/**
 * "Sepet tutarıyla dene" alanı (şartname KP-4): kuponun sitedeki uygulamayla aynı hesabını (saf `kuponDene`, apply-coupon kuralı) sepet tutarına
 * uygular. Yazma değildir, ağ çağrısı yoktur; bu yüzden devre dışı DEĞİLDİR. Zaman yazma anında bir kez alınır (render saf kalır).
 * Metinler çağıranın sözlükten verdiği hazır metinlerdir (istemci `@/i18n` almaz); `{i}` ve `{s}` yer tutucuları burada doldurulur.
 */
export interface DenemeMetni {
  etiket: string
  bos: string
  ok: string
  uygulanmaz: string
  sifir: string
  gecersiz: string
}

export function DenemeAlani({ kural, dil, metin }: { kural: KuponKurali; dil: string; metin: DenemeMetni }) {
  const [girdi, setGirdi] = useState<{ yazi: string; an: number }>({ yazi: '', an: 0 })
  const para = (x: number): string => {
    try {
      return new Intl.NumberFormat(dil, { style: 'currency', currency: 'TRY' }).format(x)
    } catch {
      return String(x)
    }
  }

  const tutar = tutarCoz(girdi.yazi)
  let sonuc = metin.bos
  if (tutar !== null) {
    const s = kuponDene(kural, tutar, girdi.an)
    if (s.gecerli) sonuc = metin.ok.split('{i}').join(para(s.indirim)).split('{s}').join(para(s.son))
    else sonuc = s.neden === 'not_applicable' ? metin.uygulanmaz : s.neden === 'zero_discount' ? metin.sifir : metin.gecersiz
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
      <TextField etiket={metin.etiket} deger={girdi.yazi} sayisal onDeger={(yazi) => setGirdi({ yazi, an: Date.now() })} />
      <p role="status" style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
        {sonuc}
      </p>
    </div>
  )
}
