import { observeDiagnostics } from "./lib/diagnostics";
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./styles/premium.css";
import "./styles/tokens.css";
import "./components/Sunset.css";
import "./styles/global.css";
import "./styles/studio-night.css";
import "./styles/studio-art.css";
import "./styles/workspaces.css";
import "./styles/typography.css";

observeDiagnostics();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);

