import React from 'react'
export interface ModelRowUrun { sku: string; ad: string; degerler?: Array<{ v?: string | null; birim?: string }> }
export const MODEL_ROW_COLUMNS = (n: number, bilgi?: boolean) => String(n) + String(bilgi)
export function ModelRow({ urun }: { urun: ModelRowUrun } & Record<string, unknown>) { return <div>{urun.ad}</div> }
