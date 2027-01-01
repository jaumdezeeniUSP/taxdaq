import React from "react";
import { hydrateRoot } from "react-dom/client";
import { App } from "./app.jsx";
import "./style.css";
import "./installments.css";
import "./nine-to-five.css";
hydrateRoot(
  document.getElementById("root"),
  <App {...JSON.parse(document.getElementById("initial").textContent)} />,
);
