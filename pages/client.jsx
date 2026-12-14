import React from "react";
import { hydrateRoot } from "react-dom/client";
import { App } from "./App.jsx";
const root = document.querySelector("#root");
hydrateRoot(
  root,
  <App lang={document.documentElement.lang} release={root.dataset.release} />,
);
