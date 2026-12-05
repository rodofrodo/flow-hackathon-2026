import { useCallback, useEffect, useMemo, useState } from "react";
import { authApi } from "../services/api/index.js";
import { getAuthToken } from "../services/httpClient.js";
import { WorkspaceContext } from "./workspaceContext.js";

async function restoreSessionUser() {
  try {
    if (!getAuthToken()) {
      const refreshed = await authApi.refresh();
      if (refreshed?.user) {
        return refreshed.user;
      }
    }
    return await authApi.getMe();
  } catch {
    return null;
  }
}

export default function WorkspaceProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loadingSession, setLoadingSession] = useState(true);

  const refreshWorkspace = useCallback(async () => {
    try {
      const currentUser = await restoreSessionUser();
      setUser(currentUser);
    } finally {
      setLoadingSession(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    restoreSessionUser()
      .then((currentUser) => {
        if (active) setUser(currentUser);
      })
      .finally(() => {
        if (active) setLoadingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      setUser,
      loadingSession,
      refreshWorkspace,
      logout,
    }),
    [user, loadingSession, refreshWorkspace, logout],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
