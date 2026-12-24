import archiveIcon from "../assets/menu-icons/archive.png";
import deviceIcon from "../assets/menu-icons/device.png";
import drillsIcon from "../assets/menu-icons/drills.png";
import helpIcon from "../assets/menu-icons/help.png";
import learnIcon from "../assets/menu-icons/learn.png";
import settingsIcon from "../assets/menu-icons/settings.png";
import studioIcon from "../assets/menu-icons/studio.webp";
import switchProfileIcon from "../assets/menu-icons/switch-profile.png";

export type MenuCardIconId =
  | "learn"
  | "drills"
  | "studio"
  | "device"
  | "settings"
  | "help"
  | "switch-profile";

export const MENU_CARD_ICONS: Readonly<Record<MenuCardIconId, string>> = {
  learn: learnIcon,
  drills: drillsIcon,
  studio: studioIcon,
  device: deviceIcon,
  settings: settingsIcon,
  help: helpIcon,
  "switch-profile": switchProfileIcon,
};

export const MENU_ARCHIVE_ICON: string = archiveIcon;
