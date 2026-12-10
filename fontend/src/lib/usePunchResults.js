import { useEffect, useState } from 'react'
import { punchResults } from './services.js'

// A patient's boxing-game sessions, newest first: fetch on mount, poll, and
// re-read on local changes / other tabs — same approach as useSharedGarden.
export function usePunchResults(patientId) {
  const [list, setList] = useState(() => punchResults.get(patientId))
  useEffect(() => {
    let alive = true
    const refresh = () => { if (alive) setList(punchResults.get(patientId)) }
    refresh()
    punchResults.pull(patientId).then(refresh)
    const poll = setInterval(() => punchResults.pull(patientId).then(refresh), 8000)
    window.addEventListener('rehabai:punch-results', refresh)
    window.addEventListener('storage', refresh)
    return () => {
      alive = false
      clearInterval(poll)
      window.removeEventListener('rehabai:punch-results', refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [patientId])
  return list
}
