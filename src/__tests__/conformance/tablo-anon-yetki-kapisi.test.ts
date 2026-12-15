/**
 * INV-TABLO-ANON-YETKI-1 — yeni tablo, istemci rollerinin varsayılan yetkileriyle DOĞMAZ (ALT-309).
 *
 * NİÇİN VAR (canlı ölçüm, 15 Aralık 2026, yalnız SELECT):
 *   · public şemasının varsayılan yetkisi (pg_default_acl, postgres ve supabase_admin) yeni her
 *     tabloya anon ve authenticated için `arwdDxtm` veriyor: SELECT, INSERT, UPDATE, DELETE ve
 *     TRUNCATE dahil. TRUNCATE RLS'e tabi değildir.
 *   · public'teki 95 tablonun 45'inde anon'un TRUNCATE yetkisi var (eski tablolar; temizliği
 *     ALT-309'un migration işi). ERP-0, ERP-1a ve K19 tabloları `revoke all … from public, anon,
 *     authenticated` ile doğduğu için temiz (ölçüldü: 11/11 false).
 *   · Kural migration yazarının hafızasında duruyordu; bu kapı onu yazılı hâle getirir ki ERP-1b
 *     ve sonrası tablolar baştan temiz doğsun (OPS kararı, 15 Aralık).
 *
 * NE ÖLÇER: `KESIM` damgasından yeni her migration dosyasında `create table public.<ad>` gören her
 * tablo için, AYNI dosyada o tabloyu hedefleyen ve hem anon'u hem authenticated'ı kapsayan bir
 * `revoke all` (ya da `revoke … truncate …`) bulunmalı. Gerekli yetki sonradan açıkça GRANT edilir
 * (ERP-1a kalıbı: önce hepsi geri alınır, sonra kolon düzeyinde verilir).
 *
 * NE ÖLÇMEZ: canlıdaki gerçek ACL'yi (o, ALT-309 migration'ının kanıtı ve CI PG testlerinin işi);
 * `KESIM`'den eski dosyaları (eski 45 tablo ALT-309'da ayrıca temizlenir).
 */
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const KOK = path.resolve(__dirname, '../../..')
const MIGRATION_DIZINI = path.join(KOK, 'supabase/migrations')

/** Bu damgadan (dahil) yeni dosyalar kapsanır. 20261214…: ERP-1a gerçek kapsama örneği olarak girer. */
const KESIM = '20261214000000'

/** SQL yorumlarını atar; gerekçe metnindeki `create table` sözü tablo sayılmasın. */
export function yorumsuzSql(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split('\n')
    .map((s) => s.replace(/--.*$/, ''))
    .join('\n')
}

export interface Ihlal {
  tablo: string
  eksikRoller: string[]
}

