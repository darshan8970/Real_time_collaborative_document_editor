import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FileText, LogOut, User as UserIcon, Plus } from 'lucide-react';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header class="bg-slate-800/80 backdrop-blur-md border-b border-slate-700/60 sticky top-0 z-40 px-6 py-3">
      <div class="max-w-7xl mx-auto flex items-center justify-between">
        {/* Brand logo & title */}
        <Link to="/dashboard" class="flex items-center gap-3 group">
          <div class="p-2 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 text-white shadow-lg shadow-indigo-500/30 group-hover:scale-105 transition-transform duration-200">
            <FileText class="w-6 h-6" />
          </div>
          <div>
            <h1 class="text-lg font-bold text-white tracking-tight group-hover:text-indigo-400 transition-colors">
              SyncDocs
            </h1>
            <p class="text-xs text-slate-400 font-medium">Real-Time Collaborative Editor</p>
          </div>
        </Link>

        {/* User Info & Actions */}
        {user ? (
          <div class="flex items-center gap-4">
            <div class="flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-slate-900/60 border border-slate-700/50">
              <div
                class="w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs text-white uppercase shadow-sm"
                style={{ backgroundColor: user.avatarColor || '#6366f1' }}
              >
                {user.name ? user.name.charAt(0) : 'U'}
              </div>
              <span class="text-sm font-medium text-slate-200">{user.name}</span>
            </div>

            <button
              onClick={handleLogout}
              class="flex items-center gap-2 px-3.5 py-1.5 text-sm font-medium text-slate-400 hover:text-red-400 hover:bg-slate-700/40 rounded-lg transition-colors"
              title="Sign Out"
            >
              <LogOut class="w-4 h-4" />
              <span>Logout</span>
            </button>
          </div>
        ) : (
          <div class="flex items-center gap-3">
            <Link
              to="/login"
              class="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white transition-colors"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              class="px-4 py-2 text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg shadow-md transition-colors"
            >
              Get Started
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
