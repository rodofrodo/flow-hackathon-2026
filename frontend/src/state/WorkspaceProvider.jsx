import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getProposalFingerprint,
  isProposalUnread,
  loadSeenProposalsMap,
  saveSeenProposalsMap,
} from "../features/proposals/proposalNotifications.js";
import { authApi, listingsApi, proposalsApi } from "../services/api/index.js";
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
  const [caps, mine, vehicles, incoming, sent] = await Promise.all([
    authApi.getMyCapabilities().catch(() => EMPTY_CAPABILITIES),
    listingsApi.getMyListings().catch(() => []),
    authApi.listMyVehicles().catch(() => []),
    proposalsApi.getIncomingProposals().catch(() => []),
    proposalsApi.getSentProposals().catch(() => []),
  ]);
  return {
    myCapabilities: { ...EMPTY_CAPABILITIES, ...(caps || {}) },
    myListings: Array.isArray(mine) ? mine : [],
    myVehicles: Array.isArray(vehicles) ? vehicles : [],
    incomingProposals: Array.isArray(incoming) ? incoming : [],
    sentProposals: Array.isArray(sent) ? sent : [],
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
        incomingProposals: [],
        sentProposals: [],
      };
    }
    const extra = await fetchUserData();
    return {
      currentUser,
      myCapabilities: extra.myCapabilities,
      myListings: extra.myListings,
      myVehicles: extra.myVehicles,
      incomingProposals: extra.incomingProposals,
      sentProposals: extra.sentProposals,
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
  const [incomingProposals, setIncomingProposals] = useState([]);
  const [sentProposals, setSentProposals] = useState([]);
  const [proposalsLoading, setProposalsLoading] = useState(false);
  const [seenProposalsMap, setSeenProposalsMap] = useState({});
  const [loadingSession, setLoadingSession] = useState(true);

  const applySnapshot = useCallback((snapshot) => {
    setUser(snapshot.currentUser);
    setMyCapabilities(snapshot.myCapabilities);
    setMyListings(snapshot.myListings);
    setMyVehicles(snapshot.myVehicles || []);
    setIncomingProposals(snapshot.incomingProposals || []);
    setSentProposals(snapshot.sentProposals || []);
    setSeenProposalsMap(
      snapshot.currentUser?.id ? loadSeenProposalsMap(snapshot.currentUser.id) : {},
    );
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

  const refreshProposals = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setProposalsLoading(true);
    }
    try {
      const [incData, sentData] = await Promise.all([
        proposalsApi.getIncomingProposals(),
        proposalsApi.getSentProposals(),
      ]);
      const nextInc = Array.isArray(incData) ? incData : [];
      const nextSent = Array.isArray(sentData) ? sentData : [];
      setIncomingProposals(nextInc);
      setSentProposals(nextSent);
      return { incoming: nextInc, sent: nextSent, error: "" };
    } catch (err) {
      return {
        incoming: [],
        sent: [],
        error: err.message || "Nie udało się pobrać propozycji wymiany.",
      };
    } finally {
      if (!silent) {
        setProposalsLoading(false);
      }
    }
  }, []);

  const markProposalSeen = useCallback(
    (proposal) => {
      const uid = user?.id;
      if (!uid || !proposal?.id) return;
      const fp = getProposalFingerprint(proposal);
      setSeenProposalsMap((prev) => {
        const key = String(proposal.id);
        if (prev[key] === fp) return prev;
        const next = { ...prev, [key]: fp };
        saveSeenProposalsMap(uid, next);
        return next;
      });
    },
    [user?.id],
  );

  const updateProposalInStore = useCallback(
    (updated) => {
      if (!updated?.id) return;
      setIncomingProposals((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setSentProposals((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      markProposalSeen(updated);
    },
    [markProposalSeen],
  );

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

  useEffect(() => {
    if (!user?.id) return undefined;

    function syncIfVisible() {
      if (document.visibilityState === "visible") {
        refreshProposals({ silent: true });
      }
    }

    const timerId = window.setInterval(syncIfVisible, 20000);
    window.addEventListener("focus", syncIfVisible);
    document.addEventListener("visibilitychange", syncIfVisible);
    return () => {
      window.clearInterval(timerId);
      window.removeEventListener("focus", syncIfVisible);
      document.removeEventListener("visibilitychange", syncIfVisible);
    };
  }, [user?.id, refreshProposals]);

  const { unreadProposalIds, unreadIncomingCount, unreadSentCount, unreadProposalsCount } =
    useMemo(() => {
      const ids = new Set();
      let incCount = 0;
      let sentCount = 0;
      const uid = user?.id;
      if (uid) {
        for (const p of incomingProposals) {
          if (isProposalUnread(p, uid, seenProposalsMap)) {
            ids.add(p.id);
            incCount += 1;
          }
        }
        for (const p of sentProposals) {
          if (isProposalUnread(p, uid, seenProposalsMap)) {
            ids.add(p.id);
            sentCount += 1;
          }
        }
      }
      return {
        unreadProposalIds: ids,
        unreadIncomingCount: incCount,
        unreadSentCount: sentCount,
        unreadProposalsCount: ids.size,
      };
    }, [user?.id, incomingProposals, sentProposals, seenProposalsMap]);

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => null);
    setUser(null);
    setMyCapabilities(EMPTY_CAPABILITIES);
    setMyListings([]);
    setMyVehicles([]);
    setIncomingProposals([]);
    setSentProposals([]);
    setSeenProposalsMap({});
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
      incomingProposals,
      sentProposals,
      proposalsLoading,
      unreadProposalIds,
      unreadIncomingCount,
      unreadSentCount,
      unreadProposalsCount,
      loadingSession,
      refreshMyListings,
      refreshMyVehicles,
      refreshProposals,
      markProposalSeen,
      updateProposalInStore,
      refreshWorkspace,
      logout,
    }),
    [
      user,
      myCapabilities,
      myListings,
      myVehicles,
      incomingProposals,
      sentProposals,
      proposalsLoading,
      unreadProposalIds,
      unreadIncomingCount,
      unreadSentCount,
      unreadProposalsCount,
      loadingSession,
      refreshMyListings,
      refreshMyVehicles,
      refreshProposals,
      markProposalSeen,
      updateProposalInStore,
      refreshWorkspace,
      logout,
    ],
  );

  return <WorkspaceContext value={value}>{children}</WorkspaceContext>;
}
