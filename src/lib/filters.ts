export interface BoothFilter {
  id: string;
  label: string;
  cssFilter: string;
  canvasFilter: string;
  tintOverlay?: string;
}

export const BOOTH_FILTERS: BoothFilter[] = [
  {
    id: "original",
    label: "Natural",
    cssFilter: "none",
    canvasFilter: "none",
  },
  {
    id: "vintage",
    label: "Vintage Film",
    cssFilter: "sepia(0.32) contrast(1.08) brightness(0.98) saturate(0.88)",
    canvasFilter: "sepia(0.32) contrast(1.08) brightness(0.98) saturate(0.88)",
    tintOverlay: "rgba(201, 158, 103, 0.08)",
  },
  {
    id: "bw",
    label: "Classic B&W",
    cssFilter: "grayscale(1) contrast(1.18) brightness(1.02)",
    canvasFilter: "grayscale(1) contrast(1.18) brightness(1.02)",
  },
  {
    id: "warm",
    label: "Golden Hour",
    cssFilter: "sepia(0.18) saturate(1.24) brightness(1.04) contrast(1.04)",
    canvasFilter: "sepia(0.18) saturate(1.24) brightness(1.04) contrast(1.04)",
    tintOverlay: "rgba(245, 180, 140, 0.09)",
  },
  {
    id: "rose",
    label: "Soft Rose",
    cssFilter: "saturate(1.08) contrast(0.96) brightness(1.05) hue-rotate(-6deg)",
    canvasFilter: "saturate(1.08) contrast(0.96) brightness(1.05) hue-rotate(-6deg)",
    tintOverlay: "rgba(217, 107, 120, 0.11)",
  },
  {
    id: "retro90s",
    label: "Retro '90s",
    cssFilter: "contrast(1.15) saturate(0.82) brightness(1.03) sepia(0.12)",
    canvasFilter: "contrast(1.15) saturate(0.82) brightness(1.03) sepia(0.12)",
    tintOverlay: "rgba(120, 155, 165, 0.08)",
  },
];

export function getBoothFilter(id: string): BoothFilter {
  return BOOTH_FILTERS.find((f) => f.id === id) ?? BOOTH_FILTERS[0];
}
