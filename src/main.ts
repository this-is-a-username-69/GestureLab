import "./styles.css";
import { startApp } from "./app/app";

const root = document.getElementById("app");
if (!root) throw new Error("Missing #app root element");
startApp(root);