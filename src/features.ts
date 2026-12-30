import { createContext, useContext } from 'react'

export const preferenceKey = 'dreamweaver.visible.v1'
export const pageFeatures = ['tweet', 'library', 'check', 'rhythm', 'rules', 'backup', 'commercial'] as const
export const deskFeatures = ['tweet', 'novel', 'script', 'commercial'] as const
export const allFeatures = [...deskFeatures, ...pageFeatures.slice(1, 6), 'voice', 'agent'] as const
export type Feature = (typeof allFeatures)[number]
export const isEntry = (k: Feature) => k !== 'voice' && k !== 'agent'
export const writerFeature = (start: number): Feature =>
  start === 6 ? 'novel' : start === 7 ? 'script' : 'tweet'
export const forPage = (page: number, start: number): Feature =>
  page === 0 ? writerFeature(start) : pageFeatures[page]
export function readFeatures(): Feature[] | null {
  try {
    const data = JSON.parse(localStorage.getItem(preferenceKey) ?? 'null')
    if (!Array.isArray(data)) return null
    const saved = allFeatures.filter((k) => data.includes(k))
    return saved.some(isEntry) ? saved : null
  } catch {
    return null
  }
}
export const Features = createContext<readonly Feature[]>(allFeatures)
export function useVisible() {
  const enabled = useContext(Features)
  return (id: Feature) => enabled.includes(id)
}
