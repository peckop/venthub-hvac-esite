/**
 * ktl395: seri kullanım kaydı paketi (seri_kaydi.kullanim). Paket kural türü `nesne` yalnız "nesne mi" der (dizi de nesnedir);
 * bu test her satırın gerçek biçimini (mekan, uygun evet/kosullu/teyit, kaynak; koşullu öğede kosul {tr,en}) ve kapsamı sabitler.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const paket = JSON.parse(readFileSync(join(__dirname, '..', 'paketler', 'ktl395-seri-kullanim-kaydi.json'), 'utf8'))
const UYGUN = new Set(['evet', 'kosullu', 'teyit'])
const DOLU = ['vortice-lineo-quiet', 'vortice-vort-commercial-in-line-circular']

type Oge = { mekan?: unknown; uygun?: unknown; kaynak?: unknown; kosul?: { tr?: unknown; en?: unknown } }
const metin = (v: unknown) => typeof v === 'string' && v.trim() !== ''

describe('KTL-395 paketi: seri_kaydi.kullanim', () => {
  it('yalnız boş hücreye, tek hücre türüne ve dolu iki seriye dokunmadan yazar', () => {
    expect(paket.satirlar.length).toBe(paket.beklenen_hedef)
    for (const s of paket.satirlar) {
      expect(s.tablo).toBe('katalog_aile')
      expect(s.hucre).toBe('seri_kaydi.kullanim')
      expect(s.beklenen_eski).toBeNull()
      expect(DOLU).not.toContain(s.anahtar)
    }
    expect(new Set(paket.satirlar.map((s: { anahtar: string }) => s.anahtar)).size).toBe(paket.satirlar.length)
  })
  it('her satır dolu, doğru biçimli öğe listesi taşır (teyit ayrımı korunur)', () => {
    for (const s of paket.satirlar) {
      expect(Array.isArray(s.yeni)).toBe(true)
      expect(s.yeni.length).toBeGreaterThan(0)
      for (const o of s.yeni as Oge[]) {
        expect(metin(o.mekan)).toBe(true)
        expect(UYGUN.has(String(o.uygun))).toBe(true)
        expect(metin(o.kaynak)).toBe(true)
        if (o.kosul !== undefined) {
          expect(metin(o.kosul.tr)).toBe(true)
          expect(metin(o.kosul.en)).toBe(true)
        }
      }
    }
  })
  it('kosul.en metinlerinde Türkçe harf ve "Catalogue wording" iç not başlığı yok', () => {
    const ingilizce = (paket.satirlar as { yeni: Oge[] }[]).flatMap((s) => s.yeni.map((o) => o.kosul?.en).filter((e): e is string => typeof e === 'string'))
    expect(ingilizce.length).toBeGreaterThan(0)
    for (const e of ingilizce) {
      expect(e).not.toMatch(/[çğıöşüÇĞİÖŞÜ]/)
      expect(e).not.toMatch(/catalogue wording/i)
    }
  })
  it('iç editör notları (kullanimNot, kullanimBicim) pakete girmez', () => {
    expect(JSON.stringify(paket.satirlar)).not.toMatch(/kullanimNot|kullanimBicim/)
  })
})
