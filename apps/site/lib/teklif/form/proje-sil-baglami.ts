'use client'

import { createContext } from 'react'

/**
 * Belirli bir projenin hücresinden kalem siler. Gönderim sürerken kullanıcı projeyi değiştirebilir; başarıdan sonra silme,
 * gönderim BAŞLARKEN alınan projeye uygulanır (öbür projenin aynı kodlu satırına dokunulmaz). Kabuk (`teklif-kabugu.tsx`) kendi
 * deposunun `silProjede`sini sağlar; sağlayıcı yoksa form etkin projeden siler.
 */
export type ProjedenSil = (sku: string, proje: string) => void

export const ProjedenSilBaglam = createContext<ProjedenSil | null>(null)
