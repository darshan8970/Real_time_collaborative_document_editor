import React, { createContext, useState, useEffect, useContext } from 'react';
import axios from 'axios';

// Configure base URL for decoupled deployments (e.g. Vercel frontend + Render backend)
const SERVER_URL = import.meta.env.VITE_SERVER_URL || '';
if (SERVER_URL) {
  axios.defaults.baseURL = SERVER_URL;
}

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem('collab_user');
    return savedUser ? JSON.parse(savedUser) : null;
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
    }
    setLoading(false);
  }, [token]);

  const login = async (email, password) => {
    const response = await axios.post('/api/auth/login', { email, password });
    const { token: authToken, user: userData } = response.data;
    setToken(authToken);
    setUser(userData);
    localStorage.setItem('collab_user', JSON.stringify(userData));
    return userData;
  };

  const register = async (name, email, password) => {
    const response = await axios.post('/api/auth/register', { name, email, password });
    const { token: authToken, user: userData } = response.data;
    setToken(authToken);
    setUser(userData);
    localStorage.setItem('collab_user', JSON.stringify(userData));
    return userData;
  };

  const logout = () => {
    setToken('');
    setUser(null);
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
