import React, { useEffect, useState } from 'react';
import { Copy, FolderPlus, Shield, UserCheck, UserPlus, UserX } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { apiJson } from '../auth/apiClient';
import type {
  InviteRecord,
  ProjectSummary,
  RoleSummary,
  UserSummary,
} from '../types/auth';

export const AdminIdentityView: React.FC = () => {
  const { refreshProfile, can } = useAuth();
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [invites, setInvites] = useState<InviteRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [createdInviteUrl, setCreatedInviteUrl] = useState<string | null>(null);

  // Invite form
  const [invEmail, setInvEmail] = useState('');
  const [invName, setInvName] = useState('');
  const [invProjectId, setInvProjectId] = useState('');
  const [invRoleId, setInvRoleId] = useState('role_qa_reviewer');
  const [invOrgAdmin, setInvOrgAdmin] = useState(false);

  // New project form
  const [projName, setProjName] = useState('');
  const [projDesc, setProjDesc] = useState('');

  // Assign membership state
  const [assignUserId, setAssignUserId] = useState<string | null>(null);
  const [assignProjId, setAssignProjId] = useState('');
  const [assignRoleId, setAssignRoleId] = useState('role_qa_reviewer');

  const loadAll = async () => {
    setError(null);
    try {
      const [u, r, p, inv] = await Promise.all([
        apiJson<UserSummary[]>('/api/identity/users'),
        apiJson<RoleSummary[]>('/api/identity/roles'),
        apiJson<ProjectSummary[]>('/api/identity/projects'),
        apiJson<InviteRecord[]>('/api/identity/invites'),
      ]);
      setUsers(u);
      setRoles(r);
      setProjects(p);
      setInvites(inv);
      if (!invProjectId && p.length > 0) setInvProjectId(p[0].id);
      if (!assignProjId && p.length > 0) setAssignProjId(p[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load identity workspace.');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreatedInviteUrl(null);
    try {
      const res = await apiJson<{ invite_url: string; invite_token: string }>(
        '/api/identity/invites',
        {
          method: 'POST',
          body: JSON.stringify({
            email: invEmail,
            full_name: invName,
            project_id: invProjectId || null,
            role_id: invRoleId,
            is_org_admin: invOrgAdmin,
          }),
        }
      );
      setCreatedInviteUrl(res.invite_url);
      setInvEmail('');
      setInvName('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invite creation failed.');
    }
  };

  const handleToggleUserActive = async (u: UserSummary) => {
    setError(null);
    try {
      await apiJson(`/api/identity/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !u.is_active }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update user status.');
    }
  };

  const handleAssignMembership = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignUserId) return;
    setError(null);
    try {
      await apiJson(`/api/identity/users/${assignUserId}/memberships`, {
        method: 'PUT',
        body: JSON.stringify({
          project_id: assignProjId,
          role_id: assignRoleId,
        }),
      });
      setAssignUserId(null);
      await loadAll();
      await refreshProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update membership.');
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projName.trim()) return;
    setError(null);
    try {
      await apiJson('/api/identity/projects', {
        method: 'POST',
        body: JSON.stringify({
          name: projName.trim(),
          description: projDesc.trim(),
          retention_days: 365,
        }),
      });
      setProjName('');
      setProjDesc('');
      await loadAll();
      await refreshProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create project.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold">Workspace Identity & RBAC Admin</h2>
        <p className="text-xs text-[#54676A] dark:text-[#9CAEB1]">
          Admin-provisioned access only. Invite users, assign per-project roles, soft-disable accounts, and manage lines of business.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {createdInviteUrl && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2">
          <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            One-time invite link generated (expires in 48 hours):
          </div>
          <div className="flex items-center gap-2">
            <input
              readOnly
              value={createdInviteUrl}
              className="flex-1 px-3 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-[#0B140E] border border-emerald-500/30"
            />
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(createdInviteUrl)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-700 text-white"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Invite User Card */}
        {can('invites:create') && (
          <form
            onSubmit={handleInviteSubmit}
            className="rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-5 space-y-3"
          >
            <div className="flex items-center gap-2 text-sm font-semibold">
              <UserPlus className="w-4 h-4 text-[#17311E] dark:text-[#D1F470]" />
              Invite User (One-Time Link)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={invName}
                  onChange={(e) => setInvName(e.target.value)}
                  placeholder="Priya Verma"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Corporate Email</label>
                <input
                  type="email"
                  required
                  value={invEmail}
                  onChange={(e) => setInvEmail(e.target.value)}
                  placeholder="priya.verma@bankqa.local"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Project Scope</label>
                <select
                  value={invProjectId}
                  onChange={(e) => setInvProjectId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Project Role</label>
                <select
                  value={invRoleId}
                  onChange={(e) => setInvRoleId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={invOrgAdmin}
                onChange={(e) => setInvOrgAdmin(e.target.checked)}
                className="rounded accent-[#17311E] dark:accent-[#D1F470]"
              />
              <span>Grant Organization Admin privileges</span>
            </label>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E]"
            >
              Generate One-Time Invite Link
            </button>
          </form>
        )}

        {/* Create Project (Line of Business) */}
        {can('projects:manage') && (
          <form
            onSubmit={handleCreateProject}
            className="rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-5 space-y-3"
          >
            <div className="flex items-center gap-2 text-sm font-semibold">
              <FolderPlus className="w-4 h-4 text-[#17311E] dark:text-[#D1F470]" />
              Add Project (Line of Business)
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Project Name</label>
              <input
                type="text"
                required
                value={projName}
                onChange={(e) => setProjName(e.target.value)}
                placeholder="e.g., Commercial Treasury Support"
                className="w-full px-3 py-2 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Description</label>
              <input
                type="text"
                value={projDesc}
                onChange={(e) => setProjDesc(e.target.value)}
                placeholder="Scope & SLA notes"
                className="w-full px-3 py-2 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E]"
            >
              Create Project
            </button>
          </form>
        )}
      </div>

      {/* Users Table */}
      <div className="rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#17311E]/10 dark:border-white/10 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Provisioned Users ({users.length})</h3>
          <span className="text-[11px] text-[#54676A] dark:text-[#8E9EA1]">
            Last active admin cannot be disabled
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#17311E]/10 dark:border-white/8 text-[11px] uppercase tracking-wider text-[#54676A] dark:text-[#8E9EA1] bg-[#F4F7F4] dark:bg-[#0F1214]">
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Project Memberships & Roles</th>
                <th className="py-3 px-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#17311E]/8 dark:divide-white/8">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 px-4">
                    <div className="font-semibold flex items-center gap-1.5">
                      <span>{u.full_name}</span>
                      {u.is_org_admin && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] bg-[#17311E]/10 dark:bg-[#D1F470]/15 text-[#17311E] dark:text-[#D1F470]">
                          <Shield className="w-2.5 h-2.5" />
                          Org Admin
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-[11px] text-[#54676A] dark:text-[#8E9EA1]">
                      {u.email}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                        u.is_active
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-red-500/15 text-red-700 dark:text-red-300'
                      }`}
                    >
                      {u.is_active ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex flex-wrap gap-1.5">
                      {u.memberships.map((m) => (
                        <span
                          key={m.project_id}
                          className="px-2 py-0.5 rounded bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/10 dark:border-white/10 text-[11px]"
                        >
                          {m.project_name}: <strong>{m.role_name}</strong>
                        </span>
                      ))}
                      {u.memberships.length === 0 && (
                        <span className="text-[#54676A] dark:text-[#8E9EA1]">Org-level only</span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4 space-x-2 whitespace-nowrap">
                    {can('users:manage') && (
                      <>
                        <button
                          type="button"
                          onClick={() => setAssignUserId(u.id)}
                          className="px-2.5 py-1 rounded border border-[#17311E]/15 dark:border-white/15 hover:border-[#17311E] dark:hover:border-[#D1F470]"
                        >
                          Assign Role
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleUserActive(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#17311E]/15 dark:border-white/15 hover:border-red-500"
                        >
                          {u.is_active ? (
                            <>
                              <UserX className="w-3 h-3" />
                              Disable
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3 h-3" />
                              Enable
                            </>
                          )}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Assign Project Role Modal */}
      {assignUserId && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAssignMembership}
            className="max-w-sm w-full rounded-2xl border border-[#17311E]/15 dark:border-white/15 bg-white dark:bg-[#101E15] p-6 space-y-4"
          >
            <h3 className="font-display text-lg font-bold">Assign Project Role</h3>
            <div>
              <label className="block text-xs font-medium mb-1">Project</label>
              <select
                value={assignProjId}
                onChange={(e) => setAssignProjId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Role</label>
              <select
                value={assignRoleId}
                onChange={(e) => setAssignRoleId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAssignUserId(null)}
                className="px-3.5 py-2 rounded-lg text-xs border border-[#17311E]/15 dark:border-white/15"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E]"
              >
                Save Role
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Pending & Accepted Invites */}
      <div className="rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-5 space-y-3">
        <h3 className="text-sm font-semibold">Recent Invites ({invites.length})</h3>
        <div className="space-y-2">
          {invites.map((inv) => (
            <div
              key={inv.id}
              className="flex flex-wrap items-center justify-between gap-2 text-xs px-3 py-2 rounded-lg bg-[#F4F7F4] dark:bg-[#0B140E]"
            >
              <div>
                <span className="font-semibold">{inv.full_name}</span>{' '}
                <span className="font-mono text-[#54676A]">({inv.email})</span>
              </div>
              <div className="flex items-center gap-2">
                <span>
                  {inv.project_name || 'Org'} · {inv.role_name}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                    inv.accepted_at
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {inv.accepted_at ? 'Accepted' : 'Pending'}
                </span>
              </div>
            </div>
          ))}
          {invites.length === 0 && (
            <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">No invites issued yet.</div>
          )}
        </div>
      </div>
    </div>
  );
};
