import { describe, expect, it } from 'vitest'
import { DILLER } from '@/lib/dil'
import { sayfaBolumu } from './bolum'

/**
 * URN-189 D0: `[bolum]/[slug]` rotasında bölüm adı dile göre doğrulanır (OPS kararı: tr -> urunler / uygulama-alanlari,
 * en -> products / applications). Beklenen değerler bilerek DÜZ METİNDİR (bağımsız kaynak): üretici sabitlerden
 * (lib/rota/kural.ts BOLUMLER) türetilseydi, sabit yanlışlandığında test de aynı yöne kayar ve hep yeşil kalırdı.
 */
describe('sayfaBolumu: bölüm adı dile göre doğrulanır', () => {
  it.each([
    ['tr', 'urunler', 'urunler'],
    ['en', 'products', 'urunler'],
    ['tr', 'uygulama-alanlari', 'uygulama-alanlari'],
    ['en', 'applications', 'uygulama-alanlari'],
    // URN-202: marka sayfası (`/tr/markalar/<marka>`, `/en/brands/<marka>`) bu rotanın üçüncü bölümüdür.
    ['tr', 'markalar', 'markalar'],
    ['en', 'brands', 'markalar'],
  ] as const)('%s + %s geçerli bölümdür (%s)', (dil, bolum, beklenen) => {
    expect(sayfaBolumu(dil, bolum)).toBe(beklenen)
  })

  it.each([
    ['tr', 'products', 'İngilizce bölüm adı Türkçe adreste'],
    ['en', 'urunler', 'Türkçe bölüm adı İngilizce adreste'],
    ['tr', 'applications', 'İngilizce uygulama bölümü Türkçe adreste'],
    ['en', 'uygulama-alanlari', 'Türkçe uygulama bölümü İngilizce adreste'],
    ['tr', 'brands', 'İngilizce marka bölümü Türkçe adreste'],
    ['en', 'markalar', 'Türkçe marka bölümü İngilizce adreste'],
  ] as const)('%s + %s null döner: %s', (dil, bolum, neden) => {
    expect(sayfaBolumu(dil, bolum), neden).toBeNull()
  })

  it.each([
    'bilgi-merkezi',
    'knowledge-hub',
    'panel',
    'yasal',
    'bilinmeyen',
    '',
    'URUNLER',
    'Products',
    'urunler/',
    ' urunler',
    'urunler%2F',
    '__proto__',
    'constructor',
    'toString',
  ])('bilinmeyen ya da başka rotanın bölümü her dilde null: %j', (bolum) => {
    for (const dil of DILLER) expect(sayfaBolumu(dil, bolum)).toBeNull()
  })
})
