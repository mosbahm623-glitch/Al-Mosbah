import { supabase } from '../supabase'
import type { Level, Module } from './permissions'
import type { ProjectType } from '../core/format'

export type UserRow = {
  id: string
  full_name: string | null
  email: string | null
  role: 'admin' | 'owner' | 'user'
  is_active: boolean
  /** gets the low-balance alert (a project's balance fell below 50,000) */
  /** may edit the entries he recorded */
  can_edit_entries: boolean
  /** may delete the entries he recorded */
  can_delete_entries: boolean
  /** may edit his entries even after they were approved (they go back to the admin for approval) */
  can_edit_approved: boolean
  /** may use voice entry (the admin always may) */
  voice_enabled: boolean
  /** project types he may see and spend on (the admin is never limited) */
  project_types: ProjectType[]
  permissions: { module: Module; level: Level }[]
  /** custodies this user may see (matters only when he has the العهد page) */
  advanceIds: string[]
  /** the banks an owner may choose from (the admin sets them; matters only for an owner) */
  bankIds: string[]
  /** projects a plain user may record entries on (none picked = every project) */
  projectIds: string[]
}

type Profile = Omit<UserRow, 'permissions' | 'advanceIds' | 'bankIds' | 'projectIds'>
export type AdvanceOption = { id: string; holder_name: string }

export const fetchAdvanceOptions = () =>
  supabase.from('advances').select('id,holder_name').order('holder_name').returns<AdvanceOption[]>()

/** Every account with its page permissions (admins only; other users cannot read this). */
export async function fetchUsers(): Promise<{ data: UserRow[] | null; error: unknown }> {
  const [profiles, perms, access, bankAccess, projectAccess] = await Promise.all([
    supabase
      .from('profiles')
      .select(
        'id,full_name,email,role,is_active,can_edit_entries,can_delete_entries,can_edit_approved,project_types,voice_enabled',
      )
      .order('created_at')
      .returns<Profile[]>(),
    supabase
      .from('user_permissions')
      .select('user_id,module,level')
      .returns<{ user_id: string; module: Module; level: Level }[]>(),
    supabase
      .from('user_advance_access')
      .select('user_id,advance_id')
      .returns<{ user_id: string; advance_id: string }[]>(),
    supabase.from('user_bank_access').select('user_id,bank_id').returns<{ user_id: string; bank_id: string }[]>(),
    supabase
      .from('user_project_access')
      .select('user_id,project_id')
      .returns<{ user_id: string; project_id: string }[]>(),
  ])
  if (profiles.error || perms.error || access.error || bankAccess.error || projectAccess.error || !profiles.data)
    return {
      data: null,
      error: profiles.error ?? perms.error ?? access.error ?? bankAccess.error ?? projectAccess.error,
    }
  const byUser = new Map<string, UserRow['permissions']>()
  for (const p of perms.data ?? [])
    byUser.set(p.user_id, [...(byUser.get(p.user_id) ?? []), { module: p.module, level: p.level }])
  const advByUser = new Map<string, string[]>()
  for (const a of access.data ?? []) advByUser.set(a.user_id, [...(advByUser.get(a.user_id) ?? []), a.advance_id])
  const bankByUser = new Map<string, string[]>()
  for (const b of bankAccess.data ?? []) bankByUser.set(b.user_id, [...(bankByUser.get(b.user_id) ?? []), b.bank_id])
  const projByUser = new Map<string, string[]>()
  for (const a of projectAccess.data ?? [])
    projByUser.set(a.user_id, [...(projByUser.get(a.user_id) ?? []), a.project_id])
  return {
    data: profiles.data.map((u) => ({
      ...u,
      permissions: byUser.get(u.id) ?? [],
      advanceIds: advByUser.get(u.id) ?? [],
      bankIds: bankByUser.get(u.id) ?? [],
      projectIds: projByUser.get(u.id) ?? [],
    })),
    error: null,
  }
}

const CREATE_ERRORS: Record<string, string> = {
  invalid_email: 'الإيميل مش مظبوط',
  weak_password: 'كلمة السر لازم 8 حروف على الأقل',
  name_required: 'اكتب اسم المستخدم',
  email_exists: 'الإيميل ده مسجّل قبل كده',
  forbidden: 'الأدمن بس هو اللي يضيف مستخدمين',
}

