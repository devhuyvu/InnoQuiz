import type { PetSpecies } from "./pet.types";

export const petColors = {
  owl: {
    coat: "#6554cb",
    accent: "#a590f4",
    cream: "#eae2ff",
    ear: "#bc9fee",
    eye: "#6963b5",
  },
  cat: {
    coat: "#eea347",
    accent: "#ffc66b",
    cream: "#fff0ce",
    ear: "#f59a89",
    eye: "#85532c",
  },
  fox: {
    coat: "#e36442",
    accent: "#ff9361",
    cream: "#fff1dc",
    ear: "#ef8a83",
    eye: "#724764",
  },
  rabbit: {
    coat: "#d477a0",
    accent: "#eca7c5",
    cream: "#fff0f5",
    ear: "#e589b2",
    eye: "#874b7b",
  },
  bear: {
    coat: "#a77350",
    accent: "#d59e6c",
    cream: "#ffdfb3",
    ear: "#c08069",
    eye: "#6b4735",
  },
  dragon: {
    coat: "#27977f",
    accent: "#70d6aa",
    cream: "#e1f5b7",
    ear: "#5189a0",
    eye: "#267170",
  },
} satisfies Record<PetSpecies, Record<string, string>>;
