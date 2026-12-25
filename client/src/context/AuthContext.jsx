import React, { createContext, useState, useEffect, useContext } from 'react';
import axios from 'axios';

// Configure base URL for decoupled deployments (e.g. Vercel frontend + Render backend)
const SERVER_URL = import.meta.env.VITE_SERVER_URL || '';
if (SERVER_URL) {
  axios.defaults.baseURL = SERVER_URL;
}

// Ensure token is attached immediately on module load to prevent race conditions
const savedToken = localStorage.getItem('collab_token');
if (savedToken) {
  axios.defaults.headers.common['Authorization'] = `Bearer ${savedToken}`;
}

// Request interceptor to ensure EVERY request always has the latest token
axios.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('collab_token');
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: on 401 Unauthorized (e.g. server restarted or token expired), cleanly clear and notify user
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      console.warn('Session expired or invalid authorization token.');
      localStorage.removeItem('collab_token');
      localStorage.removeItem('collab_user');
      delete axios.defaults.headers.common['Authorization'];

      // If user is not already on login or register, redirect
      if (
        !window.location.pathname.includes('/login') &&
        !window.location.pathname.includes('/register')
      ) {
        window.location.href = '/login?expired=1';
      }
    }
    return Promise.reject(error);
  }
);

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const token = localStorage.getItem('collab_token');
    const savedUser = localStorage.getItem('collab_user');
    // If token is missing, user shouldn't be authenticated
    if (!token || !savedUser) return null;
    try {
      return JSON.parse(savedUser);
    } catch (e) {
      return null;
    }
  });

  const [token, setToken] = useState(() => localStorage.getItem('collab_token') || '');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      localStorage.setItem('collab_token', token);
    } else {
      delete axios.defaults.headers.common['Authorization'];
      localStorage.removeItem('collab_token');
      localStorage.removeItem('collab_user');
      setUser(null);
    }
    setLoading(false);
  }, [token]);

  const login = async (email, password) => {
    const response = await axios.post('/api/auth/login', { email, password });
    const { token: authToken, user: userData } = response.data;
    axios.defaults.headers.common['Authorization'] = `Bearer ${authToken}`;
    localStorage.setItem('collab_token', authToken);
    localStorage.setItem('collab_user', JSON.stringify(userData));
    setToken(authToken);
    setUser(userData);
    return userData;
  };

  const register = async (name, email, password) => {
    const response = await axios.post('/api/auth/register', { name, email, password });
    const { token: authToken, user: userData } = response.data;
    axios.defaults.headers.common['Authorization'] = `Bearer ${authToken}`;
    localStorage.setItem('collab_token', authToken);
    localStorage.setItem('collab_user', JSON.stringify(userData));
    setToken(authToken);
    setUser(userData);
    return userData;
  };

  const logout = () => {
    setToken('');
    setUser(null);
    delete axios.defaults.headers.common['Authorization'];
    localStorage.removeItem('collab_token');
    localStorage.removeItem('collab_user');
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
