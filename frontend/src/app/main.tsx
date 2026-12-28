import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@app/styles/tokens.css";
import "@app/styles/globals.css";
import "@app/styles/pages.css";
import { App } from "./App";

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Root element #root not found");
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
