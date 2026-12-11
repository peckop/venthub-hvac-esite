import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { PANEL_ROLLERI, ROLLER, panelErisimi, rolMu, rolOku, type ErisimKarari } from './roller'

/**
 * Panel kapısının saf karar tablosu (ALT-261 Dalga 0 parça G). Beklenen değerler koddan değil, cetvelden gelir:
 * plan §2.10 (rol `app_metadata.user_role`; `raw_user_meta_data` ile karar yasak; `user` panelsiz) ve
 * `rls-yetki-karari-standard.md`. Girdi biçimleri hem `getClaims()` yükünü hem `getUser()` kullanıcısını temsil eder.
 */
const kok = path.dirname(fileURLToPath(import.meta.url))

function rolluKimlik(rol: unknown): { app_metadata: unknown } {
  return { app_metadata: { user_role: rol } }
}

describe('panelErisimi karar tablosu', () => {
  const tablo: ReadonlyArray<readonly [string, unknown, ErisimKarari]> = [
    // oturum yok
    ['oturum yok (null)', null, 'reddet'],
    ['oturum yok (undefined)', undefined, 'reddet'],
    ['boş kimlik', {}, 'reddet'],
    ['app_metadata null', { app_metadata: null }, 'reddet'],
    ['app_metadata boş nesne', { app_metadata: {} }, 'reddet'],
    // kullanıcının kendi yazabildiği alan: karar kaynağı DEĞİL
    ['raw_user_meta_data/user_metadata admin, app_metadata yok', { user_metadata: { role: 'admin', user_role: 'admin' } }, 'reddet'],
    [
      'user_metadata admin, app_metadata user',
      { user_metadata: { role: 'admin', user_role: 'admin' }, app_metadata: { user_role: 'user' } },
      'reddet',
    ],
    ['raw_user_meta_data admin', { raw_user_meta_data: { role: 'admin', user_role: 'super_admin' } }, 'reddet'],
    ['üst düzey user_role admin, app_metadata yok', { user_role: 'admin' }, 'reddet'],
    ['üst düzey role admin', { role: 'admin' }, 'reddet'],
    ['app_metadata içinde yanlış anahtar (role)', { app_metadata: { role: 'admin' } }, 'reddet'],
    // geçenler
    ['app_metadata admin', rolluKimlik('admin'), 'gec'],
    ['app_metadata super_admin', rolluKimlik('super_admin'), 'gec'],
    ['app_metadata admin + user_metadata user (app kazanır)', { ...rolluKimlik('admin'), user_metadata: { role: 'user' } }, 'gec'],
    // dar küme: panele DB izni olmadan girmeyen roller (K13 açık)
    ['moderator', rolluKimlik('moderator'), 'reddet'],
    ['warehouse', rolluKimlik('warehouse'), 'reddet'],
    ['sales', rolluKimlik('sales'), 'reddet'],
    ['viewer', rolluKimlik('viewer'), 'reddet'],
    ['user (panelsiz)', rolluKimlik('user'), 'reddet'],
    // bilinmeyen / biçimi bozuk rol
    ['bilinmeyen rol root', rolluKimlik('root'), 'reddet'],
    ['ölü veri biçimi superadmin (alt çizgisiz)', rolluKimlik('superadmin'), 'reddet'],
    ['büyük harf Admin', rolluKimlik('Admin'), 'reddet'],
    ['büyük harf ADMIN', rolluKimlik('ADMIN'), 'reddet'],
    ['başında boşluk', rolluKimlik(' admin'), 'reddet'],
    ['sonunda boşluk', rolluKimlik('admin '), 'reddet'],
    ['boş metin', rolluKimlik(''), 'reddet'],
    ['tenant_admin', rolluKimlik('tenant_admin'), 'reddet'],
    // metin olmayan değerler
    ['rol sayı', rolluKimlik(1), 'reddet'],
    ['rol true', rolluKimlik(true), 'reddet'],
    ['rol null', rolluKimlik(null), 'reddet'],
    ['rol dizi ["admin"]', rolluKimlik(['admin']), 'reddet'],
    ['rol nesne', rolluKimlik({ user_role: 'admin' }), 'reddet'],
    ['app_metadata metin "admin"', { app_metadata: 'admin' }, 'reddet'],
    ['app_metadata dizi', { app_metadata: ['admin'] }, 'reddet'],
  ]

  it.each(tablo)('%s → %s', (_ad, girdi, beklenen) => {
    expect(panelErisimi(girdi as Parameters<typeof panelErisimi>[0])).toBe(beklenen)
  })

  it('rol yalnız nesnenin KENDİ alanından okunur (prototip zinciri sayılmaz)', () => {
    const turemis = Object.create({ user_role: 'admin' }) as object
    expect(panelErisimi({ app_metadata: turemis })).toBe('reddet')
    expect(panelErisimi(Object.create({ app_metadata: { user_role: 'admin' } }) as object)).toBe('reddet')
  })
})

describe('rol sözlüğü', () => {
  it('rolOku sözlükteki her rolü olduğu gibi döner, başkasını null', () => {
    for (const rol of ROLLER) expect(rolOku(rolluKimlik(rol))).toBe(rol)
    expect(rolOku(rolluKimlik('root'))).toBeNull()
    expect(rolOku(null)).toBeNull()
    expect(rolMu('admin')).toBe(true)
    expect(rolMu('Admin')).toBe(false)
    expect(rolMu(undefined)).toBe(false)
  })

  it('panel rolleri sözlüğün altkümesi; user ve DB-izinsiz roller içinde değil (en dar küme: super_admin, admin)', () => {
    expect([...PANEL_ROLLERI]).toEqual(['super_admin', 'admin'])
    for (const rol of PANEL_ROLLERI) expect(ROLLER).toContain(rol)
    expect(PANEL_ROLLERI).not.toContain('user')
  })

  it('ROLLER, canlı user_profiles_role_check ile aynı küme (son tanımlayan migration)', () => {
    const migrationKlasoru = path.resolve(kok, '../../../../supabase/migrations')
    const tanimlayanlar = readdirSync(migrationKlasoru)
      .filter((ad) => ad.endsWith('.sql'))
      .sort()
      .filter((ad) => /add\s+constraint\s+user_profiles_role_check/i.test(readFileSync(path.join(migrationKlasoru, ad), 'utf8')))
    const son = tanimlayanlar.at(-1)
    expect(son).toBeDefined()
    const metin = readFileSync(path.join(migrationKlasoru, son ?? ''), 'utf8')
    const govde = /user_profiles_role_check[\s\S]*?role\s+in\s*\(([^)]*)\)/i.exec(metin)?.[1] ?? ''
    const dbRolleri = [...govde.matchAll(/'([a-z_]+)'/g)].map((m) => m[1])
    expect([...dbRolleri].sort()).toEqual([...ROLLER].sort())
  })
})
