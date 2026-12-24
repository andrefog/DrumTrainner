import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { mountLearnDebug } from "./learn/debug";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.DEV) mountLearnDebug();
