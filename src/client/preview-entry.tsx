import React from "react";
import { createRoot } from "react-dom/client";
import { StarMapErrorBoundary } from "./ErrorBoundary.js";
import { StarMapApp } from "./StarMapApp.js";
import { STARMAP_CSS } from "./styles.js";

const style = document.createElement("style");
style.textContent = STARMAP_CSS;
document.head.append(style);

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <StarMapErrorBoundary>
      <StarMapApp />
    </StarMapErrorBoundary>,
  );
}
