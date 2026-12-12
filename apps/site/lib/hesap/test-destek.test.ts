// @vitest-environment node
import { describe, expect, it } from 'vitest'

import {
  bul,
  bulHepsi,
  secilenKolonlar,
  semaIhlalleri,
  sahteVeritabani,
  tipKolonlari,
  yukAnahtarlari,
  type CagriKaydi,
  type TabloYuzeyi,
} from './test-destek'

/**
 * Sahte istemcinin ve şema ihlali denetçisinin kendi sınaması (STS-7 PR-2). Domain testleri bu izleyiciye güvenir; izleyici
 * yanlış kaydederse tüm domain testleri sahte yeşile döner, bu yüzden burada iki yönlü ölçülür: doğru kayıt ve BİLEREK bozulmuş kayıt.
 */

const YUZEYLER: Record<string, TabloYuzeyi> = {
  user_addresses: {
    okunan: ['id', 'city'],
    yazilan: ['user_id', 'city'],
    guncellenen: ['city'],
    silinebilir: true,
    kullaniciSuzgeci: true,
  },
  venthub_returns: { okunan: ['id', 'status'], yazilan: ['user_id', 'reason'], kullaniciSuzgeci: true },
}

async function zincirKos() {
  const db = sahteVeritabani({ yanit: () => ({ data: [{ id: 'a' }], error: null, status: 200 }) })
  await db.ham.from('user_addresses').select('id,city').eq('user_id', 'u-1').neq('id', 'x').order('city', { ascending: false })
  await db.ham.from('user_addresses').insert({ user_id: 'u-1', city: 'x' }).select('id').single()
  await db.ham.from('user_addresses').update({ city: 'y' }).eq('id', 'a').eq('user_id', 'u-1').select('id').maybeSingle()
  await db.ham.from('user_addresses').delete().match({ id: 'a', user_id: 'u-1' }).select('id')
  return db
}

describe('sahteVeritabani · zincir çağrıları ölçülebilir biçimde kaydedilir', () => {
  it('işlem türü, kolonlar, süzgeçler, sıralar, tekillik ve yük kaydedilir', async () => {
    const { cagrilar } = await zincirKos()
    expect(cagrilar.map((k) => k.islem)).toEqual(['select', 'insert', 'update', 'delete'])
    expect(cagrilar[0]).toMatchObject({
      tablo: 'user_addresses',
      secim: 'id,city',
      suzgecler: [
        { tur: 'eq', kolon: 'user_id', deger: 'u-1' },
        { tur: 'neq', kolon: 'id', deger: 'x' },
      ],
      siralar: [{ kolon: 'city', artan: false }],
    })
    expect(cagrilar[1]).toMatchObject({ yuk: { user_id: 'u-1', city: 'x' }, tekil: 'single', secim: 'id' })
    expect(cagrilar[2]).toMatchObject({ tekil: 'maybeSingle' })
    // match({a, b}) iki eq süzgecine açılır.
    expect(cagrilar[3]?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: 'a' },
      { tur: 'eq', kolon: 'user_id', deger: 'u-1' },
    ])
  })

  it('yanıtı test üretir; varsayılan yanıt liste için [], tekil için null (boş veri)', async () => {
    const db = sahteVeritabani()
    expect(await db.ham.from('user_addresses').select('id')).toMatchObject({ data: [], error: null })
    expect(await db.ham.from('user_addresses').select('id').maybeSingle()).toMatchObject({ data: null, error: null })
  })

  it('yanıt üreticisi fırlatırsa sorgu REDDEDİLİR (ağ istisnası)', async () => {
    const db = sahteVeritabani({
      yanit: () => {
        throw new Error('ağ koptu')
      },
    })
    await expect(db.ham.from('user_addresses').select('id')).rejects.toThrow('ağ koptu')
  })

  it('select(*) ve boş select FIRLATIR: hesabım servisleri yıldız kullanamaz', () => {
    const db = sahteVeritabani()
    expect(() => db.ham.from('user_addresses').select('*')).toThrow(/select\(\*\) yasak/)
    expect(() => db.ham.from('user_addresses').select()).toThrow(/select\(\*\) yasak/)
  })

  it('auth.getUser: varsayılan kullanıcı, oturumsuz, hatalı ve fırlatan biçimleri; çağrı sayılır', async () => {
    const db = sahteVeritabani()
    expect(await db.ham.auth.getUser()).toMatchObject({ data: { user: { id: 'u-1' } }, error: null })
    expect(db.oturum.cagri).toBe(1)
    expect(await sahteVeritabani({ kullanici: null }).ham.auth.getUser()).toMatchObject({ data: { user: null }, error: null })
    expect(await sahteVeritabani({ oturumHatasi: { name: 'X', message: 'm' } }).ham.auth.getUser()).toMatchObject({ error: { name: 'X' } })
    await expect(sahteVeritabani({ oturumFirlat: true }).ham.auth.getUser()).rejects.toThrow('Failed to fetch')
  })
})

