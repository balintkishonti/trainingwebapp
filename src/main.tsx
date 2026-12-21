import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import { RepositoriesProvider } from "./hooks";
import { LanguageProvider } from "./i18n";
import "./index.css";

// Ensure the dark theme is applied by default (Requirement 1.1).
document.documentElement.classList.add("dark");

// Register the service worker for offline/PWA support (Requirements 1.2, 1.3).
registerSW({ immediate: true });

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Root element #root not found");
}

createRoot(rootElement).render(
  <StrictMode>
    <LanguageProvider>
      <RepositoriesProvider>
        <App />
      </RepositoriesProvider>
    </LanguageProvider>
  </StrictMode>,
);
