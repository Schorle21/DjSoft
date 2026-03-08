import { useState, useCallback } from 'react'
import { api } from '../api'
import type { Album } from '../types'

export function useAlbumSearch() {
  const [results, setResults] = useState<Album[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  const search = useCallback(async (q: string) => {
    if (!q.trim()) return
    setQuery(q)
    setLoading(true)
    setError(null)
    try {
      const data = await api.searchAlbums(q.trim())
      setResults(data)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Search failed')
      setResults([])
    } finally {
      setLoading(false)
    }
  }, [])

  return { results, loading, error, query, search }
}
