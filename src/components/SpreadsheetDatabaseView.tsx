import React, { useState, useEffect, useRef } from 'react';
import { User } from '../types';
import { api } from '../lib/api';
import {
  initGoogleAuth,
  googleSignIn,
  googleLogout,
  getGoogleAccessToken,
  getGoogleUser,
  getStoredSpreadsheetId,
  setStoredSpreadsheetId,
  clearStoredSpreadsheetId,
  isSheetsAutoSyncEnabled,
  setSheetsAutoSyncEnabled,
} from '../lib/googleAuth';
import { GoogleSignInButton } from './GoogleSignInButton';
import {
  FileSpreadsheet,
  Upload,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Plus,
  Unlink,
  ArrowUpCircle,
  ArrowDownCircle,
  X,
  Zap,
  ShieldAlert,
} from 'lucide-react';

interface Props {
  currentUser: User;
  onDatabaseChanged?: () => void;
}

type ConfirmAction =
  | { type: 'create_sheet'; title: string }
  | { type: 'push_sheet'; spreadsheetId: string; sheetTitle: string }
  | {
      type: 'pull_sheet';
      spreadsheetId: string;
      sheetTitle: string;
      recognizedTables: Record<string, number>;
    }
  | { type: 'enable_autosync'; spreadsheetId: string; sheetTitle: string }
  | { type: 'disconnect_sheet' }
  | {
      type: 'import_excel';
      fileName: string;
      base64Data: string;
      sheets: { name: string; rowCount: number; recognized: boolean }[];
    };

