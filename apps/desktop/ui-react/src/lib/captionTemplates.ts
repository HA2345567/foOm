import type { AnnotationRegion } from "@/components/vedio-editor/types";
import type { TextAnimation } from "./annotationTextAnimation";

export interface CaptionTemplate {
  id: string;
  label: string;
  description: string;
  style: Partial<AnnotationRegion["style"]> & { textAnimation?: TextAnimation };
}

export const CAPTION_TEMPLATES: CaptionTemplate[] = [
  {
    id: "minimal",
    label: "Minimal",
    description: "Clean white text with fade-in",
    style: {
      fontFamily: "Inter",
      fontSize: 30,
      fontWeight: "semibold",
      color: "#FFFFFF",
      backgroundColor: "transparent",
      textAnimation: "fade-in",
    },
  },
  {
    id: "bold-pill",
    label: "Bold Pill",
    description: "High-contrast dark pill, slide-up",
    style: {
      fontFamily: '"Plus Jakarta Sans", sans-serif',
      fontSize: 32,
      fontWeight: "bold",
      color: "#FFFFFF",
      backgroundColor: "rgba(13, 13, 18, 0.85)",
      textAnimation: "slide-up",
    },
  },
  {
    id: "highlight",
    label: "Highlight",
    description: "Vibrant violet badge, slide-up",
    style: {
      fontFamily: '"Space Grotesk", sans-serif',
      fontSize: 34,
      fontWeight: "bold",
      color: "#0D0D12",
      backgroundColor: "#B6A5FF",
      textAnimation: "slide-up",
    },
  },
  {
    id: "typewriter",
    label: "Typewriter",
    description: "Monospace reveal effect",
    style: {
      fontFamily: '"IBM Plex Mono", monospace',
      fontSize: 28,
      fontWeight: "semibold",
      color: "#F5F5F5",
      backgroundColor: "rgba(15, 17, 26, 0.78)",
      textAnimation: "typewriter",
    },
  },
];
