import { Download, ShieldCheck, Trash2 } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';

interface PrivacyResponse {
  aiProcessingConsent: boolean;
  healthDataConsent: boolean;
  auditLogs: Array<{
    id: number;
    eventType: string;
    details: string;
    createdAt: string;
  }>;
}

export const PrivacyPage: React.FC = () => {
  const { logout } = useAuth();
  const { showToast } = useToast();
  const [data, setData] = useState<PrivacyResponse | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadPrivacy = useCallback(async () => {
    const res = await apiFetch<PrivacyResponse>('/api/privacy');
    setData(res);
  }, []);

  useEffect(() => {
    void loadPrivacy();
  }, [loadPrivacy]);

  const handleToggleConsent = async (aiProcessingConsent: boolean, healthDataConsent: boolean) => {
    await apiFetch('/api/privacy/consent', {
      method: 'POST',
      body: JSON.stringify({ aiProcessingConsent, healthDataConsent }),
    });
    const text = 'Privacy consent preferences updated and recorded in audit log.';
    setNotice(text);
    showToast(text, 'success');
    await loadPrivacy();
  };

  const handleExport = async () => {
    const payload = await apiFetch<Record<string, unknown>>('/api/privacy/export');
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `healthmate_personal_data_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Personal health data JSON exported.', 'success');
    await loadPrivacy();
  };

  const handleDeleteAccount = async () => {
    await apiFetch('/api/privacy/account', { method: 'DELETE' });
    showToast('Account and stored records deleted.', 'info');
    await logout();
  };

  if (!data) {
    return <div className="h-48 hm-glass rounded-2xl animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div className="hm-glass rounded-2xl p-6 space-y-2">
        <div className="flex items-center gap-2 text-[#0F9F76] dark:text-[#20D6A1]">
          <ShieldCheck className="w-5 h-5" />
          <h2 className="font-display text-2xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
            Privacy, Consent &amp; Security
          </h2>
        </div>
        <p className="text-sm text-slate-600 dark:text-[#A6B5C8]">
          Your personal health records are strictly isolated per account. Control AI processing consent, export all stored records, or permanently delete your account.
        </p>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-800 dark:text-[#20D6A1]">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 hm-glass rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
            Consent Controls
          </h3>

          <div className="flex items-start justify-between gap-4 py-3 border-b border-slate-200/70 dark:border-white/10">
            <div>
              <p className="text-sm font-medium text-[#172B3A] dark:text-[#F5F8FC]">
                AI Multi-Agent Context Processing
              </p>
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8] mt-0.5">
                Allow HealthMate AI Coordinator to use anonymized fitness goals, dietary rules, and today’s totals when answering chat queries.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleToggleConsent(!data.aiProcessingConsent, data.healthDataConsent)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg shrink-0 cursor-pointer ${
                data.aiProcessingConsent
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-[#0F9F76] dark:text-[#20D6A1]'
                  : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-[#A6B5C8]'
              }`}
            >
              {data.aiProcessingConsent ? 'Enabled' : 'Paused'}
            </button>
          </div>

          <div className="flex items-start justify-between gap-4 py-2">
            <div>
              <p className="text-sm font-medium text-[#172B3A] dark:text-[#F5F8FC]">
                Health Record Persistence
              </p>
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8] mt-0.5">
                Store meal logs, hydration, workouts, and sleep history in your isolated PostgreSQL records.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleToggleConsent(data.aiProcessingConsent, !data.healthDataConsent)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg shrink-0 cursor-pointer ${
                data.healthDataConsent
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-[#0F9F76] dark:text-[#20D6A1]'
                  : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-[#A6B5C8]'
              }`}
            >
              {data.healthDataConsent ? 'Enabled' : 'Paused'}
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 hm-glass rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
            Data Portability &amp; Deletion
          </h3>
          <p className="text-xs text-slate-600 dark:text-[#A6B5C8]">
            Download a complete JSON copy of your profile, allergies, meals, water intake, steps, sleep, and workout logs anytime.
          </p>

          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#172B3A] hover:bg-slate-800 dark:bg-[#20D6A1] dark:text-[#08111F] rounded-xl cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export All Personal Data (JSON)</span>
          </button>

          <div className="pt-4 border-t border-slate-200/70 dark:border-white/10 space-y-2">
            <p className="text-xs font-semibold text-red-700 dark:text-red-400">Permanent Account Deletion</p>
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 border border-red-200 dark:border-red-500/30 rounded-xl cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete My Account &amp; Data</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDeleteAccount}
                  className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl cursor-pointer"
                >
                  Confirm Permanent Deletion
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-[#C8D4E3] bg-slate-100 dark:bg-white/10 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="hm-glass rounded-2xl p-6 space-y-3">
        <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
          Security &amp; Consent Audit Log
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/70 dark:border-white/10 text-slate-400 dark:text-[#A6B5C8]">
                <th className="py-2 font-medium">Event</th>
                <th className="py-2 font-medium">Details</th>
                <th className="py-2 font-medium text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
              {data.auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 font-medium text-[#172B3A] dark:text-[#F5F8FC] capitalize">
                    {log.eventType.replace(/_/g, ' ')}
                  </td>
                  <td className="py-2.5 text-slate-600 dark:text-[#A6B5C8]">{log.details}</td>
                  <td className="py-2.5 text-right font-mono-num text-slate-400 dark:text-[#A6B5C8]">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