/** Creates the account through the `create-user` edge function. Returns an error message, or null. */
export async function createUser(input: { full_name: string; email: string; password: string }) {
  const { data, error } = await supabase.functions.invoke<{ id?: string; error?: string }>('create-user', {
    body: input,
  })
  if (!error && data?.id) return null
  let code = data?.error
  if (!code && error && 'context' in error) {
    try {
      code = ((await (error as { context: Response }).context.json()) as { error?: string }).error
    } catch {
      /* no body */
    }
  }
  return (code && CREATE_ERRORS[code]) || 'ما قدرناش ننشئ المستخدم، جرّب تاني'
}

const RESET_ERRORS: Record<string, string> = {
  weak_password: 'كلمة السر لازم 8 حروف على الأقل',
  forbidden: 'الأدمن بس هو اللي يغيّر كلمات السر',
  not_found: 'المستخدم مش موجود',
}

/** The admin sets a new temporary password for a user who forgot his (the `reset-password` edge function). Returns an error message, or null. */
export async function resetUserPassword(userId: string, password: string) {
  const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>('reset-password', {
    body: { user_id: userId, password },
  })
  if (!error && data?.ok) return null
  let code = data?.error
  if (!code && error && 'context' in error) {
    try {
      code = ((await (error as { context: Response }).context.json()) as { error?: string }).error
    } catch {
      /* no body */
    }
  }
  return (code && RESET_ERRORS[code]) || 'ما قدرناش نغيّر كلمة السر، جرّب تاني'
}

export const updateRole = (userId: string, role: UserRow['role'], isActive: boolean) =>
  supabase.from('profiles').update({ role, is_active: isActive }).eq('id', userId)

export const setEntryRights = (userId: string, canEdit: boolean, canDelete: boolean, canEditApproved: boolean) =>
  supabase
    .from('profiles')
    .update({ can_edit_entries: canEdit, can_delete_entries: canDelete, can_edit_approved: canEditApproved })
    .eq('id', userId)

export const setVoiceEnabled = (userId: string, on: boolean) =>
  supabase.from('profiles').update({ voice_enabled: on }).eq('id', userId)

export const setProjectTypes = (userId: string, types: ProjectType[]) =>
  supabase.from('profiles').update({ project_types: types }).eq('id', userId)

/** Replaces all page permissions of one user. Both results are returned so the caller can tell which step failed. */
export async function replacePermissions(userId: string, rows: { user_id: string; module: Module; level: Level }[]) {
  const cleared = await supabase.from('user_permissions').delete().eq('user_id', userId)
  const saved = rows.length ? await supabase.from('user_permissions').insert(rows) : { error: null }
  return { cleared, saved }
}

/** Replaces the custodies one user may see. */
export async function replaceAdvanceAccess(userId: string, advanceIds: string[]) {
  const cleared = await supabase.from('user_advance_access').delete().eq('user_id', userId)
  const saved = advanceIds.length
    ? await supabase
        .from('user_advance_access')
        .insert(advanceIds.map((advance_id) => ({ user_id: userId, advance_id })))
    : { error: null }
  return { cleared, saved }
}

/** Replaces the banks one owner may choose from. */
export async function replaceBankAccess(userId: string, bankIds: string[]) {
  const cleared = await supabase.from('user_bank_access').delete().eq('user_id', userId)
  const saved = bankIds.length
    ? await supabase.from('user_bank_access').insert(bankIds.map((bank_id) => ({ user_id: userId, bank_id })))
    : { error: null }
  return { cleared, saved }
}

export type ProjectOption = { id: string; name: string; type: ProjectType }

export const fetchProjectOptions = () =>
  supabase.from('projects').select('id,name,type').eq('status', 'active').order('name').returns<ProjectOption[]>()

/** Replaces the projects one plain user may record entries on. */
export async function replaceProjectAccess(userId: string, projectIds: string[]) {
  const cleared = await supabase.from('user_project_access').delete().eq('user_id', userId)
  const saved = projectIds.length
    ? await supabase
        .from('user_project_access')
        .insert(projectIds.map((project_id) => ({ user_id: userId, project_id })))
    : { error: null }
  return { cleared, saved }
}

export type MyProjectAccess = { ids: string[]; types: string[] }

/** What the signed-in user may record on: the projects picked for him (empty = no pick) and his project types. */
export const fetchMyProjectAccess = async (userId: string) => {
  const [picked, me] = await Promise.all([
    supabase.from('user_project_access').select('project_id').eq('user_id', userId),
    supabase.from('profiles').select('project_types').eq('id', userId).maybeSingle(),
  ])
  const error = picked.error ?? me.error
  return {
    data: error
      ? null
      : { ids: (picked.data ?? []).map((r) => r.project_id), types: (me.data?.project_types as string[] | null) ?? [] },
    error,
  }
}
