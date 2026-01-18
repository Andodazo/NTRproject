import { Link, useLocation } from 'react-router-dom'
import '../styles/app.css'

const NavItem = ({ to, label }: { to: string; label: string }) => {
  const loc = useLocation()
  const active = loc.pathname === to
  return (
    <Link className={active ? 'navItem navItemActive' : 'navItem'} to={to}>
      {label}
    </Link>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="appRoot">
      <header className="header">
        <div className="brand">
          <div className="brandTitle">News Trend Rating</div>
          <div className="brandSub">Stock Simulation</div>
        </div>
        <nav className="nav">
          <NavItem to="/setup" label="初期設定" />
          <NavItem to="/buy" label="購入" />
          <NavItem to="/result" label="結果" />
        </nav>
      </header>
      <main className="main">{children}</main>
      <footer className="footer">© NTR</footer>
    </div>
  )
}
