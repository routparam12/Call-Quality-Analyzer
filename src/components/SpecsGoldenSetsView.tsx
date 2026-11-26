import React, { useEffect, useState } from 'react';
import { BookCheck, Plus, Sparkles } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { apiJson } from '../auth/apiClient';
import type { SpecRecord } from '../types/auth';

export const SpecsGoldenSetsView: React.FC<{ projectId: string; projectName: string }> = ({
  projectId,
  projectName,
}) => {
  const { can } = useAuth();
  const [specs, setSpecs] = useState<SpecRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [version, setVersion] = useState('v1.0');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadSpecs = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiJson<{ specs: SpecRecord[] }>(`/api/projects/${projectId}/specs`);
      setSpecs(data.specs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load QA specs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSpecs();
  }, [projectId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiJson(`/api/projects/${projectId}/specs`, {
        method: 'POST',
        body: JSON.stringify({
          name,
          version,
          description,
          criteria: [
            { id: 'c1', title: 'Mandatory Regulatory Disclosure Verified', weight: 40 },
            { id: 'c2', title: 'Empathy & De-Escalation Rubric', weight: 30 },
            { id: 'c3', title: 'Product / Fee Accuracy', weight: 30 },
          ],
          golden_call_ids: [],
        }),
      });
      setName('');
      setDescription('');
      setShowCreate(false);
      await loadSpecs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save spec.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">Specs & Golden Sets</h2>
          <p className="text-xs text-[#54676A] dark:text-[#9CAEB1]">
            Evaluation rubrics, compliance weights, and calibration calls for {projectName}.
          </p>
        </div>
        {can('specs:manage', projectId) && (
          <button
            type="button"
            onClick={() => setShowCreate((s) => !s)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E]"
          >
            <Plus className="w-3.5 h-3.5" />
            New QA Spec
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-5 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Spec Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Card Fraud & Zero Liability Rubric"
                className="w-full px-3 py-2 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Version</label>
              <input
                type="text"
                required
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Policy Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
            />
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
              Save Spec
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="text-xs text-[#54676A]">Loading specs...</div>
      ) : specs.length === 0 ? (
        <div className="rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-10 text-center text-xs text-[#54676A] dark:text-[#8E9EA1]">
          No QA specifications defined yet for {projectName}.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {specs.map((spec) => (
            <div
              key={spec.id}
              className="rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookCheck className="w-4 h-4 text-[#17311E] dark:text-[#D1F470]" />
                  <h3 className="text-sm font-semibold">{spec.name}</h3>
                </div>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#17311E]/10 dark:bg-white/10">
                  {spec.version}
                </span>
              </div>
              <p className="text-xs text-[#54676A] dark:text-[#9CAEB1]">{spec.description}</p>
              <div className="space-y-1.5 pt-1">
                {spec.criteria.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between text-xs px-3 py-1.5 rounded-lg bg-[#F4F7F4] dark:bg-[#0B140E]"
                  >
                    <span>{c.title}</span>
                    <span className="font-mono font-semibold">{c.weight}%</span>
                  </div>
                ))}
              </div>
              <div className="pt-2 border-t border-[#17311E]/8 dark:border-white/8 flex items-center justify-between text-[11px] text-[#54676A] dark:text-[#8E9EA1]">
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  Golden calls: {spec.golden_call_ids.length}
                </span>
                <span>Updated by {spec.updated_by || 'system'}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
