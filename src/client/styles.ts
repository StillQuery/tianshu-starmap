export const STARMAP_CSS = `
.sm-root {
  /* Default: DSH Dark Charcoal Palette (zero neon cyan, zero garish orange!) */
  --sm-bg-shell: #18181b;
  --sm-bg-surface: #1e1f24;
  --sm-bg-elevated: #25262d;
  --sm-bg-subtle: rgba(255, 255, 255, 0.05);
  --sm-bg-hover: rgba(255, 255, 255, 0.09);
  --sm-border: rgba(255, 255, 255, 0.09);
  --sm-border-strong: rgba(255, 255, 255, 0.18);
  --sm-text: #f3f4f6;
  --sm-text-muted: #a1a1aa;
  --sm-text-dim: #71717a;

  /* Brand & Semantic Accents (DeepSeek Indigo-Blue + Champagne Astronomical Gold) */
  --sm-accent: #4d6bfe;
  --sm-accent-hover: #607bff;
  --sm-accent-soft: rgba(77, 107, 254, 0.15);
  --sm-accent-border: rgba(77, 107, 254, 0.45);
  --sm-cyan: #7cc4ff;
  --sm-amber: #e5bf6a;
  --sm-gold: #e5bf6a;
  --sm-green: #22c55e;
  --sm-danger: #f87171;

  /* Floating Dark-Glass Tokens (for overlays floating on top of the deep-space canvas) */
  --sm-glass-bg: rgba(22, 23, 29, 0.84);
  --sm-glass-bg-solid: rgba(24, 25, 31, 0.95);
  --sm-glass-border: rgba(255, 255, 255, 0.11);
  --sm-glass-text: #f3f4f6;
  --sm-glass-muted: #a1a1aa;
  --sm-glass-dim: #71717a;

  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  color: var(--sm-text);
  background: var(--sm-bg-shell);
  color-scheme: dark;
  font-family: inherit;
  -webkit-font-smoothing: subpixel-antialiased;
  text-rendering: optimizeLegibility;
}

/* DSH Light Mode — Clean Native Neutral Paper Chrome + Embedded Deep-Space Observatory Canvas */
.sm-root[data-theme="light"] {
  --sm-bg-shell: #f6f7f9;
  --sm-bg-surface: #ffffff;
  --sm-bg-elevated: #ffffff;
  --sm-bg-subtle: rgba(15, 23, 42, 0.045);
  --sm-bg-hover: rgba(15, 23, 42, 0.08);
  --sm-border: #e5e7eb;
  --sm-border-strong: #d1d5db;
  --sm-text: #18181b;
  --sm-text-muted: #52525b;
  --sm-text-dim: #71717a;
  --sm-cyan: #3b59f5;
  --sm-amber: #b45309;
  --sm-gold: #b45309;
  --sm-green: #15803d;
  --sm-danger: #dc2626;
  --sm-accent-soft: rgba(77, 107, 254, 0.1);
  --sm-accent-border: rgba(77, 107, 254, 0.35);
  color-scheme: light;
}

.sm-root * {
  box-sizing: border-box;
  scrollbar-width: thin;
  scrollbar-color: rgba(148, 163, 184, 0.3) transparent;
}

.sm-root *::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.sm-root *::-webkit-scrollbar-track {
  background: transparent;
}

.sm-root *::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.28);
  border-radius: 999px;
}

.sm-root *::-webkit-scrollbar-thumb:hover {
  background: rgba(148, 163, 184, 0.5);
}

.sm-root *::-webkit-scrollbar-corner {
  background: transparent;
}

/* Single Clean 46px Top Cockpit Bar */
.sm-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 46px;
  padding: 0 14px;
  gap: 10px;
  border-bottom: 1px solid var(--sm-border);
  background: var(--sm-bg-surface);
  flex: none;
  z-index: 20;
}

.sm-top-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.sm-top-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
}

.sm-brand {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 4px 6px;
  margin-left: -6px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  font-weight: 600;
  font-size: 13px;
  color: var(--sm-text);
  white-space: nowrap;
  cursor: default;
  transition: background 0.14s;
}

.sm-brand.is-clickable {
  cursor: pointer;
}

.sm-brand.is-clickable:hover {
  background: var(--sm-bg-hover);
}

.sm-sym {
  font-size: 12px;
  color: var(--sm-text-muted);
  line-height: 1;
}

.sm-brand-dot {
  width: 7px;
  height: 7px;
  border-radius: 2px;
  background: var(--sm-accent);
  box-shadow: 0 0 8px rgba(77, 107, 254, 0.45);
  transform: rotate(45deg);
}

.sm-input {
  flex: 1;
  min-width: 0;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--sm-border);
  border-radius: 6px;
  color: var(--sm-text);
  background: var(--sm-bg-subtle);
  font-size: 12.5px;
  outline: none;
}

.sm-input:focus {
  border-color: var(--sm-accent);
  box-shadow: 0 0 0 2px var(--sm-accent-soft);
}

/* Unified Button System */
.sm-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border: 1px solid var(--sm-border);
  border-radius: 6px;
  color: var(--sm-text);
  background: var(--sm-bg-subtle);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background 0.14s, border-color 0.14s, color 0.14s, box-shadow 0.14s;
}

.sm-btn:hover:not(:disabled) {
  border-color: var(--sm-border-strong);
  background: var(--sm-bg-hover);
}

.sm-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.sm-btn-primary {
  border-color: var(--sm-accent);
  color: #ffffff;
  background: var(--sm-accent);
  font-weight: 500;
}

.sm-btn-primary:hover:not(:disabled) {
  border-color: var(--sm-accent-hover);
  background: var(--sm-accent-hover);
  box-shadow: 0 4px 14px rgba(77, 107, 254, 0.32);
}

.sm-btn-magic {
  border-color: var(--sm-accent-border);
  color: var(--sm-text);
  background: var(--sm-accent-soft);
}

.sm-btn-magic:hover:not(:disabled) {
  border-color: var(--sm-accent);
  background: rgba(77, 107, 254, 0.22);
}

.sm-btn-active {
  border-color: var(--sm-accent);
  color: var(--sm-accent);
  background: var(--sm-accent-soft);
}

.sm-btn-lg {
  height: 38px;
  padding: 0 22px;
  font-size: 13px;
  border-radius: 8px;
}

.sm-btn-xs {
  height: 24px;
  padding: 0 8px;
  font-size: 11px;
  border-radius: 5px;
}

.sm-folder-trigger {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 30px;
  max-width: 240px;
  padding: 0 10px;
  border: 1px solid var(--sm-border);
  border-radius: 6px;
  color: var(--sm-text);
  background: var(--sm-bg-subtle);
  font-size: 12px;
  cursor: pointer;
}

.sm-folder-trigger:hover:not(:disabled) {
  background: var(--sm-bg-hover);
  border-color: var(--sm-border-strong);
}

.sm-folder-trigger b {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.sm-folder-caret {
  color: var(--sm-text-dim);
  font-size: 11px;
}

.sm-top-crumbs {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  padding-left: 8px;
  border-left: 1px solid var(--sm-border);
}

.sm-top-count {
  font-size: 11px;
  color: var(--sm-text-dim);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  white-space: nowrap;
  margin-left: 4px;
}

.sm-back-btn {
  height: 26px;
  padding: 0 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  border: 1px solid var(--sm-accent-border);
  border-radius: 6px;
  background: var(--sm-accent-soft);
  color: var(--sm-text);
  font-size: 11.5px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  flex: none;
  transition: background 0.14s, border-color 0.14s, color 0.14s;
}

.sm-back-btn:hover {
  border-color: var(--sm-accent);
  background: rgba(77, 107, 254, 0.24);
  color: var(--sm-text);
}

.sm-icon-btn {
  width: 24px;
  height: 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--sm-border);
  border-radius: 5px;
  background: var(--sm-bg-subtle);
  color: var(--sm-text-muted);
  font-size: 12px;
  cursor: pointer;
  flex: none;
}

.sm-icon-btn:hover {
  border-color: var(--sm-border-strong);
  color: var(--sm-text);
  background: var(--sm-bg-hover);
}

.sm-scope-crumbs {
  display: flex;
  align-items: center;
  gap: 2px;
  min-width: 0;
  overflow: hidden;
}

.sm-scope-crumb-btn {
  max-width: 148px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  border: 0;
  background: transparent;
  color: var(--sm-text-muted);
  font-size: 12px;
  padding: 3px 6px;
  border-radius: 5px;
  cursor: pointer;
  flex-shrink: 1;
}

.sm-scope-crumb-btn:hover {
  color: var(--sm-text);
  background: var(--sm-bg-hover);
}

.sm-scope-crumb-btn.is-current {
  color: var(--sm-text);
  font-weight: 600;
  flex-shrink: 0;
  max-width: 185px;
}

.sm-crumb-sep {
  color: var(--sm-text-dim);
  font-size: 11px;
}

.sm-top-focus-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 30px;
  padding: 0 6px 0 10px;
  border: 1px solid rgba(229, 191, 106, 0.45);
  border-radius: 6px;
  background: rgba(229, 191, 106, 0.11);
  min-width: 0;
}

.sm-focus-tag {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--sm-amber);
  white-space: nowrap;
}

.sm-focus-name {
  font-size: 12px;
  font-weight: 600;
  color: var(--sm-text);
  max-width: 190px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-mini-seg {
  display: inline-flex;
  border: 1px solid var(--sm-border);
  border-radius: 4px;
  overflow: hidden;
}

.sm-mini-seg button {
  height: 20px;
  padding: 0 7px;
  border: 0;
  background: transparent;
  color: var(--sm-text-muted);
  font-size: 10.5px;
  cursor: pointer;
}

.sm-mini-seg button.is-on {
  background: var(--sm-accent);
  color: #ffffff;
  font-weight: 600;
}

.sm-btn-ignored {
  border-color: rgba(248, 113, 113, 0.45);
  color: var(--sm-danger);
  background: rgba(248, 113, 113, 0.1);
}

.sm-btn-ignored:hover:not(:disabled) {
  border-color: rgba(248, 113, 113, 0.7);
  background: rgba(248, 113, 113, 0.16);
}

.sm-dir-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.sm-dir-row .sm-hud-link {
  flex: 1;
  min-width: 0;
}

.sm-dir-row.is-ignored .sm-hud-link span {
  opacity: 0.65;
  text-decoration: line-through;
}

.sm-dir-ignored-tag {
  flex: none;
  font-style: normal;
  font-size: 10.5px;
  font-weight: 500;
  padding: 1px 6px;
  border-radius: 4px;
  border: 1px solid rgba(248, 113, 113, 0.45);
  background: rgba(220, 38, 38, 0.16);
  color: var(--sm-danger);
}

.sm-ctx-menu {
  position: fixed;
  z-index: 60;
  min-width: 210px;
  max-width: 260px;
  padding: 5px;
  border: 1px solid var(--sm-border-strong);
  border-radius: 9px;
  background: var(--sm-bg-elevated);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.42);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sm-ctx-head {
  padding: 6px 9px 7px;
  margin-bottom: 3px;
  border-bottom: 1px solid var(--sm-border);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--sm-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-ctx-item {
  display: flex;
  align-items: center;
  width: 100%;
  padding: 7px 9px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--sm-text);
  font-size: 12px;
  text-align: left;
  cursor: pointer;
  transition: background 0.12s, color 0.12s;
}

.sm-ctx-item:hover:not(:disabled) {
  background: var(--sm-bg-hover);
}

.sm-ctx-item:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.sm-ctx-item.is-danger {
  color: var(--sm-danger);
}

.sm-ctx-item.is-danger:hover:not(:disabled) {
  background: rgba(248, 113, 113, 0.14);
}

.sm-ctx-item.is-restore {
  color: var(--sm-green);
}

.sm-ctx-item.is-restore:hover:not(:disabled) {
  background: rgba(34, 197, 94, 0.14);
}

.sm-plan-ignored-note {
  font-size: 11.5px;
  color: var(--sm-danger);
}

/* Dual Star-Map Mode Switcher (Physical vs AI Galaxy) */
.sm-mode-switch {
  display: inline-flex;
  align-items: center;
  padding: 2px;
  border: 1px solid var(--sm-border);
  border-radius: 7px;
  background: var(--sm-bg-subtle);
  flex: none;
}

.sm-mode-switch button {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 10px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--sm-text-muted);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.14s, color 0.14s;
}

.sm-mode-switch button:hover {
  color: var(--sm-text);
}

.sm-mode-switch button.is-on {
  background: var(--sm-bg-elevated);
  color: var(--sm-text);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.16);
}

.sm-mode-switch button.is-on.is-ai {
  background: var(--sm-accent-soft);
  color: var(--sm-accent);
}

.sm-mode-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--sm-amber);
  box-shadow: 0 0 6px rgba(229, 191, 106, 0.7);
}

.sm-scope-select {
  height: 24px;
  padding: 0 6px;
  border: 1px solid var(--sm-border);
  border-radius: 5px;
  background: var(--sm-bg-subtle);
  color: var(--sm-text);
  font-size: 11.5px;
}

/* Pre-flight Plan Modal & 3-Stage Build Progress */
.sm-plan-modal {
  width: min(520px, 92vw);
}

.sm-plan-body {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.sm-plan-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.sm-plan-stat {
  padding: 10px 12px;
  border: 1px solid var(--sm-border);
  border-radius: 8px;
  background: var(--sm-bg-subtle);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.sm-plan-stat span {
  font-size: 11px;
  color: var(--sm-text-dim);
}

.sm-plan-stat b {
  font-size: 18px;
  font-weight: 600;
  color: var(--sm-text);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}

.sm-plan-stat small {
  font-size: 11px;
  color: var(--sm-text-muted);
}

.sm-plan-tier {
  padding: 11px 13px;
  border-radius: 8px;
  border: 1px solid var(--sm-border);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sm-plan-tier b {
  font-size: 12.5px;
  font-weight: 600;
}

.sm-plan-tier p {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--sm-text-muted);
}

.sm-plan-tier.is-green {
  border-color: rgba(52, 211, 153, 0.38);
  background: rgba(52, 211, 153, 0.08);
}

.sm-plan-tier.is-green b {
  color: var(--sm-green);
}

.sm-plan-tier.is-yellow {
  border-color: rgba(229, 191, 106, 0.48);
  background: rgba(229, 191, 106, 0.1);
}

.sm-plan-tier.is-yellow b {
  color: var(--sm-amber);
}

.sm-plan-tier.is-red {
  border-color: rgba(248, 113, 113, 0.45);
  background: rgba(248, 113, 113, 0.1);
}

.sm-plan-tier.is-red b {
  color: var(--sm-danger);
}

.sm-plan-model-row {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12px;
  color: var(--sm-text-muted);
}

.sm-plan-model-row b {
  color: var(--sm-text);
  font-weight: 500;
}

.sm-plan-model-row small {
  font-size: 11px;
  color: var(--sm-text-dim);
}

.sm-btn-warn {
  border-color: rgba(229, 191, 106, 0.65);
  background: #d99b26;
  color: #111216;
  font-weight: 600;
}

.sm-btn-warn:hover:not(:disabled) {
  background: #e5ad3b;
}

.sm-ai-build-card {
  width: min(560px, 92vw);
}

.sm-ai-steps {
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 6px;
  margin: 2px 0 4px;
}

.sm-ai-steps span {
  font-size: 11px;
  color: var(--sm-text-dim);
  padding: 2px 9px;
  border-radius: 99px;
  border: 1px solid var(--sm-border);
  white-space: nowrap;
  flex: none;
}

.sm-ai-steps span.is-cur {
  border-color: var(--sm-accent);
  background: var(--sm-accent-soft);
  color: var(--sm-accent);
  font-weight: 600;
}

.sm-ai-steps span.is-done {
  border-color: rgba(52, 211, 153, 0.4);
  color: var(--sm-green);
}

/* Topbar View & Model Popover */
.sm-split-btn {
  display: inline-flex;
  align-items: center;
}

.sm-split-main {
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
  padding-right: 9px;
}

.sm-split-caret {
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
  border-left: 1px solid rgba(255, 255, 255, 0.24);
  padding: 0 7px;
  font-size: 11px;
}

.sm-status-trigger {
  gap: 7px;
  max-width: 240px;
}

.sm-status-trigger > span:nth-child(2) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--sm-text-dim);
  flex: none;
}

.sm-status-dot.is-online {
  background: var(--sm-green);
  box-shadow: 0 0 6px rgba(52, 211, 153, 0.55);
}

.sm-model-popover {
  width: 276px;
  padding: 10px;
  gap: 8px;
}

.sm-model-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 2px;
}

.sm-model-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 290px;
  overflow-y: auto;
}

.sm-model-item {
  width: 100%;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 7px 8px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--sm-text);
  text-align: left;
  cursor: pointer;
  transition: background 0.12s, border-color 0.12s;
}

.sm-model-item:hover {
  background: var(--sm-bg-hover);
}

.sm-model-item.is-on {
  border-color: var(--sm-accent-border);
  background: var(--sm-accent-soft);
}

.sm-model-check {
  width: 14px;
  flex: none;
  font-size: 12px;
  font-weight: 600;
  color: var(--sm-accent);
  line-height: 1.3;
}

.sm-model-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.sm-model-body b {
  font-size: 12px;
  font-weight: 500;
  color: var(--sm-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-model-body small {
  font-size: 11px;
  color: var(--sm-text-dim);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-model-empty {
  padding: 12px 8px;
  font-size: 12px;
  color: var(--sm-text-dim);
  text-align: center;
}

.sm-popover-anchor {
  position: relative;
}

.sm-popover {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  width: 248px;
  padding: 12px;
  border: 1px solid var(--sm-border);
  border-radius: 10px;
  background: var(--sm-bg-elevated);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.28);
  display: flex;
  flex-direction: column;
  gap: 12px;
  z-index: 50;
}

.sm-pop-sec {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.sm-pop-title {
  font-size: 11px;
  font-weight: 600;
  color: var(--sm-text-dim);
}

.sm-pop-check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--sm-text);
  cursor: pointer;
  user-select: none;
}

.sm-pop-check input {
  accent-color: var(--sm-accent);
}

.sm-pop-foot {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-top: 9px;
  border-top: 1px solid var(--sm-border);
  font-size: 11px;
  color: var(--sm-text-dim);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}

.sm-pop-foot i,
.sm-status-text i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--sm-text-dim);
  flex: none;
}

.sm-pop-foot i.is-online,
.sm-status-text i.is-online {
  background: var(--sm-green);
  box-shadow: 0 0 6px rgba(34, 197, 94, 0.6);
}

.sm-status-text {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--sm-text-dim);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  white-space: nowrap;
}

.sm-hud-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.sm-hud-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 8px;
  border: 1px solid var(--sm-border);
  border-radius: 5px;
  background: transparent;
  color: var(--sm-text-dim);
  font-size: 11px;
  cursor: pointer;
}

.sm-hud-chip.is-on {
  color: var(--sm-text);
  border-color: var(--sm-border-strong);
  background: var(--sm-bg-subtle);
}

.sm-hud-chip i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

/* Main Stage & Embedded Deep-Space Observatory Viewport */
.sm-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  overflow: hidden;
  background: var(--sm-bg-shell);
}

/* When Light Mode uses the optional Dark Space canvas, give it a refined 8px observatory frame */
.sm-root[data-theme="light"][data-canvas-theme="dark"]:not(.is-zen) .sm-stage {
  padding: 8px;
  gap: 8px;
}

.sm-canvas-area {
  position: relative;
  flex: 1;
  min-width: 0;
  height: 100%;
  overflow: hidden;
  background: #08090e;
}

.sm-root[data-canvas-theme="light"] .sm-canvas-area {
  background: #f3f6fb;
}

.sm-root[data-theme="light"][data-canvas-theme="dark"]:not(.is-zen) .sm-canvas-area {
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  box-shadow: 0 6px 24px rgba(15, 23, 42, 0.08);
}

.sm-canvas-wrap {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.sm-canvas {
  display: block;
  width: 100%;
  height: 100%;
  cursor: grab;
}

.sm-canvas:active {
  cursor: grabbing;
}

.sm-canvas[data-mode="select"] {
  cursor: crosshair;
}

/* Floating Overlays INSIDE the Deep-Space Canvas (always sleek dark obsidian glass!) */
.sm-nav {
  position: absolute;
  top: 14px;
  left: 14px;
  width: 248px;
  max-height: calc(100% - 88px);
  display: flex;
  flex-direction: column;
  border: 1px solid var(--sm-glass-border);
  border-radius: 10px;
  background: var(--sm-glass-bg);
  backdrop-filter: blur(16px);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.45);
  color: var(--sm-glass-text);
  overflow: hidden;
  z-index: 12;
}

.sm-nav-tabs {
  display: flex;
  align-items: stretch;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.02);
}

.sm-nav-tab {
  flex: 1;
  height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--sm-glass-muted);
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}

.sm-nav-tab em {
  font-style: normal;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  opacity: 0.78;
}

.sm-nav-tab:hover {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.05);
}

.sm-nav-tab.is-on {
  color: #8cb4ff;
  border-bottom-color: #4d6bfe;
  font-weight: 600;
}

.sm-nav-tab.is-on.is-core {
  color: #e8c678;
  border-bottom-color: #e8c678;
}

.sm-nav-collapse {
  width: 28px;
  border: 0;
  border-left: 1px solid rgba(255, 255, 255, 0.08);
  background: transparent;
  color: var(--sm-glass-dim);
  font-size: 15px;
  cursor: pointer;
}

.sm-nav-collapse:hover {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.06);
}

.sm-nav-search {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 9px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.02);
}

.sm-nav-search-icon {
  font-size: 13px;
  color: var(--sm-glass-dim);
  line-height: 1;
  flex: none;
}

.sm-nav-search input {
  flex: 1;
  min-width: 0;
  height: 24px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--sm-glass-text);
  font-size: 12px;
  outline: none;
}

.sm-nav-search input::placeholder {
  color: var(--sm-glass-dim);
}

.sm-nav-search-clear {
  border: 0;
  background: transparent;
  color: var(--sm-glass-dim);
  font-size: 11px;
  cursor: pointer;
  padding: 2px 4px;
}

.sm-nav-search-clear:hover {
  color: var(--sm-glass-text);
}

.sm-kbd {
  flex: none;
  padding: 1px 5px;
  border: 1px solid rgba(148, 163, 184, 0.25);
  border-radius: 4px;
  background: rgba(148, 163, 184, 0.08);
  color: var(--sm-glass-dim);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10.5px;
  line-height: 1.4;
}

.sm-nav-scope-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0 2px 4px;
  font-size: 11px;
  color: var(--sm-glass-muted);
}

.sm-nav-body {
  flex: 1;
  min-height: 0;
  padding: 9px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sm-nav-foot {
  flex: none;
  padding: 8px 9px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.02);
}

.sm-root[data-canvas-theme="light"] .sm-nav-foot {
  border-top-color: #e5e7eb;
  background: rgba(248, 250, 252, 0.78);
}

.sm-nav .sm-btn:not(.sm-btn-primary) {
  color: var(--sm-glass-text);
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(255, 255, 255, 0.12);
}

.sm-nav .sm-btn:not(.sm-btn-primary):hover {
  background: rgba(255, 255, 255, 0.12);
}

.sm-hud-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sm-nav-item {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  width: 100%;
  padding: 7px 8px;
  border: 1px solid rgba(255, 255, 255, 0.07);
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.03);
  color: var(--sm-glass-text);
  cursor: pointer;
  text-align: left;
  transition: background 0.12s, border-color 0.12s;
}

.sm-nav-item:hover,
.sm-nav-item.is-active {
  border-color: rgba(232, 198, 120, 0.48);
  background: rgba(232, 198, 120, 0.1);
}

.sm-nav-star {
  color: #e8c678;
  font-size: 11px;
  line-height: 1.45;
  flex: none;
}

.sm-nav-item-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sm-nav-item-text b {
  font-size: 12px;
  font-weight: 500;
  color: #f3f4f6;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-nav-item-text small {
  font-size: 11px;
  color: var(--sm-glass-dim);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-hud-link {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 8px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.03);
  color: var(--sm-glass-text);
  font-size: 12px;
  cursor: pointer;
  text-align: left;
}

.sm-hud-link:hover,
.sm-hud-link.is-active {
  border-color: rgba(77, 107, 254, 0.55);
  background: rgba(77, 107, 254, 0.14);
}

.sm-hud-link i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex: none;
}

.sm-hud-link-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.sm-hud-link span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-hud-link-text small {
  font-size: 11px;
  color: var(--sm-glass-dim);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-hud-link b {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  color: var(--sm-glass-muted);
  flex: none;
}

.sm-hud-waste-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px 8px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.025);
  color: var(--sm-glass-muted);
  font-size: 11.5px;
  cursor: pointer;
  text-align: left;
}

.sm-hud-waste-item:hover {
  border-color: rgba(255, 255, 255, 0.22);
  color: #ffffff;
}

.sm-hud-waste-item span,
.sm-hud-waste-item small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-hud-waste-item small {
  font-size: 11px;
  color: var(--sm-glass-dim);
}

.sm-hud-empty {
  font-size: 11.5px;
  color: var(--sm-glass-dim);
  padding: 6px 4px;
}

.sm-nav-pill {
  position: absolute;
  top: 14px;
  left: 14px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--sm-glass-border);
  border-radius: 999px;
  background: var(--sm-glass-bg);
  backdrop-filter: blur(14px);
  color: var(--sm-glass-text);
  font-size: 12px;
  cursor: pointer;
  z-index: 12;
}

.sm-nav-pill:hover {
  border-color: rgba(255, 255, 255, 0.25);
}

.sm-nav-pill em {
  font-style: normal;
  color: #e8c678;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
}

.sm-nav-pill small {
  color: var(--sm-glass-muted);
  font-size: 11px;
}

/* Bottom-Right Compact Map Tool Dock */
.sm-dock {
  position: absolute;
  right: 14px;
  bottom: 14px;
  display: flex;
  align-items: center;
  gap: 6px;
  z-index: 16;
}

.sm-dock-group {
  display: inline-flex;
  border: 1px solid var(--sm-glass-border);
  border-radius: 7px;
  overflow: hidden;
  background: var(--sm-glass-bg);
  backdrop-filter: blur(14px);
}

.sm-dock-group .sm-dock-btn {
  border: 0;
  border-radius: 0;
  border-right: 1px solid rgba(255, 255, 255, 0.08);
}

.sm-dock-group .sm-dock-btn:last-child {
  border-right: 0;
}

.sm-dock-btn {
  height: 30px;
  padding: 0 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  border: 1px solid var(--sm-glass-border);
  border-radius: 7px;
  background: var(--sm-glass-bg);
  backdrop-filter: blur(14px);
  color: var(--sm-glass-muted);
  font-size: 11.5px;
  cursor: pointer;
  white-space: nowrap;
}

.sm-dock-btn:hover {
  color: #ffffff;
  border-color: rgba(255, 255, 255, 0.24);
  background: rgba(255, 255, 255, 0.1);
}

.sm-dock-btn.is-on {
  color: #ffffff;
  border-color: rgba(77, 107, 254, 0.65);
  background: rgba(77, 107, 254, 0.28);
  font-weight: 500;
}

.sm-legend-pop {
  position: absolute;
  right: 0;
  bottom: calc(100% + 8px);
  width: 264px;
  padding: 12px 14px;
  border: 1px solid var(--sm-glass-border);
  border-radius: 10px;
  background: var(--sm-glass-bg-solid);
  backdrop-filter: blur(16px);
  box-shadow: 0 16px 38px rgba(0, 0, 0, 0.55);
  color: var(--sm-glass-text);
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.sm-legend-pop .sm-pop-title {
  color: var(--sm-glass-muted);
}

.sm-legend-dots {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  font-size: 11.5px;
  color: var(--sm-glass-text);
}

.sm-legend-dots span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.sm-legend-dots i {
  width: 7px;
  height: 7px;
  border-radius: 2px;
  transform: rotate(45deg);
  display: inline-block;
}

.sm-legend-tips {
  margin: 0;
  padding: 8px 0 0 14px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 11px;
  line-height: 1.45;
  color: var(--sm-glass-muted);
}

.sm-legend-tips b {
  color: #ffffff;
  font-weight: 500;
}

.sm-dock-icon {
  width: 28px;
  padding: 0;
  font-size: 14px;
  font-weight: 500;
}

.sm-dock-zoom {
  min-width: 48px;
  padding: 0 7px;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11.5px;
}

/* On-Demand Bottom Context Bar (anchored left so it NEVER collides with bottom-right dock!) */
.sm-context-bar {
  position: absolute;
  left: 14px;
  bottom: 14px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border: 1px solid var(--sm-glass-border);
  border-radius: 9px;
  background: var(--sm-glass-bg-solid);
  backdrop-filter: blur(16px);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
  color: var(--sm-glass-text);
  z-index: 20;
}

.sm-context-bar .sm-btn:not(.sm-btn-primary) {
  color: var(--sm-glass-text);
  background: rgba(255, 255, 255, 0.07);
  border-color: rgba(255, 255, 255, 0.14);
}

.sm-context-count {
  font-size: 12px;
  color: #8cb4ff;
  font-weight: 600;
  padding: 0 4px;
}

/* AI Report Floating Card */
.sm-ai-report {
  position: absolute;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  width: min(460px, calc(100% - 40px));
  padding: 12px 14px;
  border: 1px solid rgba(77, 107, 254, 0.45);
  border-radius: 10px;
  background: var(--sm-glass-bg-solid);
  backdrop-filter: blur(16px);
  box-shadow: 0 14px 38px rgba(0, 0, 0, 0.55);
  color: var(--sm-glass-text);
  z-index: 25;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sm-ai-report .sm-btn {
  color: var(--sm-glass-text);
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.14);
}

.sm-ai-report-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  color: #e8c678;
}

.sm-ai-report-summary {
  margin: 0;
  font-size: 12px;
  line-height: 1.55;
  color: var(--sm-glass-text);
}

.sm-ai-report-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: var(--sm-glass-muted);
}

.sm-ai-report-tags em {
  font-style: normal;
  padding: 2px 7px;
  border-radius: 4px;
  border: 1px solid rgba(77, 107, 254, 0.4);
  background: rgba(77, 107, 254, 0.16);
  color: #a5c0ff;
}

.sm-ai-report-meta {
  font-size: 10.5px;
  color: var(--sm-glass-dim);
  line-height: 1.5;
}

/* Zen Exit Pill */
.sm-zen-exit {
  position: absolute;
  top: 16px;
  right: 18px;
  height: 28px;
  padding: 0 12px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 999px;
  background: rgba(16, 17, 22, 0.52);
  color: rgba(243, 244, 246, 0.72);
  font-size: 11.5px;
  cursor: pointer;
  backdrop-filter: blur(10px);
  z-index: 30;
  transition: border-color 0.2s, color 0.2s, background 0.2s;
}

.sm-zen-exit:hover {
  border-color: rgba(255, 255, 255, 0.45);
  color: #ffffff;
  background: rgba(24, 25, 31, 0.9);
}

/* Right Native Inspector Drawer (adapts cleanly to BOTH DSH Light & Dark!) */
.sm-inspector {
  width: 332px;
  flex: none;
  height: 100%;
  border-left: 1px solid var(--sm-border);
  background: var(--sm-bg-surface);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  z-index: 8;
}

.sm-root[data-theme="light"][data-canvas-theme="dark"]:not(.is-zen) .sm-inspector {
  border: 1px solid var(--sm-border);
  border-radius: 10px;
}

.sm-inspector-head {
  padding: 14px 16px 12px;
  border-bottom: 1px solid var(--sm-border);
}

.sm-inspector-kind {
  font-size: 11px;
  font-weight: 600;
  color: var(--sm-accent);
}

.sm-inspector-title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--sm-text);
  word-break: break-word;
}

.sm-inspector-path-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  margin-top: 4px;
}

.sm-inspector-sub {
  margin: 0;
  font-size: 11.5px;
  color: var(--sm-text-dim);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  word-break: break-all;
  flex: 1;
}

.sm-inspector-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  margin-top: 8px;
  font-size: 11.5px;
  color: var(--sm-text-muted);
}

.sm-inspector-meta > span {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--sm-bg-subtle);
  border: 1px solid var(--sm-border);
}

.sm-inspector-body {
  flex: 1;
  overflow-y: auto;
  padding: 14px 16px 24px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.sm-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sm-section-title {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--sm-text-muted);
}

.sm-box {
  padding: 10px 11px;
  border: 1px solid var(--sm-border);
  border-radius: 7px;
  background: var(--sm-bg-subtle);
  font-size: 12px;
  line-height: 1.55;
  color: var(--sm-text);
}

.sm-box-muted {
  color: var(--sm-text-muted);
}

.sm-outline-list,
.sm-rel-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.sm-outline-item {
  font-size: 12px;
  color: var(--sm-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sm-rel-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 7px 10px;
  border: 1px solid var(--sm-border);
  border-radius: 7px;
  background: var(--sm-bg-subtle);
  cursor: pointer;
  text-align: left;
  color: inherit;
}

.sm-rel-item:hover {
  border-color: var(--sm-accent);
  background: var(--sm-accent-soft);
}

.sm-rel-item b {
  font-size: 12px;
  color: var(--sm-text);
}

.sm-rel-item small {
  font-size: 11px;
  color: var(--sm-text-muted);
}

.sm-action-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}

.sm-segmented {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  border: 1px solid var(--sm-border);
  border-radius: 7px;
  overflow: hidden;
  background: var(--sm-bg-subtle);
}

.sm-segmented button {
  height: 30px;
  border: 0;
  border-right: 1px solid var(--sm-border);
  background: transparent;
  color: var(--sm-text-muted);
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
}

.sm-segmented button:last-child {
  border-right: 0;
}

.sm-segmented button:hover {
  color: var(--sm-text);
  background: var(--sm-bg-hover);
}

.sm-segmented button.is-active {
  color: #ffffff;
  background: var(--sm-accent);
  font-weight: 600;
}

.sm-segmented button.is-active.is-core {
  color: #1c1607;
  background: #e8c678;
}

.sm-segmented button.is-active.is-waste {
  color: #ffffff;
  background: #64748b;
}

.sm-note-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 8px 10px;
  border: 1px dashed var(--sm-border-strong);
  border-radius: 7px;
  background: transparent;
  color: var(--sm-text-muted);
  font-size: 11.5px;
  cursor: pointer;
}

.sm-note-toggle:hover {
  border-color: var(--sm-accent);
  color: var(--sm-text);
}

.sm-link-btn {
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--sm-accent);
  font-size: 11px;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.sm-field-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sm-textarea {
  width: 100%;
  min-height: 56px;
  padding: 7px 9px;
  border: 1px solid var(--sm-border);
  border-radius: 6px;
  background: var(--sm-bg-subtle);
  color: var(--sm-text);
  font-size: 12px;
  font-family: inherit;
  resize: vertical;
  outline: none;
}

.sm-textarea:focus {
  border-color: var(--sm-accent);
}

/* Landing Page (Native Clean DSH Empty State) */
.sm-empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  text-align: center;
  padding: 28px;
  color: var(--sm-text-muted);
  background: var(--sm-bg-shell);
}

.sm-empty-code {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  letter-spacing: 0.18em;
  color: var(--sm-accent);
  font-weight: 600;
}

.sm-empty h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: var(--sm-text);
}

.sm-empty p {
  margin: 0;
  max-width: 440px;
  font-size: 13px;
  line-height: 1.6;
}

.sm-quick-deck {
  width: min(640px, 100%);
  margin-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  text-align: left;
}

.sm-quick-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sm-quick-label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--sm-text-dim);
}

.sm-quick-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(185px, 1fr));
  gap: 10px;
}

.sm-quick-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 11px 13px;
  border: 1px solid var(--sm-border);
  border-radius: 9px;
  background: var(--sm-bg-surface);
  color: var(--sm-text);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.14s, box-shadow 0.14s, transform 0.14s;
}

.sm-quick-card:hover {
  border-color: var(--sm-accent);
  box-shadow: 0 6px 20px rgba(77, 107, 254, 0.12);
  transform: translateY(-1px);
}

.sm-quick-card b {
  font-size: 13px;
  font-weight: 600;
  color: var(--sm-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-quick-card small {
  font-size: 11px;
  color: var(--sm-text-muted);
}

/* Live Radar Scan Progress Overlay */
.sm-scan-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(10, 12, 18, 0.62);
  backdrop-filter: blur(8px);
  z-index: 35;
  padding: 20px;
}

.sm-scan-card {
  width: min(520px, 100%);
  display: flex;
  flex-direction: column;
  border: 1px solid var(--sm-border-strong);
  border-radius: 12px;
  background: var(--sm-bg-elevated);
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.42);
  overflow: hidden;
}

.sm-scan-main {
  display: grid;
  grid-template-columns: 92px minmax(0, 1fr);
  align-items: center;
  gap: 18px;
  padding: 20px 22px 18px;
}

.sm-scan-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 10px 18px;
  border-top: 1px solid var(--sm-border);
  background: var(--sm-bg-surface);
}

.sm-scan-radar {
  position: relative;
  width: 88px;
  height: 88px;
  display: grid;
  place-items: center;
}

.sm-scan-ring {
  position: absolute;
  inset: 0;
  border: 2px solid rgba(77, 107, 254, 0.18);
  border-top-color: var(--sm-accent);
  border-radius: 50%;
  animation: sm-spin 1.6s linear infinite;
}

.sm-scan-sweep {
  position: absolute;
  inset: 8px;
  border-radius: 50%;
  background: conic-gradient(from 0deg, rgba(77, 107, 254, 0.32) 0deg, transparent 85deg, transparent 360deg);
  animation: sm-spin 1.8s linear infinite;
}

.sm-scan-pct {
  position: relative;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 18px;
  font-weight: 700;
  color: var(--sm-accent);
}

@keyframes sm-spin {
  to {
    transform: rotate(360deg);
  }
}

.sm-scan-info {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.sm-scan-code {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10.5px;
  letter-spacing: 0.1em;
  color: var(--sm-accent);
}

.sm-scan-info h3 {
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
  color: var(--sm-text);
}

.sm-scan-bar {
  width: 100%;
  height: 4px;
  border-radius: 999px;
  background: var(--sm-bg-hover);
  overflow: hidden;
}

.sm-scan-bar i {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, var(--sm-accent), #8cb4ff);
  transition: width 0.18s ease-out;
}

.sm-scan-metrics {
  display: flex;
  gap: 16px;
  font-size: 11.5px;
  color: var(--sm-text-muted);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}

.sm-scan-metrics b {
  color: var(--sm-text);
}

.sm-scan-path {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  color: var(--sm-text-dim);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Toast & Native Modals */
.sm-toast {
  position: absolute;
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  padding: 8px 14px;
  border: 1px solid var(--sm-border-strong);
  border-radius: 8px;
  background: var(--sm-bg-elevated);
  color: var(--sm-text);
  font-size: 12px;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.32);
  z-index: 35;
}

.sm-modal-mask {
  position: absolute;
  inset: 0;
  background: rgba(9, 10, 15, 0.58);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 40;
  padding: 20px;
}

.sm-modal,
.sm-picker {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--sm-border-strong);
  border-radius: 12px;
  background: var(--sm-bg-elevated);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.42);
  overflow: hidden;
}

.sm-modal {
  width: min(680px, 100%);
  max-height: 82%;
}

.sm-modal header,
.sm-picker-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid var(--sm-border);
  background: var(--sm-bg-surface);
  font-weight: 600;
  font-size: 13.5px;
  color: var(--sm-text);
}

.sm-modal pre {
  margin: 0;
  padding: 14px 16px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 12px;
  line-height: 1.6;
  color: var(--sm-text);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}

.sm-modal footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 10px 16px;
  border-top: 1px solid var(--sm-border);
  background: var(--sm-bg-surface);
}

.sm-picker-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 16px;
  border-top: 1px solid var(--sm-border);
  background: var(--sm-bg-surface);
}

.sm-picker {
  width: min(780px, 95%);
  height: min(540px, 84vh);
}

.sm-picker-title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sm-picker-body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 205px minmax(0, 1fr);
}

.sm-picker-side {
  border-right: 1px solid var(--sm-border);
  padding: 12px 10px;
  overflow-y: auto;
  background: var(--sm-bg-shell);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.sm-picker-group {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.sm-picker-group-label {
  padding: 0 8px 4px;
  font-size: 11px;
  font-weight: 600;
  color: var(--sm-text-dim);
}

.sm-picker-side-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
  padding: 6px 8px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--sm-text-muted);
  font-size: 12px;
  cursor: pointer;
  text-align: left;
}

.sm-picker-side-item span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-picker-side-item small {
  font-size: 10.5px;
  color: var(--sm-text-dim);
  flex: none;
}

.sm-picker-side-item:hover,
.sm-picker-side-item.is-active {
  color: var(--sm-text);
  background: var(--sm-accent-soft);
  border-color: var(--sm-accent-border);
}

.sm-picker-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--sm-bg-surface);
}

.sm-picker-nav {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 12px;
  border-bottom: 1px solid var(--sm-border);
}

.sm-picker-error {
  padding: 8px 12px;
  color: var(--sm-danger);
  font-size: 12px;
  background: rgba(248, 113, 113, 0.1);
}

.sm-picker-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sm-picker-empty {
  margin: auto;
  color: var(--sm-text-dim);
  font-size: 12.5px;
  text-align: center;
  padding: 24px;
}

.sm-picker-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 10px;
  border: 1px solid transparent;
  border-radius: 6px;
  color: var(--sm-text);
  cursor: pointer;
  user-select: none;
}

.sm-picker-row:hover {
  background: var(--sm-bg-subtle);
}

.sm-picker-row.is-selected {
  background: var(--sm-accent-soft);
  border-color: var(--sm-accent-border);
}

.sm-picker-row-name {
  font-size: 12.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-picker-current {
  flex: 1;
  min-width: 0;
  font-size: 11.5px;
  color: var(--sm-text-muted);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-waste-list {
  flex: 1;
  overflow-y: auto;
  padding: 10px 16px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.sm-waste-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 12px;
  border: 1px solid var(--sm-border);
  border-radius: 7px;
  background: var(--sm-bg-subtle);
}

.sm-waste-meta {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sm-waste-meta b {
  font-size: 12.5px;
  color: var(--sm-text);
}

.sm-waste-meta small {
  font-size: 11px;
  color: var(--sm-text-dim);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-waste-reason {
  font-size: 11px;
  color: var(--sm-amber);
}

/* Light-Mode Celestial Atlas Floating Glass Overlays (crisp translucent white!) */
.sm-root[data-canvas-theme="light"] {
  --sm-glass-bg: rgba(255, 255, 255, 0.86);
  --sm-glass-bg-solid: rgba(255, 255, 255, 0.96);
  --sm-glass-border: rgba(15, 23, 42, 0.11);
  --sm-glass-text: #18181b;
  --sm-glass-muted: #52525b;
  --sm-glass-dim: #71717a;
}

.sm-root[data-canvas-theme="light"] .sm-nav {
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.08);
}

.sm-picker-hint {
  font-size: 11.5px;
  color: var(--sm-text-dim);
  white-space: nowrap;
}

.sm-root[data-canvas-theme="light"] .sm-nav-search {
  border-bottom-color: #e5e7eb;
  background: rgba(248, 250, 252, 0.65);
}

.sm-root[data-canvas-theme="light"] .sm-nav-tabs {
  border-bottom-color: #e5e7eb;
  background: rgba(248, 250, 252, 0.72);
}

.sm-root[data-canvas-theme="light"] .sm-nav-tab:hover {
  color: #18181b;
  background: rgba(15, 23, 42, 0.04);
}

.sm-root[data-canvas-theme="light"] .sm-nav-tab.is-on {
  color: #3b59f5;
  border-bottom-color: #4d6bfe;
}

.sm-root[data-canvas-theme="light"] .sm-nav-tab.is-on.is-core {
  color: #b45309;
  border-bottom-color: #d97706;
}

.sm-root[data-canvas-theme="light"] .sm-nav-collapse {
  border-left-color: #e5e7eb;
}

.sm-root[data-canvas-theme="light"] .sm-nav-collapse:hover {
  color: #18181b;
  background: rgba(15, 23, 42, 0.05);
}

.sm-root[data-canvas-theme="light"] .sm-nav-item {
  border-color: rgba(15, 23, 42, 0.08);
  background: rgba(248, 250, 252, 0.75);
}

.sm-root[data-canvas-theme="light"] .sm-nav-item:hover,
.sm-root[data-canvas-theme="light"] .sm-nav-item.is-active {
  border-color: rgba(217, 119, 6, 0.45);
  background: rgba(245, 158, 11, 0.1);
}

.sm-root[data-canvas-theme="light"] .sm-nav-star {
  color: #d97706;
}

.sm-root[data-canvas-theme="light"] .sm-nav-item-text b {
  color: #18181b;
}

.sm-root[data-canvas-theme="light"] .sm-hud-link {
  border-color: rgba(15, 23, 42, 0.08);
  background: rgba(248, 250, 252, 0.75);
}

.sm-root[data-canvas-theme="light"] .sm-hud-link:hover {
  border-color: rgba(77, 107, 254, 0.45);
  background: rgba(77, 107, 254, 0.08);
}

.sm-root[data-canvas-theme="light"] .sm-hud-waste-item {
  border-color: rgba(15, 23, 42, 0.08);
  background: rgba(248, 250, 252, 0.75);
}

.sm-root[data-canvas-theme="light"] .sm-hud-waste-item:hover {
  color: #18181b;
  border-color: rgba(15, 23, 42, 0.22);
}

.sm-root[data-canvas-theme="light"] .sm-nav .sm-btn:not(.sm-btn-primary),
.sm-root[data-canvas-theme="light"] .sm-context-bar .sm-btn:not(.sm-btn-primary),
.sm-root[data-canvas-theme="light"] .sm-ai-report .sm-btn {
  color: #18181b;
  background: rgba(15, 23, 42, 0.045);
  border-color: rgba(15, 23, 42, 0.12);
}

.sm-root[data-canvas-theme="light"] .sm-nav-pill {
  box-shadow: 0 6px 20px rgba(15, 23, 42, 0.08);
}

.sm-root[data-canvas-theme="light"] .sm-nav-pill em {
  color: #d97706;
}

.sm-root[data-canvas-theme="light"] .sm-dock-group {
  box-shadow: 0 6px 20px rgba(15, 23, 42, 0.08);
}

.sm-root[data-canvas-theme="light"] .sm-dock-group .sm-dock-btn {
  border-right-color: rgba(15, 23, 42, 0.08);
}

.sm-root[data-canvas-theme="light"] .sm-dock-btn:hover {
  color: #18181b;
  border-color: rgba(15, 23, 42, 0.24);
  background: rgba(255, 255, 255, 0.98);
}

.sm-root[data-canvas-theme="light"] .sm-dock-btn.is-on {
  color: #ffffff;
  border-color: #4d6bfe;
  background: #4d6bfe;
}

.sm-root[data-canvas-theme="light"] .sm-legend-pop {
  box-shadow: 0 14px 36px rgba(15, 23, 42, 0.14);
}

.sm-root[data-canvas-theme="light"] .sm-legend-tips {
  border-top-color: #e5e7eb;
}

.sm-root[data-canvas-theme="light"] .sm-legend-tips b {
  color: #18181b;
}

.sm-root[data-canvas-theme="light"] .sm-context-bar {
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.12);
}

.sm-root[data-canvas-theme="light"] .sm-context-count {
  color: #3b59f5;
}

.sm-root[data-canvas-theme="light"] .sm-ai-report {
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.12);
}

.sm-root[data-canvas-theme="light"] .sm-ai-report-head {
  color: #b45309;
}

.sm-root[data-canvas-theme="light"] .sm-ai-report-tags em {
  color: #3b59f5;
  background: rgba(77, 107, 254, 0.1);
}

.sm-root[data-canvas-theme="light"] .sm-zen-exit {
  border-color: rgba(15, 23, 42, 0.16);
  background: rgba(255, 255, 255, 0.85);
  color: #3f3f46;
}

.sm-root[data-canvas-theme="light"] .sm-zen-exit:hover {
  border-color: rgba(15, 23, 42, 0.35);
  color: #18181b;
  background: #ffffff;
}
`;
