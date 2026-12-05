import { useCallback, useEffect, useMemo, useState } from "react";
import { authApi, listingsApi, matchesApi, skillsApi } from "../services/api/index.js";
import { WorkspaceContext } from "./workspaceContext.js";

async function fetchWorkspaceSnapshot() {
  const [meResult, feedResult] = await Promise.allSettled([
    authApi.getMe(),
    listingsApi.getFeed(),
  ]);

  const currentUser = meResult.status === "fulfilled" ? meResult.value : null;
  const listings =
    feedResult.status === "fulfilled" && Array.isArray(feedResult.value) ? feedResult.value : [];
  const feedError =
    feedResult.status === "rejected"
      ? feedResult.reason?.message || "Nie udało się pobrać listy ogłoszeń."
      : "";

  if (!currentUser) {
    return {
      user: null,
      listings,
      feedError,
      matches: [],
      userSkills: [],
      myListings: [],
      incomingMatches: [],
    };
  }

  const [myMatches, mySkills, ownListings, receivedMatches] = await Promise.all([
    matchesApi.listMatches().catch(() => []),
    skillsApi.getMySkills().catch(() => []),
    listingsApi.getMyListings().catch(() => []),
    matchesApi.listIncomingMatches().catch(() => []),
  ]);

  return {
    user: currentUser,
    listings,
    feedError,
    matches: Array.isArray(myMatches) ? myMatches : [],
    userSkills: Array.isArray(mySkills) ? mySkills : [],
    myListings: Array.isArray(ownListings) ? ownListings : [],
    incomingMatches: Array.isArray(receivedMatches) ? receivedMatches : [],
  };
}

export default function WorkspaceProvider({ children }) {
  const [user, setUser] = useState(null);
  const [userSkills, setUserSkills] = useState([]);
  const [listings, setListings] = useState([]);
  const [myListings, setMyListings] = useState([]);
  const [matches, setMatches] = useState([]);
  const [incomingMatches, setIncomingMatches] = useState([]);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [feedError, setFeedError] = useState("");

  const applySnapshot = useCallback((snapshot) => {
    setUser(snapshot.user);
    setListings(snapshot.listings);
    setFeedError(snapshot.feedError);
    setMatches(snapshot.matches);
    setUserSkills(snapshot.userSkills);
    setMyListings(snapshot.myListings);
    setIncomingMatches(snapshot.incomingMatches);
  }, []);

  const refreshWorkspace = useCallback(async () => {
    try {
      const snapshot = await fetchWorkspaceSnapshot();
      applySnapshot(snapshot);
    } finally {
      setLoadingFeed(false);
    }
  }, [applySnapshot]);

  useEffect(() => {
    let active = true;
    fetchWorkspaceSnapshot()
      .then((snapshot) => {
        if (active) applySnapshot(snapshot);
      })
      .finally(() => {
        if (active) setLoadingFeed(false);
      });
    return () => {
      active = false;
    };
  }, [applySnapshot]);

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => null);
    setUser(null);
    setMatches([]);
    setUserSkills([]);
    setMyListings([]);
    setIncomingMatches([]);
    await refreshWorkspace();
  }, [refreshWorkspace]);

  const activeSkills = useMemo(
    () => userSkills.filter((skill) => skill.is_active !== false),
    [userSkills],
  );

  const incomingPendingCount = useMemo(
    () => incomingMatches.filter((m) => m.status === "PENDING").length,
    [incomingMatches],
  );

  const acceptedSentCount = useMemo(
    () => matches.filter((m) => m.status === "ACCEPTED").length,
    [matches],
  );

  const value = useMemo(
    () => ({
      user,
      setUser,
      userSkills,
      activeSkills,
      listings,
      myListings,
      matches,
      incomingMatches,
      incomingPendingCount,
      acceptedSentCount,
      loadingFeed,
      feedError,
      refreshWorkspace,
      logout,
    }),
    [
      user,
      userSkills,
      activeSkills,
      listings,
      myListings,
      matches,
      incomingMatches,
      incomingPendingCount,
      acceptedSentCount,
      loadingFeed,
      feedError,
      refreshWorkspace,
      logout,
    ],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
