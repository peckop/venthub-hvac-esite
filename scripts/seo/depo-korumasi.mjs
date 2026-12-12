/**
 * Depo koruması — `.mjs` betikler için ince sarmalayıcı. MANTIK YOK: tek kaynak `depo-korumasi.cjs` (gsc-token.cjs ile ortak).
 * Kural ve gerekçe orada (Kanban SEO-162): çıktı/anahtar/defter yolu depo dışındaysa ya da özel arşiv deposundaysa
 * (`peckop/venthub-olcum-arsiv`) izin; herkese açık ya da doğrulanamayan her git deposu reddedilir.
 */
import { createRequire } from 'node:module'

const cekirdek = createRequire(import.meta.url)('./depo-korumasi.cjs')

/** @type {string} */
export const ARSIV_DEPO = cekirdek.ARSIV_DEPO
/** @type {(url: unknown) => boolean} */
export const arsivAdresiMi = cekirdek.arsivAdresiMi
/** @type {(metin: string) => { adresler: string[], yeniden: boolean }} */
export const originAdresleri = cekirdek.originAdresleri
/** @type {(yol: string, varMi?: (yol: string) => boolean, dosyaOku?: (yol: string) => string | null) => { izin: boolean, neden: string }} */
export const depoKorumasi = cekirdek.depoKorumasi
/** true → yol REDDEDİLİR. @type {(yol: string, varMi?: (yol: string) => boolean, dosyaOku?: (yol: string) => string | null) => boolean} */
export const depoIcindeMi = cekirdek.depoIcindeMi
