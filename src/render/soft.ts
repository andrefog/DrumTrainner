export type RenderSoftHud = {
  onSectionLabel?: (text: string) => void;
  onNextSection?: (html: { next: string; current: string; barsLeft: number }) => void;
};
