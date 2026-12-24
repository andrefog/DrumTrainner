import { MENU_ARCHIVE_ICON, MENU_CARD_ICONS, type MenuCardIconId } from "./menuCardIcons";

export type MenuCardIconVariant = "adult" | "kids-hero" | "kids-compact" | "kids-wide";

/** 3D raster artwork for main side-menu cards (shared across kids and adult modes) */
export function MenuCardIcon({
  id,
  variant,
}: {
  id: MenuCardIconId;
  variant: MenuCardIconVariant;
}) {
  return (
    <img
      src={MENU_CARD_ICONS[id]}
      alt=""
      aria-hidden="true"
      draggable={false}
      decoding="async"
      data-menu-icon={id}
      className={`menu-card-icon is-${variant}`}
    />
  );
}

/** 3D golden sheet-music binder icon for the top "Arquivo" button */
export function MenuArchiveIcon() {
  return (
    <img
      src={MENU_ARCHIVE_ICON}
      alt=""
      aria-hidden="true"
      draggable={false}
      decoding="async"
      data-menu-icon="archive"
      className="menu-archive-icon"
    />
  );
}
