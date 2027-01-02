import autoprefixer from "autoprefixer";
import tailwindcss from "tailwindcss";
import { festeFensterhoehe } from "./scripts/festeFensterhoehe.mjs";

export default {
  plugins: [tailwindcss, autoprefixer, festeFensterhoehe],
};
