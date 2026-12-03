// Writes the printable card sheet to apps/card-game/print/monster-mash-cards.svg (open it in a browser and print at 100%).
import { mkdirSync, writeFileSync } from "node:fs"
import { cardSheetSvg } from "./src/print.js"

mkdirSync("print", { recursive: true })
writeFileSync("print/monster-mash-cards.svg", cardSheetSvg())
console.log("Wrote apps/card-game/print/monster-mash-cards.svg")
