import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import ReferenceDataProvider from "./state/ReferenceDataProvider.jsx";
import WorkspaceProvider from "./state/WorkspaceProvider.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ReferenceDataProvider>
      <WorkspaceProvider>
        <App />
      </WorkspaceProvider>
    </ReferenceDataProvider>
  </StrictMode>,
);
