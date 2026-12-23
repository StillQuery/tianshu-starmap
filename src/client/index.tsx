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
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M 12 2.8 A 9.2 9.2 0 0 1 20.6 8.8" opacity="0.55" />
      <path d="M 12 21.2 A 9.2 9.2 0 0 1 3.4 15.2" opacity="0.55" />
      <path d="M 20.8 14.5 A 9.2 9.2 0 0 1 15.8 20.4" strokeDasharray="1.8 2.4" opacity="0.45" />
      <path
        d="M 6.2 6.8 L 10.1 10.3 M 17.8 7.6 L 13.9 10.4 M 13.6 13.7 L 17.4 17.2 M 10.2 13.8 L 6.8 17.4"
        strokeWidth="1.35"
        opacity="0.8"
      />
      <circle cx="5.2" cy="5.8" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="18.8" cy="6.8" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="18.3" cy="18.1" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="5.8" cy="18.2" r="1.2" fill="currentColor" stroke="none" />
      <path
        d="M 12 7.6 L 13.1 10.9 L 16.4 12 L 13.1 13.1 L 12 16.4 L 10.9 13.1 L 7.6 12 L 10.9 10.9 Z"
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
