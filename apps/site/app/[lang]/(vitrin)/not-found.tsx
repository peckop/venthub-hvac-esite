import { VitrinBulunamadiGovdesi } from './bulunamadi-sunucu'

/** Bilinmeyen sayfa/grup/tür adresi: gövde `bulunamadi-sunucu.tsx`'te (ALT-461: yakalayıcı rota aynı gövdeyi sunucu HTML'ine de basar). */
export default async function VitrinBulunamadi() {
  return await VitrinBulunamadiGovdesi()
}
