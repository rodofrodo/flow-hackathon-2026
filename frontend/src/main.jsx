import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import CatalogProvider from "./state/CatalogProvider.jsx";
import WorkspaceProvider from "./state/WorkspaceProvider.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <CatalogProvider>
      <WorkspaceProvider>
        <App />
      </WorkspaceProvider>
    </CatalogProvider>
  </StrictMode>,
);
