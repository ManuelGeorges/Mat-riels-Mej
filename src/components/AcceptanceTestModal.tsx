import React, { useState } from 'react';
import { api } from '../lib/api';
import { ShieldCheck, CheckCircle2, XCircle, Play, X, Clock, RefreshCw } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const AcceptanceTestModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleRunTests = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await api.runAcceptanceTests();
      setReport(res.report);
    } catch (err: any) {
      setError(err.message || 'Failed to run tests');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-600 rounded-lg">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold">System Acceptance Test Suite (15 Scenarios)</h2>
              <p className="text-xs text-slate-400">
                Automated end-to-end verification of business rules, permissions, and ACID transactions
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action bar */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="text-xs text-slate-600">
            {report ? (
              <div className="flex items-center gap-3">
                <span className="font-bold text-slate-900">
                  {report.passedCount} / {report.total} Passed
                </span>
                {report.success ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                    ALL 15 SCENARIOS VERIFIED
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                    {report.failedCount} Failed
                  </span>
                )}
              </div>
            ) : (
              <span>Click button to execute the 15 system acceptance tests live against the database.</span>
            )}
          </div>

          <button
            onClick={handleRunTests}
            disabled={running}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5 shadow-xs"
          >
            {running ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Executing Tests...</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Run Acceptance Tests</span>
              </>
            )}
          </button>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 text-xs text-rose-800 border-b border-rose-200">
            {error}
          </div>
        )}

        {/* Test List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-2">
          {report ? (
            report.results.map((r: any) => (
              <div
                key={r.id}
                className={`p-3 rounded-xl border text-xs flex items-start gap-3 transition ${
                  r.passed
                    ? 'bg-emerald-50/40 border-emerald-200 text-slate-900'
                    : 'bg-rose-50 border-rose-300 text-rose-900'
                }`}
              >
                <div className="mt-0.5">
                  {r.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-600" />
                  )}
                </div>

                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">
                      Scenario #{r.id}: {r.title}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">{r.durationMs}ms</span>
                  </div>
                  <p className={`text-[11px] mt-0.5 ${r.passed ? 'text-slate-600' : 'text-rose-700'}`}>
                    {r.message}
                  </p>
                </div>
              </div>
            ))
          ) : (
            <div className="py-12 text-center text-xs text-slate-500 space-y-2">
              <ShieldCheck className="w-8 h-8 text-slate-300 mx-auto" />
              <p>Ready to run the 15 specification acceptance scenarios.</p>
              <button
                onClick={handleRunTests}
                className="mt-2 px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold text-xs shadow-xs"
              >
                Start Verification Run
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-200 hover:bg-slate-300 text-slate-800"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
