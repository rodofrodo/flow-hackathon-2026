import { useEffect, useState } from 'react'

function App() {
  const [status, setStatus] = useState(null)
  const [error, setError] = useState(null)

  const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'

  useEffect(() => {
    fetch(`${API_URL}/api/test-all`)
      .then((res) => res.json())
      .then((data) => setStatus(data))
      .catch((err) => setError(err.message))
  }, [])

  return (
    <div style={{ padding: '2rem', fontFamily: 'sans-serif' }}>
      <h1>Test połączenia</h1>
      {error && <p style={{ color: 'red' }}>Błąd połączenia z backendem: {error}</p>}
      {status && (
        <pre style={{ background: '#222', color: '#0f0', padding: '1rem' }}>
          {JSON.stringify(status, null, 2)}
        </pre>
      )}
    </div>
  )
}

export default App
