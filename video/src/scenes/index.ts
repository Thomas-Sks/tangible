// Scene registry: id (as in storyboard.ts) -> component. All ids are pre-registered; builders replace the stub files.
import type React from "react";
import type { SceneProps } from "../types";
import HookMarker from "./hook-marker";
import HookEvent from "./hook-event";
import HookPains from "./hook-pains";
import Reveal from "./reveal";
import WhyCamera from "./why-camera";
import WhyReplay from "./why-replay";
import WhyConfig from "./why-config";
import WhyCost from "./why-cost";
import ContainsStack from "./contains-stack";
import ContainsDevtools from "./contains-devtools";
import GhostsRail from "./ghosts-rail";
import GhostBlind from "./ghost-blind";
import TalkingIntro from "./talking-intro";
import TalkingDemo from "./talking-demo";
import MonsterIntro from "./monster-intro";
import MonsterDemo from "./monster-demo";
import Close from "./close";

export const scenes: Record<string, React.FC<SceneProps>> = {
  "hook-marker": HookMarker,
  "hook-event": HookEvent,
  "hook-pains": HookPains,
  "reveal": Reveal,
  "why-camera": WhyCamera,
  "why-replay": WhyReplay,
  "why-config": WhyConfig,
  "why-cost": WhyCost,
  "contains-stack": ContainsStack,
  "contains-devtools": ContainsDevtools,
  "ghosts-rail": GhostsRail,
  "ghost-blind": GhostBlind,
  "talking-intro": TalkingIntro,
  "talking-demo": TalkingDemo,
  "monster-intro": MonsterIntro,
  "monster-demo": MonsterDemo,
  "close": Close,
};
