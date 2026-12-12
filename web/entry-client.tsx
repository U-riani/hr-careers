import { hydrateRoot } from "react-dom/client";
import { SitePage } from "./page";
import type { PageView } from "./page-types";
import "./globals.css";
import "./gtex.css";

const root = document.getElementById("root");
const state = document.getElementById("gtex-page-data");
if (root && state?.textContent) {
  const view = JSON.parse(state.textContent) as PageView;
  hydrateRoot(root, <SitePage view={view} />);
}
