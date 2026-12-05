import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { LoginScreen } from "./LoginScreen";
import "./styles/tokens.css";
import "./app.css";
import { interfaceDirection } from "./messages";
document.documentElement.dir = interfaceDirection;
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <LoginScreen>
      <App />
    </LoginScreen>
  </React.StrictMode>,
);
