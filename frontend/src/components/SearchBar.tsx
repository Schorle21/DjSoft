import { useState, type KeyboardEvent } from 'react'

interface Props {
  onSearch: (q: string) => void
  loading: boolean
}

export function SearchBar({ onSearch, loading }: Props) {
  const [value, setValue] = useState('')

  const submit = () => {
    if (value.trim()) onSearch(value.trim())
  }

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') submit()
  }

  return (
    <div className="search-bar">
      <input
        type="text"
        placeholder="Search by album or song name... (e.g. Bohemian Rhapsody, Graduation, Dark Side of the Moon)"
        value={value}
        onChange={e => setValue(e.target.value)}
        onKeyDown={onKey}
        disabled={loading}
        autoFocus
      />
      <button onClick={submit} disabled={loading || !value.trim()}>
        {loading ? <span className="spinner" /> : 'Search'}
      </button>
    </div>
  )
}
