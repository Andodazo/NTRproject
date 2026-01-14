import { useEffect, useState } from "react"

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000"

export default function App() {
  const [health, setHealth] = useState<any>(null)

  useEffect(() => {
    fetch(`${API_BASE}/api/health`)
      .then(r => r.json())
      .then(setHealth)
      .catch(() => setHealth({ ok: false }))
  }, [])

  return (
    <div style={{ fontFamily: "system-ui", padding: 16 }}>
      <h1>NTR Demo (Docker Starter)</h1>
      <p>Backend Health:</p>
      <pre>{JSON.stringify(health, null, 2)}</pre>

      <p style={{ marginTop: 16 }}>
        次は <code>/api/news_generate</code> を実装して、ニュースJSONとコメント生成を接続してください。
      </p>
    </div>
  )
}
