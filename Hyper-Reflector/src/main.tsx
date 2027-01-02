import React from "react";
import ReactDOM from "react-dom/client";
import "./i18n";
import "./styles.css";
import "./state/syncSettings";

const root = ReactDOM.createRoot(document.getElementById("root") as HTMLElement);

const isStreamWindow = new URLSearchParams(window.location.search).get("window") === "stream";

// Loaded separately, so the stream window doesn't start a second copy of the app.
const loadPage = () =>
  isStreamWindow
    ? import("./components/stream/StreamWindow").then((page) => page.StreamWindow)
    : import("./AppV2").then((page) => page.default);

void loadPage().then((Page) =>
  root.render(
    <React.StrictMode>
      <Page />
    </React.StrictMode>
  )
);
