"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { API_URL } from "@/lib/api";
import { getToken, saveAuth, clearAuth } from "@/lib/auth";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  // When the site first opens: check whether a saved token is still valid
  useEffect(() => {
    async function checkLogin() {
      const token = getToken();

      if (!token) {
        setReady(true);
        return;
      }

      try {
        const res = await fetch(`${API_URL}/api/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (res.ok) {
          const data = await res.json();
          setUser(data);
        } else {
          clearAuth();
        }
      } catch (err) {
        console.error("Could not check login:", err);
      } finally {
        setReady(true);
      }
    }

    checkLogin();
  }, []);

  function login(token, userData) {
    saveAuth(token, userData);
    setUser(userData);
  }

  function logout() {
    clearAuth();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, ready, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}