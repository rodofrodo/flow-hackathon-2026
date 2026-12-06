import { useCallback, useEffect, useMemo, useState } from "react";
import { authApi, listingsApi } from "../services/api/index.js";
import { getAuthToken } from "../services/httpClient.js";
import { WorkspaceContext } from "./workspaceContext.js";

const EMPTY_CAPABILITIES = {
  business_segments: [],
  part_specializations: [],
  capabilities: [],
  brand_specializations: [],
};
let activeSnapshotRestorePromise = null;

async function restoreSessionUser() {
  try {
    if (!getAuthToken()) {
      const refreshed = await authApi.refresh();
      return refreshed?.user || null;
    }
    return await authApi.getMe();
  } catch {
    return null;
  }
}

async function fetchUserData() {
  const [caps, mine, vehicles] = await Promise.all([
    authApi.getMyCapabilities().catch(() => EMPTY_CAPABILITIES),
    listingsApi.getMyListings().catch(() => []),
    authApi.listMyVehicles().catch(() => []),
  ]);
  return {
    myCapabilities: { ...EMPTY_CAPABILITIES, ...(caps || {}) },
    myListings: Array.isArray(mine) ? mine : [],
    myVehicles: Array.isArray(vehicles) ? vehicles : [],
  };
}

async function loadWorkspaceSnapshot(knownUser = undefined) {
  if (knownUser === undefined && activeSnapshotRestorePromise) {
    return activeSnapshotRestorePromise;
  }

  const run = (async () => {
    const currentUser = knownUser !== undefined ? knownUser : await restoreSessionUser();
    if (!currentUser) {
      return {
        currentUser: null,
        myCapabilities: EMPTY_CAPABILITIES,
        myListings: [],
        myVehicles: [],
      };
    }
    const extra = await fetchUserData();
    return {
      currentUser,
      myCapabilities: extra.myCapabilities,
      myListings: extra.myListings,
      myVehicles: extra.myVehicles,
    };
  })();

  if (knownUser === undefined) {
    activeSnapshotRestorePromise = run.finally(() => {
      activeSnapshotRestorePromise = null;
    });
    return activeSnapshotRestorePromise;
  }
  return run;
}

export default function WorkspaceProvider({ children }) {
  const [user, setUser] = useState(null);
  const [myCapabilities, setMyCapabilities] = useState(EMPTY_CAPABILITIES);
  const [myListings, setMyListings] = useState([]);
  const [myVehicles, setMyVehicles] = useState([]);
  const [loadingSession, setLoadingSession] = useState(true);

  const applySnapshot = useCallback((snapshot) => {
    setUser(snapshot.currentUser);
    setMyCapabilities(snapshot.myCapabilities);
    setMyListings(snapshot.myListings);
    setMyVehicles(snapshot.myVehicles || []);
  }, []);

  const refreshMyListings = useCallback(async () => {
    const mine = await listingsApi.getMyListings().catch(() => []);
    const list = Array.isArray(mine) ? mine : [];
    setMyListings(list);
    return list;
  }, []);

  const refreshMyVehicles = useCallback(async () => {
    const list = await authApi.listMyVehicles().catch(() => []);
    const safeList = Array.isArray(list) ? list : [];
    setMyVehicles(safeList);
    return safeList;
  }, []);

  const refreshWorkspace = useCallback(
    async (knownUser = undefined) => {
      try {
        const snapshot = await loadWorkspaceSnapshot(knownUser);
        applySnapshot(snapshot);
      } finally {
        setLoadingSession(false);
      }
    },
    [applySnapshot],
  );

  useEffect(() => {
    let active = true;
    loadWorkspaceSnapshot()
      .then((snapshot) => {
        if (active) applySnapshot(snapshot);
      })
      .finally(() => {
        if (active) setLoadingSession(false);
      });
    return () => {
      active = false;
    };
  }, [applySnapshot]);

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => null);
    setUser(null);
    setMyCapabilities(EMPTY_CAPABILITIES);
    setMyListings([]);
    setMyVehicles([]);
  }, []);

  const value = useMemo(
    () => ({
      user,
      setUser,
      myCapabilities,
      setMyCapabilities,
      myListings,
      myVehicles,
      setMyVehicles,
      loadingSession,
      refreshMyListings,
      refreshMyVehicles,
      refreshWorkspace,
      logout,
    }),
    [
      user,
      myCapabilities,
      myListings,
      myVehicles,
      loadingSession,
      refreshMyListings,
      refreshMyVehicles,
      refreshWorkspace,
      logout,
    ],
  );

  return <WorkspaceContext value={value}>{children}</WorkspaceContext>;
}