/** Bir migration metnindeki yeni tabloları ve eksik revoke'ları döker. */
export function tabloYetkiIhlalleri(hamSql: string): { tablolar: string[]; ihlaller: Ihlal[] } {
  const sql = yorumsuzSql(hamSql).toLowerCase()
  const tablolar = [
    ...sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?public\.("?)([a-z_][a-z0-9_]*)\1/g),
  ].map((m) => m[2])

  const ifadeler = sql.split(';')
  const ihlaller: Ihlal[] = []
  for (const tablo of tablolar) {
    const kapsanan = new Set<string>()
    const hedef = new RegExp(`\\bon\\s+(?:table\\s+)?(?:[a-z0-9_."]+\\s*,\\s*)*public\\.${tablo}\\b`)
    for (const ifade of ifadeler) {
      const s = ifade.replace(/\s+/g, ' ').trim()
      if (!s.startsWith('revoke ')) continue
      if (!hedef.test(s)) continue
      const yetkiKismi = s.slice('revoke '.length, s.indexOf(' on '))
      if (!/\ball\b|\btruncate\b/.test(yetkiKismi)) continue
      const rolKismi = s.slice(s.lastIndexOf(' from ') + ' from '.length)
      for (const rol of ['anon', 'authenticated']) {
        if (new RegExp(`\\b${rol}\\b`).test(rolKismi)) kapsanan.add(rol)
      }
    }
    const eksikRoller = ['anon', 'authenticated'].filter((r) => !kapsanan.has(r))
    if (eksikRoller.length) ihlaller.push({ tablo, eksikRoller })
  }
  return { tablolar, ihlaller }
}

function kapsananDosyalar(): string[] {
  return fs
    .readdirSync(MIGRATION_DIZINI)
    .filter((d) => /^\d{14}_.+\.sql$/.test(d) && d.slice(0, 14) >= KESIM)
    .sort()
}

describe('INV-TABLO-ANON-YETKI-1: yeni tablo anon/authenticated varsayılan yetkisiyle doğmaz', () => {
  it('kesimden yeni migration dosyalarındaki her yeni tablo anon ve authenticated için revoke edilir', () => {
    const dosyalar = kapsananDosyalar()
    const tumIhlaller: string[] = []
    let tabloSayisi = 0
    for (const dosya of dosyalar) {
      const { tablolar, ihlaller } = tabloYetkiIhlalleri(
        fs.readFileSync(path.join(MIGRATION_DIZINI, dosya), 'utf8'),
      )
      tabloSayisi += tablolar.length
      for (const i of ihlaller) tumIhlaller.push(`${dosya}: public.${i.tablo} → eksik ${i.eksikRoller.join(', ')}`)
    }
    // Boş evren sahte yeşildir: ERP-1a'nın 7 tablosu kapsamda olmalı.
    expect(tabloSayisi).toBeGreaterThanOrEqual(7)
    expect(tumIhlaller).toEqual([])
  })

  describe('ayrıştırıcı kolları (sabotaj)', () => {
    it('revoke yoksa iki rol de eksik', () => {
      const r = tabloYetkiIhlalleri('create table if not exists public.deneme (id uuid primary key);')
      expect(r.tablolar).toEqual(['deneme'])
      expect(r.ihlaller).toEqual([{ tablo: 'deneme', eksikRoller: ['anon', 'authenticated'] }])
    })

    it('yalnız anon geri alınırsa authenticated eksik', () => {
      const r = tabloYetkiIhlalleri(
        'create table public.deneme (id int);\nrevoke all on table public.deneme from public, anon;',
      )
      expect(r.ihlaller).toEqual([{ tablo: 'deneme', eksikRoller: ['authenticated'] }])
    })

    it('ERP-1a kalıbı geçer', () => {
      const r = tabloYetkiIhlalleri(
        'create table if not exists public.deneme (id int);\n' +
          'revoke all on table public.deneme from public, anon, authenticated;\n' +
          'grant select on table public.deneme to authenticated;',
      )
      expect(r.ihlaller).toEqual([])
    })

    it('TRUNCATE içeren hedefli revoke da sayılır', () => {
      const r = tabloYetkiIhlalleri(
        'create table public.deneme (id int);\nrevoke insert, update, delete, truncate on public.deneme from anon, authenticated;',
      )
      expect(r.ihlaller).toEqual([])
    })

    it('TRUNCATE içermeyen revoke yetmez', () => {
      const r = tabloYetkiIhlalleri(
        'create table public.deneme (id int);\nrevoke insert, update, delete on public.deneme from anon, authenticated;',
      )
      expect(r.ihlaller).toEqual([{ tablo: 'deneme', eksikRoller: ['anon', 'authenticated'] }])
    })

    it('başka tabloya yazılmış revoke sayılmaz (önek benzerliği dahil)', () => {
      const r = tabloYetkiIhlalleri(
        'create table public.deneme (id int);\nrevoke all on table public.deneme_eski from anon, authenticated;',
      )
      expect(r.ihlaller).toHaveLength(1)
    })

    it('yorum içindeki create table tablo sayılmaz', () => {
      const r = tabloYetkiIhlalleri('-- create table public.hayalet (id int);\n/* create table public.hayalet2 () */ select 1;')
      expect(r.tablolar).toEqual([])
    })
  })
})
