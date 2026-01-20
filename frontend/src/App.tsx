import { Routes, Route } from "react-router-dom"
import SetupPage from "./pages/SetupPage"
import BuyPage from "./pages/BuyPage"
import ResultPage from "./pages/ResultPage"

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<SetupPage />} />
      <Route path="/buy" element={<BuyPage />} />
      <Route path="/result" element={<ResultPage />} />
    </Routes>
  )
}
