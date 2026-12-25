import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FileText, LogOut, Sparkles } from 'lucide-react';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="glass-panel border-x-0 border-t-0 sticky top-0 z-40 px-6 py-3.5">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        {/* Brand logo & title */}
        <Link to="/dashboard" className="flex items-center gap-3 group">
          <div className="relative p-2.5 rounded-2xl bg-gradient-to-tr from-indigo-600 via-violet-600 to-cyan-500 text-white shadow-lg shadow-indigo-500/35 group-hover:scale-110 group-hover:rotate-3 transition-all duration-300">
            <FileText className="w-5 h-5" />
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-slate-950 animate-pulse" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold tracking-tight bg-gradient-to-r from-white via-indigo-200 to-violet-300 bg-clip-text text-transparent animate-gradient-text">
              SyncDocs
            </h1>
            <p className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-indigo-400" />
              Real-Time AI Collaborative Studio
            </p>
          </div>
        </Link>

        {/* User Info & Actions */}
        {user ? (
          <div className="flex items-center gap-3.5">
            <div className="flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-slate-900/70 border border-slate-700/60 shadow-inner">
              <div className="relative">
                <div
                  className="w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs text-white uppercase shadow-md ring-2 ring-white/10"
                  style={{ backgroundColor: user.avatarColor || '#6366f1' }}
                >
                  {user.name ? user.name.charAt(0) : 'U'}
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-slate-900" />
              </div>
              <span className="text-sm font-medium text-slate-100 hidden sm:inline">{user.name}</span>
            </div>

            <button
              onClick={handleLogout}
              className="btn-3d flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-rose-300 bg-slate-800/70 hover:bg-rose-950/50 border border-slate-700/60 hover:border-rose-500/40 rounded-xl cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white transition-colors"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="btn-3d px-4 py-2 text-sm font-semibold bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-xl shadow-lg shadow-indigo-600/30"
            >
              Get Started
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
