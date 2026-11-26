import React, { useEffect, useState } from 'react';
import { Cloud, Database, Plus, Shield } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { apiJson } from '../auth/apiClient';
import type { ConnectorRecord, ProjectSummary } from '../types/auth';

export const ConnectorsView: React.FC<{ projectId: string; projectName: string }> = ({
  projectId,
  projectName,
}) => {
  const { can } = useAuth();
  const [connectors, setConnectors] = useState<ConnectorRecord[]>([]);
  const [retentionDays, setRetentionDays] = useState<number>(365);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [providerType, setProviderType] = useState('azure_blob');
  const [endpoint, setEndpoint] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setError(null);
    try {
      const connRes = await apiJson<{ connectors: ConnectorRecord[] }>(
        `/api/projects/${projectId}/connectors`
      );
      setConnectors(connRes.connectors);
      const projects = await apiJson<ProjectSummary[]>('/api/identity/projects');
      const current = projects.find((p) => p.id === projectId);
      if (current) setRetentionDays(current.retention_days);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load connectors.');
    }
  };

  useEffect(() => {
    loadData();
  }, [projectId]);

  const handleCreateConnector = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiJson(`/api/projects/${projectId}/connectors`, {
        method: 'POST',
        body: JSON.stringify({
          name,
          provider_type: providerType,
          config: { endpoint },
        }),
      });
      setName('');
      setEndpoint('');
      setShowCreate(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add connector.');
    }
  };

  const handleSaveRetention = async () => {
    setError(null);
    setStatusMsg(null);
    try {
      await apiJson(`/api/identity/projects/${projectId}/retention`, {
        method: 'PATCH',
        body: JSON.stringify({ retention_days: Number(retentionDays) }),
      });
      setStatusMsg(`Retention updated to ${retentionDays} days and recorded in audit log.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update retention policy.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">Connectors & Data Retention</h2>
          <p className="text-xs text-[#54676A] dark:text-[#9CAEB1]">
            Audio ingestion sources, telephony streams, and PII retention policy for {projectName}.
          </p>
        </div>
        {can('connectors:manage', projectId) && (
          <button
            type="button"
            onClick={() => setShowCreate((s) => !s)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E]"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Connector
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreateConnector}
          className="rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-5 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Connector Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., S3 Call Archive"
                className="w-full px-3 py-2 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Provider Type</label>
              <select
                value={providerType}
                onChange={(e) => setProviderType(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
              >
                <option value="azure_blob">Azure Blob Storage</option>
                <option value="s3">AWS S3 Bucket</option>
                <option value="genesys">Genesys Cloud CX</option>
                <option value="nice_cxone">NICE CXone</option>
                <option value="webhook">Signed Webhook</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Container / Bucket / Queue</label>
              <input
                type="text"
                required
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                placeholder="finbank-voice-prod"
                className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-3.5 py-2 rounded-lg text-xs border border-[#17311E]/15 dark:border-white/15"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E]"
            >
              Connect Source
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {connectors.map((c) => (
          <div
            key={c.id}
            className="rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-5 space-y-2"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-[#17311E] dark:text-[#D1F470]" />
                <span className="text-sm font-semibold">{c.name}</span>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                {c.status}
              </span>
            </div>
            <div className="text-xs font-mono text-[#54676A] dark:text-[#8E9EA1]">
              {c.provider_type} · {JSON.stringify(c.config)}
            </div>
          </div>
        ))}
        {connectors.length === 0 && (
          <div className="md:col-span-2 rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-8 text-center text-xs text-[#54676A] dark:text-[#8E9EA1]">
            No external storage or telephony connectors configured for {projectName} yet.
          </div>
        )}
      </div>

      {/* Retention Policy Card */}
      <div className="rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-[#17311E]/10 dark:bg-[#D1F470]/15 text-[#17311E] dark:text-[#D1F470]">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-semibold">Audio & Transcript Retention Policy</div>
            <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">
              Regulated retention window before automated audio purge (audit logs are retained permanently).
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-[#54676A]" />
          <input
            type="number"
            min={30}
            max={3650}
            disabled={!can('retention:manage', projectId)}
            value={retentionDays}
            onChange={(e) => setRetentionDays(Number(e.target.value))}
            className="w-24 px-3 py-1.5 rounded-lg text-xs font-mono bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12 disabled:opacity-60"
          />
          <span className="text-xs text-[#54676A]">days</span>
          {can('retention:manage', projectId) && (
            <button
              type="button"
              onClick={handleSaveRetention}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E]"
            >
              Save
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
