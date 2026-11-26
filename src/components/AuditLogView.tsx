import React, { useEffect, useState } from 'react';
import { FileSearch, RefreshCw, ShieldCheck } from 'lucide-react';
import { apiJson } from '../auth/apiClient';
import type { AuditLogEntry } from '../types/auth';

export const AuditLogView: React.FC<{ projectId?: string }> = ({ projectId }) => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [actionFilter, setActionFilter] = useState('');
  const [actorFilter, setActorFilter] = useState('');
  const [scopeToProject, setScopeToProject] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: '100' });
      if (actionFilter.trim()) params.set('action', actionFilter.trim());
      if (actorFilter.trim()) params.set('actor_email', actorFilter.trim());
      if (scopeToProject && projectId) params.set('project_id', projectId);

      const data = await apiJson<{ items: AuditLogEntry[]; total: number }>(
        `/api/audit-logs?${params.toString()}`
      );
      setLogs(data.items);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load audit logs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, [scopeToProject, projectId]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 mb-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            Append-Only Immutable Compliance Ledger (INSERT & SELECT only)
          </div>
          <h2 className="font-display text-xl font-bold">Regulatory Audit Logs ({total})</h2>
          <p className="text-xs text-[#54676A] dark:text-[#9CAEB1]">
            Tracks logins, failed logins, rate-limits, role changes, audio plays, verdict overrides, and CSV exports.
          </p>
        </div>

        <button
          type="button"
          onClick={loadLogs}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-[#17311E]/15 dark:border-white/15 bg-white dark:bg-[#101E15]"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <FileSearch className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#54676A]" />
          <input
            type="text"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadLogs()}
            placeholder="Filter by action (e.g., audio.play, auth.login, override)..."
            className="w-full pl-9 pr-3 py-2 rounded-lg text-xs bg-white dark:bg-[#101E15] border border-[#17311E]/15 dark:border-white/12"
          />
        </div>
        <input
          type="text"
          value={actorFilter}
          onChange={(e) => setActorFilter(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && loadLogs()}
          placeholder="Filter by actor email..."
          className="w-56 px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#101E15] border border-[#17311E]/15 dark:border-white/12"
        />
        {projectId && (
          <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={scopeToProject}
              onChange={(e) => setScopeToProject(e.target.checked)}
              className="rounded accent-[#17311E] dark:accent-[#D1F470]"
            />
            <span>Current project only</span>
          </label>
        )}
        <button
          type="button"
          onClick={loadLogs}
          className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E]"
        >
          Apply
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#17311E]/10 dark:border-white/8 text-[11px] uppercase tracking-wider text-[#54676A] dark:text-[#8E9EA1] bg-[#F4F7F4] dark:bg-[#0F1214]">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Resource</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Metadata</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#17311E]/8 dark:divide-white/8">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#54676A]">
                    Loading audit events...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#54676A]">
                    No audit entries match the filter.
                  </td>
                </tr>
              ) : (
                logs.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-2.5 px-4 font-mono text-[11px] whitespace-nowrap text-[#54676A] dark:text-[#8E9EA1]">
                      {entry.created_at.replace('T', ' ').slice(0, 19)}Z
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold text-[#17311E] dark:text-[#D1F470] whitespace-nowrap">
                      {entry.action}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">{entry.actor_email || 'system'}</td>
                    <td className="py-2.5 px-4 font-mono text-[11px] whitespace-nowrap">
                      {entry.resource_type}
                      {entry.resource_id ? `:${entry.resource_id}` : ''}
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          entry.status === 'success'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-red-500/15 text-red-700 dark:text-red-300'
                        }`}
                      >
                        {entry.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-[#54676A] dark:text-[#8E9EA1] max-w-xs truncate">
                      {JSON.stringify(entry.metadata)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
