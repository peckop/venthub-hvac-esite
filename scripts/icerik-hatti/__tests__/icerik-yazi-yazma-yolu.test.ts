import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const oku = (yol: string) => readFileSync(yol, 'utf8')
const goc = oku('supabase/migrations/20261217090000_icerik_yazi_yazma_yolu.sql')
const geri = oku('scripts/db/geri-alma/20261217090000_icerik_yazi_yazma_yolu.geri-al.sql')
const KOLONLAR = ['kart_ozeti_tr', 'kart_ozeti_en', 'guncelleme_tarihi', 'tarih_gizli']

describe('icerik_yazi yazma yolu (KTL-161)', () => {
  it('yeni kolonların okuma izni var: M2 bu tabloda kolon bazlı SELECT verir, izinsiz kolon 42501 döner', () => {
    expect(goc).toContain(`grant select (${KOLONLAR.join(', ')}) on public.icerik_yazi to anon, authenticated;`)
  })

  it('tarih varsayılan olarak gizli', () => {
    expect(goc).toContain('tarih_gizli boolean not null default true')
  })

  it('fonksiyon yamaları tekrar koşulabilir: eklenecek parça varsa atlanır', () => {
    expect(goc.match(/if position\(\$s\$[^$]+\$s\$ in v_def\) = 0 then/g)).toHaveLength(2)
    expect(goc.match(/add column if not exists/g)).toHaveLength(KOLONLAR.length)
  })

  it('geri alma dosyası kuralı, adres dondurmayı ve kolonları geri alır', () => {
    expect(geri).toContain('katalog_tablo_kurali')
    expect(geri).toContain('katalog_satir_dogrula')
    for (const k of KOLONLAR) expect(geri).toContain(`drop column if exists ${k}`)
  })
})
