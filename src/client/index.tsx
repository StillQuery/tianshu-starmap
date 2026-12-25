import React from "react";
import { StarMapErrorBoundary } from "./ErrorBoundary.js";
import { StarMapApp } from "./StarMapApp.js";
import { STARMAP_CSS } from "./styles.js";

const NS = "tianshuDsh";
const PANEL_ID = "tianshu-dsh";

const zh = {
  panel: "天枢·星图",
};

const en = {
  panel: "Tianshu StarMap",
};

function TianshuIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M 12 3 A 9 9 0 0 1 20.6 9.3" opacity="0.65" />
      <path d="M 19.8 16.5 A 9 9 0 0 1 5.6 18.4" opacity="0.65" />
      <path d="M 3.3 14.3 A 9 9 0 0 1 8.5 3.7" opacity="0.65" />
      <circle cx="19.2" cy="6.2" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="5.2" cy="18.2" r="1.5" fill="currentColor" stroke="none" />
      <circle cx="5.6" cy="6.4" r="1.3" fill="currentColor" stroke="none" />
      <path
        d="M 12 6.8 L 13.4 10.6 L 17.2 12 L 13.4 13.4 L 12 17.2 L 10.6 13.4 L 6.8 12 L 10.6 10.6 Z"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}

interface DshClientContext {
  effect(fn: () => void | (() => void), label?: string): void;
  locale: {
    register(ns: string, dicts: Record<string, Record<string, string>>): () => void;
    bind(ns: string): (key: string) => string;
  };
  slots: {
    inject(name: string, fn: () => () => void): void;
    register(meta: Record<string, unknown>, component: React.ComponentType<any>): () => void;
  };
  get(service: string): any;
}

export const inject = ["slots", "locale", "layout"] as const;

export function apply(ctx: DshClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), "tianshu-dsh: locale");

  ctx.effect(() => {
    const style = document.createElement("style");
    style.dataset.tianshuDsh = "true";
    style.textContent = STARMAP_CSS;
    document.head.append(style);
    return () => style.remove();
  }, "tianshu-dsh: styles");

  const t = ctx.locale.bind(NS);

  ctx.slots.inject("main", () =>
    ctx.slots.register(
      {
        name: "main",
        key: PANEL_ID,
        locale: NS,
        inject: () => ({}),
      },
      () => (
        <StarMapErrorBoundary>
          <StarMapApp />
        </StarMapErrorBoundary>
      ),
    ),
  );

  ctx.slots.inject("sidebar.panellist", () =>
    ctx.slots.register(
      {
        name: "sidebar.panellist",
        id: PANEL_ID,
        order: 25,
        label: () => t("panel"),
        locale: NS,
      },
      TianshuIcon,
    ),
  );
}
