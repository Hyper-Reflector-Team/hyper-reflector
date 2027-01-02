import React from "react";
import ReactDOM from "react-dom/client";
import "./i18n";
import "./styles.css";
import "./state/syncSettings";

const root = ReactDOM.createRoot(document.getElementById("root") as HTMLElement);

const windowName = new URLSearchParams(window.location.search).get("window");

// Loaded separately, so the other windows don't start a second copy of the app.
const loadPage = () => {
  if (windowName === "stream") return import("./components/stream/StreamWindow").then((page) => page.StreamWindow);
  if (windowName === "bracket") return import("./components/tournament/BracketWindow").then((page) => page.BracketWindow);
  return import("./AppV2").then((page) => page.default);
};

void loadPage().then((Page) =>
  root.render(
    <React.StrictMode>
      <Page />
    </React.StrictMode>
  )
);
