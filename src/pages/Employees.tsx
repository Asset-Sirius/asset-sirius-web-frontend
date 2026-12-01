import { useEffect, useMemo, useState } from "react"
import { Eye, MoreHorizontal, Pencil, Plus, Trash2, UserPlus, Users } from "lucide-react"
import { PageHeader } from "../components/blocks"
import {
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  IconButton,
  Input,
  Menu,
  MenuItem,
  Modal,
  Pagination,
  PasswordInput,
  Select,
  SearchInput,
  useToast,
} from "../components/ui"
import {
  createUser,
  deleteUser,
  displayName,
  listProfileOptions,
  listUsers,
  updateUserAccess,
  type ProfileOption,
  type UserItem,
} from "../services/users"
import { apiErrorMessage } from "../services/profiles"

const PAGE_SIZE = 6
const NO_PROFILE = "none"
const MIN_PASSWORD = 8

type Form = { email: string; password: string; profileId: string; isAdm: boolean }
const emptyForm: Form = { email: "", password: "", profileId: NO_PROFILE, isAdm: false }

export function Employees({
  canCreate,
  canEdit,
  canDelete,
  currentUserId,
  isAdmin,
}: {
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
  currentUserId: string
  isAdmin: boolean
}) {
  const toast = useToast()
  const [rows, setRows] = useState<UserItem[]>([])
  const [profiles, setProfiles] = useState<ProfileOption[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState("")
  const [profileFilter, setProfileFilter] = useState("all")
  const [page, setPage] = useState(1)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<UserItem | null>(null)
  const [form, setForm] = useState<Form>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})

  const [toDelete, setToDelete] = useState<UserItem | null>(null)
  const [viewing, setViewing] = useState<UserItem | null>(null)

  useEffect(() => {
    Promise.all([listUsers(), listProfileOptions()])
      .then(([u, p]) => {
        setRows(u)
        setProfiles(p)
      })
      .catch((err) => toast({ tone: "danger", title: "Erro ao carregar funcionários", desc: apiErrorMessage(err, "Tente novamente.") }))
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const profileOptions = useMemo(
    () => [
      { value: NO_PROFILE, label: "Sem perfil (sem acesso)" },
      ...profiles.map((p) => ({ value: p.id, label: p.active ? p.name : `${p.name} (inativo)` })),
    ],
    [profiles],
  )

  const filtered = useMemo(() => {
    const q = query.toLowerCase()
    return rows.filter((r) => {
      const matchQ = r.email.toLowerCase().includes(q) || displayName(r.email).toLowerCase().includes(q)
      const matchP =
        profileFilter === "all" ||
        (profileFilter === "admin" ? r.isAdm : profileFilter === NO_PROFILE ? !r.profile : r.profile?.id === profileFilter)
      return matchQ && matchP
    })
  }, [rows, query, profileFilter])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(page, pageCount)
  const paged = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)

  /** Regras espelhadas do backend: ninguém mexe em si mesmo; só admin mexe em admin. */
  const canTouch = (u: UserItem) => u.id !== currentUserId && (isAdmin || !u.isAdm)

  function openCreate() {
    setEditing(null)
    setForm(emptyForm)
    setErrors({})
    setFormOpen(true)
  }
  function openEdit(u: UserItem) {
    setEditing(u)
    setForm({ email: u.email, password: "", profileId: u.profile?.id ?? NO_PROFILE, isAdm: u.isAdm })
    setErrors({})
    setFormOpen(true)
  }

  async function save() {
    const profileId = form.profileId === NO_PROFILE ? null : form.profileId
    setSaving(true)
    try {
      if (editing) {
        const access: { profileId: string | null; isAdm?: boolean } = { profileId }
        if (isAdmin) access.isAdm = form.isAdm
        const updated = await updateUserAccess(editing.id, access)
        setRows((r) => r.map((x) => (x.id === editing.id ? updated : x)))
        toast({ tone: "success", title: "Acesso atualizado", desc: updated.email })
      } else {
        const errs: typeof errors = {}
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) errs.email = "E-mail inválido."
        if (form.password.length < MIN_PASSWORD) errs.password = `A senha precisa ter ao menos ${MIN_PASSWORD} caracteres.`
        setErrors(errs)
        if (Object.keys(errs).length) return
        const created = await createUser(form.email.trim(), form.password, profileId)
        setRows((r) => [created, ...r])
        toast({ tone: "success", title: "Funcionário cadastrado", desc: `${created.email} foi adicionado.` })
      }
      setFormOpen(false)
    } catch (err: any) {
      if (err?.status === 409) setErrors({ email: "Este e-mail já está cadastrado." })
      else toast({ tone: "danger", title: "Não foi possível salvar", desc: apiErrorMessage(err, "Tente novamente.") })
    } finally {
      setSaving(false)
    }
  }

  async function confirmDelete() {
    if (!toDelete) return
    try {
      await deleteUser(toDelete.id)
      setRows((r) => r.filter((x) => x.id !== toDelete.id))
      toast({ tone: "danger", title: "Funcionário removido", desc: `${toDelete.email} perdeu o acesso.` })
    } catch (err) {
      toast({ tone: "danger", title: "Não foi possível excluir", desc: apiErrorMessage(err, "Tente novamente.") })
    } finally {
      setToDelete(null)
    }
  }

  const accessLabel = (u: UserItem) => (u.isAdm ? "Administrador (total)" : u.profile?.name ?? "Sem perfil")

  return (
    <div className="anim-fade">
      <PageHeader
        title="Funcionários"
        description="Gerencie os usuários com acesso à plataforma."
        actions={
          canCreate && (
            <Button icon={<Plus size={16} />} onClick={openCreate}>
              Novo funcionário
            </Button>
          )
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[var(--color-border)] p-4 lg:flex-row lg:items-center">
          <SearchInput value={query} onChange={(v) => { setQuery(v); setPage(1) }} placeholder="Buscar por nome ou e-mail..." className="lg:max-w-xs lg:flex-1" />
          <div className="flex gap-3">
            <Select
              value={profileFilter}
              onChange={(v) => { setProfileFilter(v); setPage(1) }}
              options={[
                { value: "all", label: "Todos os perfis" },
                { value: "admin", label: "Administradores" },
                ...profileOptions,
              ]}
              className="min-w-[200px]"
            />
          </div>
        </div>

        {loading ? (
          <p className="py-10 text-center t-small text-[var(--color-text-muted)]">Carregando funcionários…</p>
        ) : paged.length === 0 ? (
          <EmptyState
            icon={<Users size={22} />}
            title="Nenhum funcionário encontrado"
            description="Ajuste os filtros de busca ou cadastre um novo funcionário para começar."
            action={canCreate && <Button icon={<UserPlus size={16} />} onClick={openCreate}>Novo funcionário</Button>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left">
              <thead>
                <tr className="border-b border-[var(--color-border)]">
                  {["Nome", "Perfil", "Acesso", ""].map((h) => (
                    <th key={h} className="px-5 py-3 t-label">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paged.map((u) => (
                  <tr key={u.id} className="group border-b border-[var(--color-border)] transition-colors last:border-0 hover:bg-[var(--color-surface-hover)]">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <Avatar name={displayName(u.email)} size={34} />
                        <div className="min-w-0">
                          <p className="text-[0.875rem] font-medium text-[var(--color-text)]">
                            {displayName(u.email)}
                            {u.id === currentUserId && <span className="ml-2 text-[0.75rem] text-[var(--color-text-muted)]">(você)</span>}
                          </p>
                          <p className="truncate text-[0.75rem] text-[var(--color-text-muted)]">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-[0.8125rem] text-[var(--color-text-secondary)]">{u.profile?.name ?? "—"}</td>
                    <td className="px-5 py-3.5">
                      {u.isAdm ? (
                        <Badge tone="brand">Administrador</Badge>
                      ) : u.profile ? (
                        <Badge tone="success">Perfil</Badge>
                      ) : (
                        <Badge tone="neutral">Sem acesso</Badge>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Menu
                        trigger={
                          <IconButton className="opacity-60 group-hover:opacity-100" aria-label="Ações">
                            <MoreHorizontal size={18} />
                          </IconButton>
                        }
                      >
                        {(close) => (
                          <>
                            <MenuItem icon={<Eye size={15} />} onClick={() => { setViewing(u); close() }}>
                              Visualizar
                            </MenuItem>
                            {canEdit && canTouch(u) && (
                              <MenuItem icon={<Pencil size={15} />} onClick={() => { openEdit(u); close() }}>
                                Editar acesso
                              </MenuItem>
                            )}
                            {canDelete && canTouch(u) && (
                              <>
                                <div className="my-1 h-px bg-[var(--color-border)]" />
                                <MenuItem icon={<Trash2 size={15} />} danger onClick={() => { setToDelete(u); close() }}>
                                  Excluir
                                </MenuItem>
                              </>
                            )}
                          </>
                        )}
                      </Menu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && paged.length > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-[var(--color-border)] px-5 py-3.5 sm:flex-row">
            <p className="text-[0.75rem] text-[var(--color-text-muted)] tnum">
              {filtered.length} funcionário{filtered.length !== 1 ? "s" : ""} · página {current} de {pageCount}
            </p>
            <Pagination page={current} pageCount={pageCount} onPage={setPage} />
          </div>
        )}
      </Card>

      {/* Create / Edit */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Editar acesso" : "Novo funcionário"}
        description={editing ? "Altere o perfil de acesso do funcionário." : "Cadastre um novo usuário com acesso à plataforma."}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>Cancelar</Button>
            <Button loading={saving} onClick={save}>{editing ? "Salvar alterações" : "Cadastrar funcionário"}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Input
            label="E-mail"
            type="email"
            value={form.email}
            disabled={!!editing}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            error={errors.email}
            placeholder="nome@assetsirius.com.br"
          />
          {!editing && (
            <PasswordInput
              label="Senha inicial"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              error={errors.password}
              placeholder={`Mínimo de ${MIN_PASSWORD} caracteres`}
            />
          )}
          <Select label="Perfil" value={form.profileId} onChange={(v) => setForm({ ...form, profileId: v })} options={profileOptions} />
          {editing && isAdmin && (
            <Checkbox
              checked={form.isAdm}
              onChange={(v) => setForm({ ...form, isAdm: v })}
              label="Administrador (acesso total, ignora o perfil)"
            />
          )}
        </div>
      </Modal>

      {/* View */}
      <Modal open={!!viewing} onClose={() => setViewing(null)} title="Detalhes do funcionário">
        {viewing && (
          <div className="flex flex-col gap-5">
            <div className="flex items-center gap-3.5">
              <Avatar name={displayName(viewing.email)} size={52} />
              <div>
                <p className="t-h3">{displayName(viewing.email)}</p>
                <p className="t-small text-[var(--color-text-secondary)]">{viewing.email}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-border)]">
              {[
                ["Perfil", viewing.profile?.name ?? "—"],
                ["Acesso", accessLabel(viewing)],
              ].map(([k, v]) => (
                <div key={k} className="bg-[var(--color-surface)] px-4 py-3">
                  <p className="t-label">{k}</p>
                  <p className="mt-1 text-[0.875rem] text-[var(--color-text)]">{v}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      {/* Delete */}
      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Excluir funcionário?"
        description="O usuário será removido e perderá o acesso imediatamente. Esta ação não pode ser desfeita."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setToDelete(null)}>Cancelar</Button>
            <Button variant="danger" icon={<Trash2 size={15} />} onClick={confirmDelete}>Excluir funcionário</Button>
          </>
        }
      >
        {toDelete && (
          <div className="flex items-center gap-3 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-4 py-3">
            <Avatar name={displayName(toDelete.email)} size={38} />
            <div>
              <p className="text-[0.875rem] font-medium text-[var(--color-text)]">{displayName(toDelete.email)}</p>
              <p className="text-[0.75rem] text-[var(--color-text-muted)]">{toDelete.email}</p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
