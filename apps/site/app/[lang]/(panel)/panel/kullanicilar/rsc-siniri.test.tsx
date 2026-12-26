import { Children, isValidElement, type ReactElement, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { DataTable } from '@/components/ds/data/DataTable'
import { TextField } from '@/components/ds/form/TextField'
import { Badge } from '@/components/ds/surface/Badge'
import { ListeSayfasi, ListeSuzgecSatiri } from '@/components/panel/liste'
import { EPOSTA_RPC } from '@/lib/panel/kullanicilar/okuma'
import { sahteIstemci } from '@/lib/panel/kullanicilar/test-istemcisi'
import { GunlukTablosu, RollerTablosu } from './bolum-tablolari'
import { KullanicilarGovdesi } from './govde'
import { KullaniciListesi } from './toplu-rol'

/**
 * RSC SINIRI (STS-126): sunucu bileşeninden `KullaniciListesi` ('use client') bileşenine geçen prop SERİLEŞTİRİLEBİLİR olmalıdır (işlev, sınıf örneği, Date, Map, Set
 * olmaz). TEK izin: sunucu eylemi referansı (burada `EYLEMLER` ile işaretli sahteler; üretimde 'use server' işlevleri sınırı geçebilir). Ortak kalıp
 * `components/panel/yazma-ortak/rsc-siniri.test.tsx`; bu dosya aynı yöntemin Kullanıcılar kopyasıdır (ortak dosyaya dokunulmadı).
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))
vi.mock('@/lib/panel/kullanicilar/kimlik', () => ({ cagiranBilgisi: async () => ({ oturumRolu: 'super_admin', kiraciId: 'k', benimId: 'b' }) }))

/** İstemci bileşenleri (kanca kullananlar): `ListeSayfasi` ve `ListeSuzgecSatiri` ortak liste kalıbındandır. */
const ISTEMCI = new Set<unknown>([ListeSayfasi, ListeSuzgecSatiri, Button, SectionHeading, Badge, DataTable, TextField, RollerTablosu, GunlukTablosu])
const EYLEMLER = new Set<unknown>()
const eylem = <T extends (...a: never[]) => unknown>(f: T): T => {
  EYLEMLER.add(f)
  return f
}

function ihlaller(deger: unknown, yol: string): string[] {
  if (deger === null || deger === undefined) return []
  const tur = typeof deger
  if (tur === 'string' || tur === 'number' || tur === 'boolean') return []
  if (tur === 'function') return EYLEMLER.has(deger) ? [] : [`${yol}: işlev`]
  if (tur !== 'object') return [`${yol}: ${tur}`]
  if (isValidElement(deger)) return []
  if (Array.isArray(deger)) return deger.flatMap((d, i) => ihlaller(d, `${yol}[${i}]`))
  const proto = Object.getPrototypeOf(deger) as unknown
  if (proto !== Object.prototype && proto !== null) return [`${yol}: ${(deger as object).constructor.name} örneği`]
  return Object.entries(deger).flatMap(([k, v]) => ihlaller(v, `${yol}.${k}`))
}

type Eleman = ReactElement<Record<string, unknown> & { children?: ReactNode }>

async function gez(dugum: ReactNode, bulgu: string[], bulunan: { n: number; gunluk?: number }): Promise<void> {
  if (!isValidElement(dugum)) return
  const el = dugum as Eleman
  if (typeof el.type === 'function' && el.type === KullaniciListesi) {
    bulunan.n += 1
    for (const [k, v] of Object.entries(el.props)) if (k !== 'children') bulgu.push(...ihlaller(v, `KullaniciListesi.${k}`))
    return
  }
  if (typeof el.type === 'function' && ISTEMCI.has(el.type)) {
    // Ortak liste kalıbının istemci parçaları: çalıştırılmaz (kanca kullanırlar); ürettikleri prop'lar düz veridir.
    if (el.type === GunlukTablosu) bulunan.gunluk = (bulunan.gunluk ?? 0) + 1
    for (const [k, v] of Object.entries(el.props)) if (k !== 'children') bulgu.push(...ihlaller(v, `${el.type.name}.${k}`))
    for (const c of Children.toArray(el.props.children)) await gez(c, bulgu, bulunan)
    return
  }
  if (typeof el.type === 'function') {
    await gez(await (el.type as (p: unknown) => ReactNode | Promise<ReactNode>)(el.props), bulgu, bulunan)
    return
  }
  for (const c of Children.toArray(el.props.children)) await gez(c, bulgu, bulunan)
}

const PROFILLER = [{ id: 'a', role: 'sales', full_name: 'Ali', created_at: '2026-12-05T10:00:00Z' }]

describe('RSC sınırı: KullaniciListesi\'ne giden prop\'lar serileştirilebilir', () => {
  it('eylemler dışında hiçbir işlev, tarih ya da sınıf örneği geçmez; liste gerçekten çizilir', async () => {
    const db = sahteIstemci({ user_profiles: PROFILLER, [EPOSTA_RPC]: [{ id: 'a', email: 'a@example.com' }] })
    const eylemler = { rolEylemi: eylem(async () => ({ ok: true }) as const), topluEylemi: eylem(async () => ({ ok: true, basarili: 0, basarisiz: 0, hatalar: [] }) as const), csvEylemi: eylem(async () => ({ ok: false, hata: { kod: 'yetkisiz' } }) as const), excelEylemi: eylem(async () => ({ ok: false, hata: { kod: 'yetkisiz' } }) as const), gunlukCsvEylemi: eylem(async () => ({ ok: false, hata: { kod: 'yetkisiz' } }) as const) }
    const bulgu: string[] = []
    const bulunan = { n: 0 }
    await gez(KullanicilarGovdesi({ supabase: db, lang: 'tr', suzgec: 'hepsi', eylemler }), bulgu, bulunan)
    expect(bulunan.n).toBe(1)
    expect(bulgu).toEqual([])
  })

  it('işlem günlüğü tablosunun CSV eylemi de yalnız eylem işaretli işlevdir (STS-138); tablo gerçekten çizilir', async () => {
    const gunluk = [{ id: 'g1', at: '2026-12-05T10:00:00Z', actor: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', table_name: 'user_profiles', row_pk: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', action: 'UPDATE', e_role: 'viewer', y_role: 'sales' }]
    const db = sahteIstemci({ user_profiles: PROFILLER, [EPOSTA_RPC]: [{ id: 'a', email: 'a@example.com' }], admin_audit_log: gunluk })
    const eylemler = { gunlukCsvEylemi: eylem(async () => ({ ok: false, hata: { kod: 'yetkisiz' } }) as const) }
    const bulgu: string[] = []
    const bulunan: { n: number; gunluk?: number } = { n: 0 }
    await gez(KullanicilarGovdesi({ supabase: db, lang: 'tr', suzgec: 'hepsi', eylemler }), bulgu, bulunan)
    expect(bulunan.gunluk).toBe(1)
    expect(bulgu).toEqual([])
    // Çapa: eylem işaretsiz bir işlev olsaydı bekçi bunu csv.eylem yolunda yakalardı.
    expect(ihlaller({ csv: { eylem: () => Promise.resolve(null) } }, 'GunlukTablosu')).toEqual(['GunlukTablosu.csv.eylem: işlev'])
  })

  it('bekçi sahte işlev prop\'unu YAKALAR (negatif çapa)', () => {
    expect(ihlaller({ etiket: () => 'x' }, 'P')).toEqual(['P.etiket: işlev'])
    expect(ihlaller(new Date(0), 'P')).toEqual(['P: Date örneği'])
    expect(ihlaller(new Set(), 'P')).toEqual(['P: Set örneği'])
  })
})
