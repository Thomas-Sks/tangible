import type { SceneCase } from "./common.js"
import { ghostChess } from "./ghost-chess.js"
import { ghostCubes } from "./ghost-cubes.js"
import { ghostCubesHead, ghostCubesHeadNoUp } from "./ghost-cubes-head.js"
import { ghostDial } from "./ghost-dial.js"
import { ghostVolumeKnob } from "./ghost-volume-knob.js"
import { ghostEscape } from "./ghost-escape.js"
import { ghostInventory } from "./ghost-inventory.js"
import { ghostMuseum } from "./ghost-museum.js"
import { ghostMuseumDistance } from "./ghost-museum-distance.js"
import { ghostTinyMarkers } from "./ghost-tiny-markers.js"
import { matrixFrontWall } from "./matrix-front-wall.js"
import { matrixHandCube } from "./matrix-hand-cube.js"
import { matrixHeadHeld } from "./matrix-head-held.js"
import { matrixOverheadFlat } from "./matrix-overhead-flat.js"
import { matrixSideGrazing } from "./matrix-side-grazing.js"

export const matrix: readonly SceneCase[] = [matrixOverheadFlat, matrixFrontWall, matrixSideGrazing, matrixHeadHeld, matrixHandCube]
export const ghosts: readonly SceneCase[] = [ghostChess, ghostInventory, ghostEscape, ghostMuseum, ghostCubes, ghostCubesHead, ghostCubesHeadNoUp, ghostDial, ghostVolumeKnob, ghostMuseumDistance, ghostTinyMarkers]
