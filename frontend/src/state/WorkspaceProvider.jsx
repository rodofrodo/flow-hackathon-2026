import { useCallback, useEffect, useMemo, useState } from "react";
import { authApi, listingsApi } from "../services/api/index.js";
import { getAuthToken } from "../services/httpClient.js";
import { WorkspaceContext } from "./workspaceContext.js";

const EMPTY_CAPABILITIES = { capabilities: [], brand_specializations: [] };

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

async function fetchUserData() {
  const [caps, mine] = await Promise.all([
    authApi.getMyCapabilities().catch(() => EMPTY_CAPABILITIES),
    listingsApi.getMyListings().catch(() => []),
  ]);
  return {
    myCapabilities: caps || EMPTY_CAPABILITIES,
    myListings: Array.isArray(mine) ? mine : [],
  };
}

export default function WorkspaceProvider({ children }) {
  const [user, setUser] = useState(null);
  const [myCapabilities, setMyCapabilities] = useState(EMPTY_CAPABILITIES);
  const [myListings, setMyListings] = useState([]);
  const [loadingSession, setLoadingSession] = useState(true);

  const refreshMyCapabilities = useCallback(async () => {
    const caps = await authApi.getMyCapabilities().catch(() => EMPTY_CAPABILITIES);
    setMyCapabilities(caps || EMPTY_CAPABILITIES);
    return caps || EMPTY_CAPABILITIES;
  }, []);

  const refreshMyListings = useCallback(async () => {
    const mine = await listingsApi.getMyListings().catch(() => []);
    const list = Array.isArray(mine) ? mine : [];
    setMyListings(list);
    return list;
  }, []);

  const refreshWorkspace = useCallback(async () => {
    try {
      const currentUser = await restoreSessionUser();
      setUser(currentUser);
      if (currentUser) {
        const extra = await fetchUserData();
        setMyCapabilities(extra.myCapabilities);
        setMyListings(extra.myListings);
      } else {
        setMyCapabilities(EMPTY_CAPABILITIES);
        setMyListings([]);
      }
    } finally {
      setLoadingSession(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const currentUser = await restoreSessionUser();
        if (!active) return;
        setUser(currentUser);
        if (currentUser) {
          const extra = await fetchUserData();
          if (!active) return;
          setMyCapabilities(extra.myCapabilities);
          setMyListings(extra.myListings);
        } else {
          setMyCapabilities(EMPTY_CAPABILITIES);
          setMyListings([]);
        }
      } finally {
        if (active) setLoadingSession(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => null);
    setUser(null);
    setMyCapabilities(EMPTY_CAPABILITIES);
    setMyListings([]);
  }, []);

  const value = useMemo(
    () => ({
      user,
      setUser,
      myCapabilities,
      setMyCapabilities,
      myListings,
      setMyListings,
      loadingSession,
      refreshMyCapabilities,
      refreshMyListings,
      refreshWorkspace,
      logout,
    }),
    [
      user,
      myCapabilities,
      myListings,
      loadingSession,
      refreshMyCapabilities,
      refreshMyListings,
      refreshWorkspace,
      logout,
    ],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
