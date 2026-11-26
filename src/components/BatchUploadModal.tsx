import React, { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, FileAudio, Loader2, Upload, X } from 'lucide-react';
import type { CallAnalysisRecord } from '../types/qa';
import { SAMPLE_TRANSCRIPT_PRESETS } from '../data/seedCalls';
import { validateAnalyzeInput } from '../utils/qaEngine';

interface BatchUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCallAnalyzed: (record: CallAnalysisRecord) => void;
  onAnalyzingStateChange: (analyzing: boolean) => void;
}

export const BatchUploadModal: React.FC<BatchUploadModalProps> = ({
  isOpen,
  onClose,
  onCallAnalyzed,
  onAnalyzingStateChange,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [csaName, setCsaName] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [channel, setChannel] = useState<CallAnalysisRecord['channel']>('Enterprise Support');
  const [customerTier, setCustomerTier] = useState<CallAnalysisRecord['customerTier']>('Enterprise');
  const [transcript, setTranscript] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [progressStage, setProgressStage] = useState<string>('');
  const [completedCount, setCompletedCount] = useState(0);

  if (!isOpen) return null;

  const handleLoadPreset = (presetId: string) => {
    const preset = SAMPLE_TRANSCRIPT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setCsaName(preset.csaName);
    setCustomerName(preset.customerName);
    setChannel(preset.channel);
    setCustomerTier(preset.customerTier);
    setTranscript(preset.transcript);
    setSelectedFiles([]);
    setValidationError(null);
    setApiError(null);
  };

  const handleFilePick = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setSelectedFiles(Array.from(files));
    setValidationError(null);
    setApiError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError(null);

    const err = validateAnalyzeInput({
      hasAudioFile: selectedFiles.length > 0,
      transcript,
      csaName,
      customerName,
    });
    if (err) {
      setValidationError(err);
      return;
    }

    setValidationError(null);
    setIsSubmitting(true);
    setCompletedCount(0);
    onAnalyzingStateChange(true);

    try {
      const jobs: Array<{ file?: File; label: string }> =
        selectedFiles.length > 0
          ? selectedFiles.map((f) => ({ file: f, label: f.name }))
          : [{ label: `${customerName.toLowerCase().replace(/\s+/g, '_')}.wav` }];

      for (let i = 0; i < jobs.length; i += 1) {
        const job = jobs[i];
        setProgressStage(
          job.file
            ? `Processing ${i + 1}/${jobs.length}: Transcribing "${job.label}" & running 5 subagents...`
            : 'Running 5 parallel subagents (Abuse, Sentiment, Product, Customer & CSA Supporter)...'
        );

        const formData = new FormData();
        formData.append('csaName', csaName.trim());
        formData.append('customerName', customerName.trim());
        formData.append('channel', channel);
        formData.append('customerTier', customerTier);
        formData.append('fileName', job.label);
        if (job.file) {
          formData.append('audio', job.file);
        }
        if (transcript.trim()) {
          formData.append('transcript', transcript.trim());
        }

        const res = await fetch('/api/analyze-call', {
          method: 'POST',
          body: formData,
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || `Analysis failed with status ${res.status}`);
        }
        if (data.call) {
          onCallAnalyzed(data.call as CallAnalysisRecord);
          setCompletedCount(i + 1);
        }
      }

      setProgressStage('Batch analysis complete.');
      setSelectedFiles([]);
      setTranscript('');
      onClose();
    } catch (error) {
      setApiError(error instanceof Error ? error.message : 'Unable to complete call analysis.');
    } finally {
      setIsSubmitting(false);
      onAnalyzingStateChange(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="batch-upload-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#131618] border border-[#03363D]/15 dark:border-white/12 shadow-2xl">
        <div className="px-6 py-4 border-b border-[#03363D]/10 dark:border-white/8 flex items-center justify-between">
          <div>
            <h2 id="batch-upload-title" className="text-lg font-semibold text-[#11191A] dark:text-[#F3F2EC]">
              Run Bulk Audio & Subagent Analysis
            </h2>
            <p className="text-xs text-[#54676A] dark:text-[#8E9EA1]">
              Upload one or more call recordings (.wav, .mp3, .m4a, .webm) or analyze a transcript via Gemini.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close analyzer modal"
            className="p-2 rounded-lg text-[#54676A] hover:bg-black/5 dark:hover:bg-white/8 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5" noValidate>
          {/* Quick-fill sample call scenarios */}
          <div>
            <div className="text-xs font-semibold text-[#45595C] dark:text-[#9CAEB1] mb-2">
              Load a sample call scenario for instant testing
            </div>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_TRANSCRIPT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleLoadPreset(preset.id)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#F6F4EE] dark:bg-[#0D1012] border border-[#03363D]/12 dark:border-white/10 text-[#11191A] dark:text-[#E5E8E7] hover:border-[#03363D] dark:hover:border-[#D1F470] transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Bulk Audio Dropzone */}
          <div>
            <label className="block text-xs font-semibold text-[#11191A] dark:text-[#F3F2EC] mb-1.5">
              Audio Call Recordings (Bulk Multi-Select Supported)
            </label>
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFilePick(e.dataTransfer.files);
              }}
              className="rounded-xl border border-dashed border-[#03363D]/28 dark:border-white/20 bg-[#FAF9F5] dark:bg-[#0D1012] p-5 text-center cursor-pointer hover:border-[#03363D] dark:hover:border-[#D1F470] transition-colors"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                multiple
                onChange={(e) => handleFilePick(e.target.files)}
                className="hidden"
                aria-label="Select audio call files"
              />
              <Upload className="w-5 h-5 mx-auto text-[#03363D] dark:text-[#D1F470]" />
              <div className="mt-2 text-sm font-medium text-[#11191A] dark:text-[#F3F2EC]">
                Drop bulk audio files here or click to browse
              </div>
              <div className="mt-1 text-xs text-[#54676A] dark:text-[#8E9EA1]">
                WAV, MP3, M4A, OGG, WebM · Auto-transcribed with Gemini 3.5 Transcribe
              </div>
            </div>

            {selectedFiles.length > 0 && (
              <div className="mt-2 space-y-1.5">
                {selectedFiles.map((f, idx) => (
                  <div
                    key={`${f.name}-${idx}`}
                    className="flex items-center justify-between text-xs px-3 py-1.5 rounded-lg bg-[#EEF3F2] dark:bg-[#192225] text-[#11191A] dark:text-[#F3F2EC]"
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <FileAudio className="w-3.5 h-3.5 text-[#03363D] dark:text-[#D1F470] shrink-0" />
                      <span className="truncate font-mono">{f.name}</span>
                    </span>
                    <span className="font-mono tabular-nums text-[#54676A] dark:text-[#8E9EA1]">
                      {(f.size / 1024).toFixed(0)} KB
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Call Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="csa-name-input" className="block text-xs font-semibold text-[#11191A] dark:text-[#F3F2EC] mb-1">
                CSA Name *
              </label>
              <input
                id="csa-name-input"
                type="text"
                value={csaName}
                onChange={(e) => setCsaName(e.target.value)}
                placeholder="e.g. Meera Krishnan"
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#F6F4EE] dark:bg-[#0D1012] border border-[#03363D]/14 dark:border-white/12 text-[#11191A] dark:text-[#F3F2EC] focus:outline-none focus:ring-2 focus:ring-[#03363D] dark:focus:ring-[#D1F470]"
              />
            </div>

            <div>
              <label htmlFor="customer-name-input" className="block text-xs font-semibold text-[#11191A] dark:text-[#F3F2EC] mb-1">
                Customer & Account *
              </label>
              <input
                id="customer-name-input"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Vikram Nair (Veltrix)"
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#F6F4EE] dark:bg-[#0D1012] border border-[#03363D]/14 dark:border-white/12 text-[#11191A] dark:text-[#F3F2EC] focus:outline-none focus:ring-2 focus:ring-[#03363D] dark:focus:ring-[#D1F470]"
              />
            </div>

            <div>
              <label htmlFor="channel-select" className="block text-xs font-semibold text-[#11191A] dark:text-[#F3F2EC] mb-1">
                Support Channel
              </label>
              <select
                id="channel-select"
                value={channel}
                onChange={(e) => setChannel(e.target.value as CallAnalysisRecord['channel'])}
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#F6F4EE] dark:bg-[#0D1012] border border-[#03363D]/14 dark:border-white/12 text-[#11191A] dark:text-[#F3F2EC]"
              >
                <option value="Enterprise Support">Enterprise Support</option>
                <option value="Escalation Line">Escalation Line</option>
                <option value="Inbound Voice">Inbound Voice</option>
              </select>
            </div>

            <div>
              <label htmlFor="tier-select" className="block text-xs font-semibold text-[#11191A] dark:text-[#F3F2EC] mb-1">
                Customer Tier
              </label>
              <select
                id="tier-select"
                value={customerTier}
                onChange={(e) => setCustomerTier(e.target.value as CallAnalysisRecord['customerTier'])}
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#F6F4EE] dark:bg-[#0D1012] border border-[#03363D]/14 dark:border-white/12 text-[#11191A] dark:text-[#F3F2EC]"
              >
                <option value="Enterprise">Enterprise</option>
                <option value="Growth">Growth</option>
                <option value="Standard">Standard</option>
              </select>
            </div>
          </div>

          {/* Optional Transcript Input */}
          <div>
            <label htmlFor="transcript-textarea" className="block text-xs font-semibold text-[#11191A] dark:text-[#F3F2EC] mb-1">
              Call Transcript {selectedFiles.length > 0 ? '(Optional override if audio is attached)' : '*'}
            </label>
            <textarea
              id="transcript-textarea"
              rows={5}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="[00:08] CSA: Support desk, how can I help?&#10;[00:18] Customer: ..."
              className="w-full px-3 py-2 text-xs font-mono leading-relaxed rounded-lg bg-[#F6F4EE] dark:bg-[#0D1012] border border-[#03363D]/14 dark:border-white/12 text-[#11191A] dark:text-[#F3F2EC] focus:outline-none focus:ring-2 focus:ring-[#03363D] dark:focus:ring-[#D1F470]"
            />
          </div>

          {/* Validation & API Errors */}
          {validationError && (
            <div role="alert" className="rounded-lg p-3 bg-[#FEF2F2] dark:bg-[#231416] border border-[#FECACA] dark:border-[#F05252]/30 text-xs text-[#991B1B] dark:text-[#FCA5A5] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          {apiError && (
            <div role="alert" className="rounded-lg p-3 bg-[#FEF2F2] dark:bg-[#231416] border border-[#FECACA] dark:border-[#F05252]/30 text-xs text-[#991B1B] dark:text-[#FCA5A5] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{apiError}</span>
            </div>
          )}

          {isSubmitting && (
            <div className="rounded-lg p-3 bg-[#EEF3F2] dark:bg-[#192225] text-xs text-[#03363D] dark:text-[#D1F470] flex items-center gap-2.5">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{progressStage}</span>
              {completedCount > 0 && (
                <span className="ml-auto font-mono tabular-nums inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {completedCount} done
                </span>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#03363D]/10 dark:border-white/8">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-lg text-sm font-medium text-[#45595C] dark:text-[#A5B4B7] hover:bg-black/5 dark:hover:bg-white/8 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-lg text-sm font-semibold whitespace-nowrap bg-[#03363D] text-white dark:bg-[#D1F470] dark:text-[#0B0C0E] hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {isSubmitting ? 'Analyzing...' : 'Run Multi-Subagent Analysis'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