describe('yardımcılar', () => {
  it('bul / bulHepsi / secilenKolonlar / yukAnahtarlari', async () => {
    const { cagrilar } = await zincirKos()
    expect(bul(cagrilar, 'user_addresses', 'insert')?.islem).toBe('insert')
    expect(bulHepsi(cagrilar, 'user_addresses', 'select')).toHaveLength(1)
    expect(bul(cagrilar, 'baska', 'select')).toBeUndefined()
    expect(secilenKolonlar(cagrilar[0])).toEqual(['id', 'city'])
    expect(secilenKolonlar(undefined)).toEqual([])
    expect(yukAnahtarlari(cagrilar[2])).toEqual(['city'])
    expect(yukAnahtarlari(cagrilar[0])).toEqual([])
  })
})

describe('semaIhlalleri · temiz çağrı temiz, bozulmuş çağrı KIRMIZI', () => {
  it('sözleşmeye uyan zincir: ihlal yok', async () => {
    const { cagrilar } = await zincirKos()
    expect(semaIhlalleri(cagrilar, YUZEYLER, 'u-1')).toEqual([])
  })

  const kayit = (ek: Partial<CagriKaydi>): CagriKaydi => ({
    tablo: 'user_addresses',
    islem: 'select',
    secim: 'id',
    yuk: undefined,
    suzgecler: [{ tur: 'eq', kolon: 'user_id', deger: 'u-1' }],
    siralar: [],
    tekil: undefined,
    ...ek,
  })

  it.each([
    ['tablo dışı erişim', kayit({ tablo: 'orders' }), ['tablo dışı: orders']],
    ['okunan dışı kolon (tenant_id sızıntısı)', kayit({ secim: 'id,tenant_id' }), ['user_addresses.select: okunan dışı kolon tenant_id']],
    ['yazılan dışı anahtar', kayit({ islem: 'insert', secim: undefined, yuk: { user_id: 'u-1', tenant_id: 't' } }), ['user_addresses.insert: yazılan dışı kolon tenant_id']],
    ['güncellemede user_id', kayit({ islem: 'update', secim: undefined, yuk: { user_id: 'u-2' } }), ['user_addresses.update: güncellenen dışı kolon user_id']],
    ['iadeye UPDATE', kayit({ tablo: 'venthub_returns', islem: 'update', secim: undefined, yuk: { status: 'approved' } }), ['venthub_returns.update: bu tablo güncellenmez', 'venthub_returns.update: güncellenen dışı kolon status']],
    ['iadeden DELETE', kayit({ tablo: 'venthub_returns', islem: 'delete', secim: undefined }), ['venthub_returns.delete: bu tablodan silinmez']],
    ['iadeye talep INSERT (yazılan listesine uyar)', kayit({ tablo: 'venthub_returns', islem: 'insert', secim: undefined, yuk: { user_id: 'u-1', reason: 'x' } }), []],
    ['kullanıcı süzgeci eksik', kayit({ suzgecler: [] }), ['user_addresses.select: user_id süzgeci yok']],
    ['başka kullanıcının süzgeci', kayit({ suzgecler: [{ tur: 'eq', kolon: 'user_id', deger: 'u-2' }] }), ['user_addresses.select: user_id süzgeci yok']],
    ['neq ile süzgeç sayılmaz', kayit({ suzgecler: [{ tur: 'neq', kolon: 'user_id', deger: 'u-1' }] }), ['user_addresses.select: user_id süzgeci yok']],
  ])('%s', (_ad, bozuk, beklenen) => {
    expect(semaIhlalleri([bozuk], YUZEYLER, 'u-1')).toEqual(beklenen)
  })

  it('yazılan listesi olmayan tabloya insert ihlaldir (yazilan tanımsız)', () => {
    const yuzey: Record<string, TabloYuzeyi> = { t: { okunan: ['id'], kullaniciSuzgeci: false } }
    const insert = kayit({ tablo: 't', islem: 'insert', secim: undefined, yuk: { a: 1 } })
    expect(semaIhlalleri([insert], yuzey, 'u-1')).toEqual(['t.insert: bu tabloya yazılmaz', 't.insert: yazılan dışı kolon a'])
  })
})

describe('tipKolonlari · database.types.ts okuyucusu', () => {
  it('bilinen tablonun Row/Insert/Update kolonlarını okur; olmayan tabloda ve bloğu olmayan görünümde fırlatır', () => {
    const satir = tipKolonlari('user_addresses', 'Row')
    expect(satir).toContain('tenant_id')
    expect(satir).toContain('is_default_shipping')
    expect(satir).not.toContain('Row')
    expect(tipKolonlari('venthub_returns', 'Insert')).toContain('order_id')
    expect(tipKolonlari('user_projects', 'Update')).toContain('name')
    expect(() => tipKolonlari('olmayan_tablo', 'Row')).toThrow(/tablo yok/)
  })
})