export const SpreadsheetDatabaseView: React.FC<Props> = ({
  currentUser,
  onDatabaseChanged,
}) => {
  const isAdmin = currentUser.role === 'admin';

  // Google Auth state (token lives strictly in memory)
  const [needsGoogleAuth, setNeedsGoogleAuth] = useState(!getGoogleAccessToken());
  const [googleEmail, setGoogleEmail] = useState<string | null>(
    getGoogleUser()?.email || null
  );
  const [signingInGoogle, setSigningInGoogle] = useState(false);

  // Connected sheet state
  const [spreadsheetIdInput, setSpreadsheetIdInput] = useState(getStoredSpreadsheetId());
  const [connectedSheetId, setConnectedSheetId] = useState(getStoredSpreadsheetId());
  const [connectedSheetTitle, setConnectedSheetTitle] = useState<string>('');
  const [connectedSheetUrl, setConnectedSheetUrl] = useState<string>('');
  const [lastSyncAt, setLastSyncAt] = useState<string>('');
  const [autoSync, setAutoSync] = useState(isSheetsAutoSyncEnabled());
  const [newSheetTitle, setNewSheetTitle] = useState('MEJ Salle Matériel Database');

  // Table row counts on website
  const [tableCounts, setTableCounts] = useState<Record<string, number>>({});
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Feedback banners
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Mandatory explicit confirmation dialog state
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);

  // Excel upload ref
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsub = initGoogleAuth(
      (user, token) => {
        if (token) {
          setNeedsGoogleAuth(false);
          setGoogleEmail(user.email || null);
        }
      },
      () => {
        setNeedsGoogleAuth(!getGoogleAccessToken());
      }
    );
    return () => unsub();
  }, []);

  const loadStatus = async () => {
    try {
      setLoadingStatus(true);
      const status = await api.getSheetsStatus();
      setTableCounts(status.tableCounts || {});
      if (status.lastSyncAt) setLastSyncAt(status.lastSyncAt);

      const effectiveId = status.spreadsheetId || getStoredSpreadsheetId();
      if (effectiveId) {
        setConnectedSheetId(effectiveId);
        setStoredSpreadsheetId(effectiveId);
        if (!spreadsheetIdInput) setSpreadsheetIdInput(effectiveId);
        setConnectedSheetUrl(`https://docs.google.com/spreadsheets/d/${effectiveId}/edit`);

        const token = getGoogleAccessToken();
        if (token) {
          api
            .inspectGoogleSheet(token, effectiveId)
            .then((info) => {
              setConnectedSheetTitle(info.title);
              setConnectedSheetUrl(info.spreadsheetUrl);
            })
            .catch(() => {});
        }
      }
    } catch (err: any) {
      console.error('Failed to load spreadsheet status:', err);
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const showSuccess = (msg: string) => {
    setErrorMsg(null);
    setSuccessMsg(msg);
  };

  const showError = (msg: string) => {
    setSuccessMsg(null);
    setErrorMsg(msg);
  };

  const ensureGoogleToken = async (): Promise<string | null> => {
    const existing = getGoogleAccessToken();
    if (existing) {
      setNeedsGoogleAuth(false);
      return existing;
    }
    setNeedsGoogleAuth(true);
    showError('Please sign in with Google first to connect Google Sheets.');
    return null;
  };

  const handleGoogleSignIn = async () => {
    setSigningInGoogle(true);
    setErrorMsg(null);
    try {
      const result = await googleSignIn();
      setNeedsGoogleAuth(false);
      setGoogleEmail(result.user.email || null);
      showSuccess(`Connected to Google as ${result.user.email}.`);

      if (connectedSheetId) {
        try {
          const info = await api.inspectGoogleSheet(result.accessToken, connectedSheetId);
          setConnectedSheetTitle(info.title);
          setConnectedSheetUrl(info.spreadsheetUrl);
        } catch {}
      }
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user') {
        showError('Google sign-in popup was closed before completing.');
      } else {
        showError(err?.message || 'Google sign-in failed.');
      }
    } finally {
      setSigningInGoogle(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await googleLogout();
    setNeedsGoogleAuth(true);
    setGoogleEmail(null);
    setAutoSync(false);
    setSheetsAutoSyncEnabled(false);
    showSuccess('Disconnected Google session.');
  };

  // Prepare confirmation for creating a new Google Sheet
  const handleRequestCreateSheet = async () => {
    const token = await ensureGoogleToken();
    if (!token) return;
    setConfirmAction({
      type: 'create_sheet',
      title: newSheetTitle.trim() || 'MEJ Salle Matériel Database',
    });
  };

  // Prepare confirmation for pushing current website data to an existing or linked sheet
  const handleRequestPushSheet = async () => {
    const token = await ensureGoogleToken();
    if (!token) return;
    const targetInput = spreadsheetIdInput.trim() || connectedSheetId;
    if (!targetInput) {
      showError('Enter a Google Sheet URL or Spreadsheet ID, or create a new Google Sheet.');
      return;
    }

    setBusyAction('inspecting');
    setErrorMsg(null);
    try {
      const info = await api.inspectGoogleSheet(token, targetInput);
      setConfirmAction({
        type: 'push_sheet',
        spreadsheetId: info.spreadsheetId,
        sheetTitle: info.title,
      });
    } catch (err: any) {
      showError(err.message || 'Could not access that Google Sheet.');
    } finally {
      setBusyAction(null);
    }
  };

  // Prepare confirmation for pulling data from Google Sheet into the website
  const handleRequestPullSheet = async () => {
    const token = await ensureGoogleToken();
    if (!token) return;
    const targetInput = spreadsheetIdInput.trim() || connectedSheetId;
    if (!targetInput) {
      showError('Enter a Google Sheet URL or Spreadsheet ID first.');
      return;
    }

    setBusyAction('inspecting');
    setErrorMsg(null);
    try {
      const info = await api.inspectGoogleSheet(token, targetInput);
      setConfirmAction({
        type: 'pull_sheet',
        spreadsheetId: info.spreadsheetId,
        sheetTitle: info.title,
        recognizedTables: info.recognizedTables,
      });
    } catch (err: any) {
      showError(err.message || 'Could not read that Google Sheet.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleAutoSync = async () => {
    if (autoSync) {
      setAutoSync(false);
      setSheetsAutoSyncEnabled(false);
      showSuccess('Automatic Google Sheets sync paused.');
      return;
    }
    const token = await ensureGoogleToken();
    if (!token) return;
    if (!connectedSheetId) {
      showError('Connect or create a Google Sheet before enabling Auto-Sync.');
      return;
    }
    setConfirmAction({
      type: 'enable_autosync',
      spreadsheetId: connectedSheetId,
      sheetTitle: connectedSheetTitle || connectedSheetId,
    });
  };

  // Excel (.xlsx) download
  const handleDownloadExcel = async () => {
    setBusyAction('excel_export');
    setErrorMsg(null);
    try {
      await api.downloadDatabaseExcel();
      showSuccess('Downloaded complete multi-sheet Excel workbook (.xlsx).');
    } catch (err: any) {
      showError(err.message || 'Failed to download Excel workbook.');
    } finally {
      setBusyAction(null);
    }
  };

  // Excel (.xlsx) file selection & preview before confirmation
  const handleExcelFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusyAction('excel_preview');
    setErrorMsg(null);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected file'));
        reader.readAsDataURL(file);
      });

      const preview = await api.previewExcelImport(base64Data);
      setConfirmAction({
        type: 'import_excel',
        fileName: file.name,
        base64Data,
        sheets: preview.sheets,
      });
    } catch (err: any) {
      showError(err.message || 'Could not parse the selected Excel (.xlsx) file.');
    } finally {
      setBusyAction(null);
    }
  };

  // Execute confirmed action
  const executeConfirmedAction = async () => {
    if (!confirmAction) return;
    const action = confirmAction;
    setConfirmAction(null);
    setErrorMsg(null);

    try {
      if (action.type === 'create_sheet') {
        const token = await ensureGoogleToken();
        if (!token) return;
        setBusyAction('creating');
        const res = await api.createGoogleSheet(token, action.title);
        setConnectedSheetId(res.spreadsheetId);
        setSpreadsheetIdInput(res.spreadsheetId);
        setConnectedSheetTitle(res.title);
        setConnectedSheetUrl(res.spreadsheetUrl);
        setLastSyncAt(res.syncedAt);
        setStoredSpreadsheetId(res.spreadsheetId);
        setAutoSync(true);
        setSheetsAutoSyncEnabled(true);
        showSuccess(
          `Created Google Sheet "${res.title}" with all 15 database tabs and enabled Auto-Sync.`
        );
        await loadStatus();
      } else if (action.type === 'push_sheet') {
        const token = await ensureGoogleToken();
        if (!token) return;
        setBusyAction('pushing');
        const res = await api.pushToGoogleSheet(token, action.spreadsheetId);
        setConnectedSheetId(res.spreadsheetId);
        setSpreadsheetIdInput(res.spreadsheetId);
        setConnectedSheetTitle(res.title);
        setConnectedSheetUrl(res.spreadsheetUrl);
        setLastSyncAt(res.syncedAt);
        setStoredSpreadsheetId(res.spreadsheetId);
        showSuccess(`Saved all website tables to Google Sheet "${res.title}".`);
        await loadStatus();
      } else if (action.type === 'pull_sheet') {
        const token = await ensureGoogleToken();
        if (!token) return;
        setBusyAction('pulling');
        const res = await api.pullFromGoogleSheet(token, action.spreadsheetId);
        setConnectedSheetId(res.spreadsheetId);
        setSpreadsheetIdInput(res.spreadsheetId);
        setConnectedSheetTitle(res.title);
        setConnectedSheetUrl(res.spreadsheetUrl);
        setLastSyncAt(res.syncedAt);
        setStoredSpreadsheetId(res.spreadsheetId);
        showSuccess(
          `Restored website database from Google Sheet "${res.title}" (${res.counts.Users ?? 0} users, ${res.counts.Orders ?? 0} orders, ${res.counts.Materials ?? 0} materials).`
        );
        await loadStatus();
        onDatabaseChanged?.();
      } else if (action.type === 'enable_autosync') {
        setAutoSync(true);
        setSheetsAutoSyncEnabled(true);
        showSuccess(
          `Auto-Sync enabled for "${action.sheetTitle}". Every change on the website will sync automatically.`
        );
      } else if (action.type === 'disconnect_sheet') {
        setBusyAction('disconnecting');
        await api.disconnectGoogleSheet();
        clearStoredSpreadsheetId();
        setConnectedSheetId('');
        setConnectedSheetTitle('');
        setConnectedSheetUrl('');
        setSpreadsheetIdInput('');
        setAutoSync(false);
        setSheetsAutoSyncEnabled(false);
        showSuccess('Disconnected Google Sheet from this website.');
        await loadStatus();
      } else if (action.type === 'import_excel') {
        setBusyAction('excel_import');
        const res = await api.importExcelDatabase(action.base64Data);
        showSuccess(
          `Imported Excel workbook "${action.fileName}" (${res.counts.Users ?? 0} users, ${res.counts.Orders ?? 0} orders, ${res.counts.Materials ?? 0} materials).`
        );
        await loadStatus();
        onDatabaseChanged?.();
      }
    } catch (err: any) {
      showError(err.message || 'Operation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const totalRecords = Object.values(tableCounts).reduce((sum, c) => sum + c, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
            <span>Spreadsheet Database (Google Sheets & Excel)</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Store, edit, back up, and restore all website accounts, materials, orders, warnings, and settings in Google Sheets or an Excel (.xlsx) workbook.
          </p>
        </div>

        <button
          onClick={loadStatus}
          disabled={loadingStatus}
          className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs flex items-center gap-2 shadow-2xs self-start cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
          <span>Refresh Counts</span>
        </button>
      </div>

      {/* Feedback messages */}
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-700 hover:text-emerald-950">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-900 rounded-xl text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="font-semibold">{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="text-rose-700 hover:text-rose-950">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Google Sheets Live Cloud Database */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span>Google Sheets Cloud Database</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Keeps all website data permanently saved in your Google Drive spreadsheet so nothing resets after server restarts.
              </p>
            </div>
          </div>

          {/* Google Account Connection */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Google Account
                </div>
                {needsGoogleAuth ? (
                  <p className="text-xs text-slate-700 font-medium mt-0.5">
                    Sign in with Google to create, read, or sync your spreadsheet.
                  </p>
                ) : (
                  <p className="text-xs text-emerald-700 font-bold mt-0.5">
                    Connected as {googleEmail || 'Google User'}
                  </p>
                )}
              </div>

              {needsGoogleAuth ? (
                <GoogleSignInButton
                  onClick={handleGoogleSignIn}
                  disabled={signingInGoogle}
                  label={signingInGoogle ? 'Connecting...' : 'Sign in with Google'}
                />
              ) : (
                <button
                  type="button"
                  onClick={handleGoogleSignOut}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer self-start sm:self-auto"
                >
                  Switch Google Account
                </button>
              )}
            </div>
          </div>

          {/* Connected Sheet Details / Connect Existing */}
          <div className="space-y-3">
            <label className="block text-xs font-bold text-slate-700">
              Google Sheet URL or Spreadsheet ID
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={spreadsheetIdInput}
                onChange={(e) => setSpreadsheetIdInput(e.target.value)}
                placeholder="Paste Google Sheets URL or Spreadsheet ID..."
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
              />
              {connectedSheetUrl && (
                <a
                  href={connectedSheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold flex items-center justify-center gap-1.5 shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Sheet</span>
                </a>
              )}
            </div>

            {connectedSheetId && (
              <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-emerald-950 block">
                    {connectedSheetTitle || 'Linked Google Sheet'}
                  </span>
                  <span className="text-[11px] text-emerald-800 font-mono break-all">
                    ID: {connectedSheetId}
                  </span>
                  {lastSyncAt && (
                    <span className="text-[11px] text-emerald-700 block mt-0.5">
                      Last synced: {new Date(lastSyncAt).toLocaleString()}
                    </span>
                  )}
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setConfirmAction({ type: 'disconnect_sheet' })}
                    className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer self-start sm:self-center"
                  >
                    <Unlink className="w-3 h-3" />
                    <span>Unlink</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Sync Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleRequestPushSheet}
              disabled={Boolean(busyAction)}
              className="py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              <ArrowUpCircle className="w-4 h-4" />
              <span>
                {busyAction === 'pushing'
                  ? 'Saving to Sheet...'
                  : 'Save Website → Google Sheet'}
              </span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={handleRequestPullSheet}
                disabled={Boolean(busyAction)}
                className="py-2.5 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                <ArrowDownCircle className="w-4 h-4" />
                <span>
                  {busyAction === 'pulling'
                    ? 'Loading from Sheet...'
                    : 'Load Google Sheet → Website'}
                </span>
              </button>
            )}
          </div>

          {/* Auto-Sync Toggle */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Zap className={`w-4 h-4 mt-0.5 shrink-0 ${autoSync ? 'text-emerald-600' : 'text-slate-400'}`} />
              <div>
                <div className="text-xs font-bold text-slate-900">
                  Auto-Sync Every Website Change
                </div>
                <p className="text-[11px] text-slate-500">
                  Automatically updates the connected Google Sheet whenever orders, users, inventory, or warnings change.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleToggleAutoSync}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer shrink-0 ${
                autoSync
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {autoSync ? 'Enabled' : 'Enable'}
            </button>
          </div>

          {/* Create New Google Sheet */}
          {isAdmin && (
            <div className="pt-4 border-t border-slate-200 space-y-2.5">
              <label className="block text-xs font-bold text-slate-700">
                Or Create a Brand-New Google Sheet Database
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newSheetTitle}
                  onChange={(e) => setNewSheetTitle(e.target.value)}
                  placeholder="Spreadsheet title..."
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-emerald-600"
                />
                <button
                  type="button"
                  onClick={handleRequestCreateSheet}
                  disabled={Boolean(busyAction)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  <span>{busyAction === 'creating' ? 'Creating...' : 'Create New Sheet'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Card 2: Microsoft Excel (.xlsx) Workbook + Live Table Summary */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-teal-600" />
                <span>Microsoft Excel (.xlsx) Workbook</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Download the entire website database as a multi-tab Excel file, edit it in Excel, or upload an Excel file to restore all records.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={Boolean(busyAction)}
                className="py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition cursor-pointer disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                <span>
                  {busyAction === 'excel_export'
                    ? 'Preparing .xlsx...'
                    : 'Download Full Excel (.xlsx)'}
                </span>
              </button>

              {isAdmin && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={handleExcelFileSelected}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={Boolean(busyAction)}
                    className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-4 h-4" />
                    <span>
                      {busyAction === 'excel_preview' || busyAction === 'excel_import'
                        ? 'Processing...'
                        : 'Import from Excel (.xlsx)'}
                    </span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Current Database Tabs & Record Counts */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Database Tabs Included ({Object.keys(tableCounts).length} Tabs)
              </h2>
              <span className="text-xs font-bold text-indigo-700">
                {totalRecords} Total Rows
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {Object.entries(tableCounts).map(([tabName, count]) => (
                <div
                  key={tabName}
                  className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs"
                >
                  <span className="font-semibold text-slate-700 truncate pr-2">{tabName}</span>
                  <span className="font-bold text-slate-900 tabular-nums">{count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Mandatory Explicit Confirmation Dialog */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-sm">Confirm Spreadsheet Action</h3>
              </div>
              <button
                onClick={() => setConfirmAction(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs text-slate-700">
              {confirmAction.type === 'create_sheet' && (
                <>
                  <p>
                    Create a new Google Sheet named <strong>"{confirmAction.title}"</strong> in your Google account and populate all <strong>15 database tabs</strong> ({totalRecords} rows)?
                  </p>
                  <p className="text-[11px] text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-200">
                    This will also link the new spreadsheet to this website and enable Auto-Sync for future changes.
                  </p>
                </>
              )}

              {confirmAction.type === 'push_sheet' && (
                <>
                  <p>
                    Overwrite the data tabs in Google Sheet <strong>"{confirmAction.sheetTitle}"</strong> with the current website database?
                  </p>
                  <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-[11px] text-amber-900 space-y-1">
                    <div className="font-bold">Affected tabs to be updated:</div>
                    <div>
                      Users ({tableCounts.Users ?? 0}), Teams ({tableCounts.Teams ?? 0}), Materials ({tableCounts.Materials ?? 0}), Orders ({tableCounts.Orders ?? 0}), OrderItems ({tableCounts.OrderItems ?? 0}), Warnings ({tableCounts.Warnings ?? 0}), and 9 supporting tabs.
                    </div>
                  </div>
                </>
              )}

              {confirmAction.type === 'pull_sheet' && (
                <>
                  <p>
                    Replace the website's current database with the records stored in Google Sheet <strong>"{confirmAction.sheetTitle}"</strong>?
                  </p>
                  <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-[11px] text-amber-900 space-y-1">
                    <div className="font-bold">Records found in Google Sheet:</div>
                    <div className="grid grid-cols-2 gap-1 pt-1">
                      {Object.entries(confirmAction.recognizedTables).map(([k, v]) => (
                        <div key={k}>
                          {k}: <strong>{v}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {confirmAction.type === 'enable_autosync' && (
                <>
                  <p>
                    Enable automatic syncing to Google Sheet <strong>"{confirmAction.sheetTitle}"</strong>?
                  </p>
                  <p className="text-[11px] text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-200">
                    Whenever you create or update orders, users, inventory, or warnings while signed in with Google, the website will automatically overwrite the matching tabs in this Google Sheet.
                  </p>
                </>
              )}

              {confirmAction.type === 'disconnect_sheet' && (
                <p>
                  Unlink the connected Google Sheet from this website? Your spreadsheet file in Google Drive will not be deleted, and Auto-Sync will be turned off.
                </p>
              )}

              {confirmAction.type === 'import_excel' && (
                <>
                  <p>
                    Replace the website's current database using the uploaded Excel file <strong>"{confirmAction.fileName}"</strong>?
                  </p>
                  <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-[11px] text-amber-900 space-y-1 max-h-48 overflow-y-auto">
                    <div className="font-bold">Sheets detected in Excel workbook:</div>
                    {confirmAction.sheets.map((s) => (
                      <div key={s.name} className="flex justify-between">
                        <span>
                          {s.name} {!s.recognized && '(ignored)'}
                        </span>
                        <strong>{s.rowCount} rows</strong>
                      </div>
                    ))}
                  </div>
                </>
              )}

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={executeConfirmedAction}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer shadow-sm"
                >
                  Confirm & Continue
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
