import { Link } from 'react-router-dom'
import { useAuth } from '../AuthContext'

export default function Header() {
  const { user, signOut } = useAuth()
  return (
    <header className="header">
      <Link to="/" className="brand">
        <span className="pulse" aria-hidden="true" /> PingWatch
      </Link>
      {user && (
        <div className="row">
          <span className="muted">{user.name}</span>
          <button className="btn ghost small" onClick={signOut}>Log out</button>
        </div>
      )}
    </header>
  )
}
