import { useCallback, useEffect, useMemo, useState } from "react"
import { AppShell, type CurrentUser, type Route } from "./components/AppShell"
import { InstanceBadge } from "./components/InstanceBadge"
import { ToastProvider } from "./components/ui"
import { Login } from "./pages/Login"
import { Dashboard1 } from "./pages/Dashboard1"
import { Dashboard2 } from "./pages/Dashboard2"
import { Employees } from "./pages/Employees"
import { Profiles } from "./pages/Profiles"
import { NoAccess } from "./pages/NoAccess"
import { Settings } from "./pages/Settings"
import { MODULES, type ModuleKey, type Permission } from "./data"
import { clearAuth, fetchMe, hasStoredToken, type AuthUser } from "./services/auth"
import { setUnauthorizedHandler } from "./lib/api"

type Session = {
  user: CurrentUser
  authUser: AuthUser
  allowed: ModuleKey[]
}

/** Monta a sessão a partir das permissões devolvidas pelo backend. */
function buildSession(u: AuthUser): Session {
  const allowed = MODULES.map((m) => m.key).filter((k) => u.isAdm || u.permissions[k]?.view === true)
  const name = u.email.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  return {
    user: { name, email: u.email, profile: u.isAdm ? "Administrador" : u.profile?.name ?? "Sem perfil" },
    authUser: u,
    allowed,
  }
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [route, setRoute] = useState<Route>("dashboard1")
  // Se há token salvo, tenta restaurar a sessão antes de mostrar o login
  const [restoring, setRestoring] = useState(hasStoredToken)

  const startSession = useCallback((u: AuthUser) => {
    const s = buildSession(u)
    setSession(s)
    setRoute(s.allowed[0] ?? "settings")
  }, [])

  const logout = useCallback(() => {
    clearAuth()
    setSession(null)
  }, [])

  // Token expirado/revogado em qualquer chamada -> volta para o login
  useEffect(() => {
    setUnauthorizedHandler(logout)
    return () => setUnauthorizedHandler(null)
  }, [logout])

  useEffect(() => {
    if (!restoring) return
    fetchMe()
      .then(startSession)
      .catch(() => clearAuth())
      .finally(() => setRestoring(false))
  }, [restoring, startSession])

  const can = useCallback(
    (mod: ModuleKey, perm: Permission) =>
      !!session && (session.authUser.isAdm || session.authUser.permissions[mod]?.[perm] === true),
    [session],
  )

  const authorized = useMemo(
    () => (session ? route === "settings" || session.allowed.includes(route as ModuleKey) : false),
    [session, route],
  )

  if (restoring) {
    return <div className="flex min-h-full items-center justify-center bg-[var(--color-bg)]" aria-busy="true" />
  }

  if (!session) {
    return (
      <ToastProvider>
        <InstanceBadge />
        <Login onSuccess={startSession} />
      </ToastProvider>
    )
  }

  function navigate(r: Route) {
    setRoute(r)
  }

  const canManage = can("employees", "edit") || can("profiles", "edit")
  const home: Route = session.allowed[0] ?? "settings"

  return (
    <ToastProvider>
      <InstanceBadge />
      <AppShell
        route={route}
        onNavigate={navigate}
        allowed={session.allowed}
        user={session.user}
        onLogout={logout}
        onOpenSettings={() => setRoute("settings")}
      >
        {!authorized ? (
          <NoAccess onBack={() => setRoute(home)} />
        ) : route === "settings" ? (
          <Settings
            user={session.user}
            canManage={canManage}
            onLogout={logout}
            onNavigate={navigate}
          />
        ) : route === "dashboard1" ? (
          <Dashboard1 />
        ) : route === "dashboard2" ? (
          <Dashboard2 />
        ) : route === "employees" ? (
          <Employees
            canCreate={can("employees", "create")}
            canEdit={can("employees", "edit")}
            canDelete={can("employees", "delete")}
            currentUserId={session.authUser.id}
            isAdmin={session.authUser.isAdm}
          />
        ) : (
          <Profiles
            canCreate={can("profiles", "create")}
            canEdit={can("profiles", "edit")}
            canDelete={can("profiles", "delete")}
          />
        )}
      </AppShell>
    </ToastProvider>
  )
}
