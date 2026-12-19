import { useCallback, useEffect, useState } from "react";
import Landing from "./components/Landing";
import Workspace from "./workspace/Workspace";
import type { WorkspaceTab } from "./components/DashboardPreview";

type Route = { name: "landing" } | { name: "workspace"; tab: WorkspaceTab };

function parseHash(): Route {
  const h = window.location.hash;
  if (h.startsWith("#/workspace")) {
    const tabParam = new URLSearchParams(h.split("?")[1] ?? "").get("tab");
    const valid: WorkspaceTab[] = ["overview", "evidence", "plans", "runs", "sources", "settings"];
    return { name: "workspace", tab: valid.includes(tabParam as WorkspaceTab) ? (tabParam as WorkspaceTab) : "overview" };
  }
  return { name: "landing" };
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseHash());

  useEffect(() => {
    const fn = () => setRoute(parseHash());
    window.addEventListener("hashchange", fn);
    return () => window.removeEventListener("hashchange", fn);
  }, []);

  const openWorkspace = useCallback((tab: WorkspaceTab = "overview") => {
    window.location.hash = `/workspace?tab=${tab}`;
    setRoute({ name: "workspace", tab });
    window.scrollTo({ top: 0 });
  }, []);

  const exitWorkspace = useCallback(() => {
    window.location.hash = "/";
    setRoute({ name: "landing" });
  }, []);

  if (route.name === "workspace") {
    return <Workspace key={route.tab} initialTab={route.tab} onExit={exitWorkspace} />;
  }
  return <Landing onOpenWorkspace={openWorkspace} />;
}
