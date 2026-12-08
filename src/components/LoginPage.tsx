import React, { useState } from 'react';
import { User } from '../types';
import { api } from '../lib/api';
import { googleSignIn, getStoredSpreadsheetId } from '../lib/googleAuth';
import { GoogleSignInButton } from './GoogleSignInButton';
import {
  LogIn,
  AlertCircle,
  Eye,
  EyeOff,
} from 'lucide-react';

interface Props {
  onLoggedIn: (user: User) => void;
}

export const LoginPage: React.FC<Props> = ({ onLoggedIn }) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }

    setError(null);
    setLoading(true);

    try {
      const res = await api.login(identifier.trim(), password);
      onLoggedIn(res.user);
    } catch (err: any) {
      setError(err.message || 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      const { accessToken } = await googleSignIn();
      const res = await api.googleLogin(accessToken, getStoredSpreadsheetId() || undefined);
      onLoggedIn(res.user);
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user') {
        setError('Google sign-in popup was closed before finishing.');
      } else {
        setError(err?.message || 'Google sign-in failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-rose-950/60 flex flex-col justify-between p-4 sm:p-6 lg:p-8 text-white relative overflow-hidden">
      {/* Background Glows: MEJ Red & Amber */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-rose-600/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-amber-500/15 rounded-full blur-3xl pointer-events-none" />

      {/* Top Header */}
      <header className="max-w-4xl w-full mx-auto flex items-center justify-between pb-6 border-b border-slate-800/80">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-white flex items-center justify-center shadow-lg p-1.5 shrink-0 border border-slate-700/60">
            <img src="/mej-logo.png" alt="MEJ Logo" className="w-full h-full object-contain" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-lg text-white tracking-tight">MEJ Materials</span>
            </div>
            <p className="text-xs text-slate-400 hidden sm:block">
              Mouvement Eucharistique des Jeunes
            </p>
          </div>
        </div>

        <div className="text-right text-xs text-slate-400">
          <span className="text-[11px] text-slate-400 font-medium">Prier • Vivre • Servir</span>
        </div>
      </header>

      {/* Centered Secure Login Card */}
      <main className="max-w-md w-full mx-auto my-auto py-6">
        <div className="bg-slate-900/95 backdrop-blur-md rounded-3xl p-6 sm:p-8 border border-slate-800 shadow-2xl shadow-black/70 space-y-5">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-white flex items-center justify-center p-1.5 shadow-md border border-slate-700/50 shrink-0">
                <img src="/mej-logo.png" alt="MEJ Logo" className="w-full h-full object-contain" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                  Sign in to Salle Matériel
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  Portail Salle Matériel pour chefs & administration
                </p>
              </div>
            </div>

          {error && (
            <div className="p-3 bg-rose-950/80 text-rose-200 border border-rose-700/50 rounded-xl text-xs flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-300 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                placeholder="Enter your email address (e.g. name@mej.org)"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="w-full p-3 rounded-xl bg-slate-950/80 border border-slate-700/80 text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500 text-xs transition font-medium"
                required
                autoFocus
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full p-3 pr-10 rounded-xl bg-slate-950/80 border border-slate-700/80 text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500 text-xs transition font-medium"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3 text-slate-400 hover:text-slate-200 focus:outline-none cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-xs shadow-lg shadow-rose-600/30 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <LogIn className="w-4 h-4" />
              <span>{loading ? 'Authenticating...' : 'Sign In'}</span>
            </button>
          </form>

          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-slate-800" />
            <span className="text-[11px] text-slate-500 font-medium">or continue with Google</span>
            <div className="flex-1 h-px bg-slate-800" />
          </div>

          <GoogleSignInButton
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full py-2.5"
            label="Sign in with Google"
          />

          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-center text-[11px] text-slate-400">
            <span className="text-amber-400 font-semibold font-arabic">#لو_عايز_عده_كلم_ولاد_الحتة</span>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-4xl w-full mx-auto pt-6 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <span className="font-bold text-amber-300 font-arabic">#لو_عايز_عده_كلم_ولاد_الحتة</span>
          <span>• MEJ Materials Management System</span>
        </div>
        <div className="text-slate-500 text-[11px]">
          Direction Générale MEJ • Protected Production Portal
        </div>
      </footer>
    </div>
  );
};
