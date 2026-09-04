import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { AuthProvider } from "./auth-context";
import { ChatProvider } from "./chat-context";
import { applyTheme, getStoredTheme } from "./theme";
import "./index.css";
import "./styles.css";

// Vor dem ersten Render anwenden (nicht erst in einem useEffect irgendwo in der
// Komponenten-Baumstruktur) - sonst blitzt beim Laden kurz das falsche Farbschema auf.
applyTheme(getStoredTheme());

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ChatProvider>
          <App />
        </ChatProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
