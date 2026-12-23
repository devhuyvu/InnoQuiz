import { useId } from "react";
import type { PetSpecies } from "./pet.types";
import { petColors } from "./petAppearance";

export default function PetPortrait({
  species,
  className = "",
}: {
  species: PetSpecies;
  className?: string;
}) {
  const id = useId();
  const palette = petColors[species];
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" className={className}>
      <defs>
        <radialGradient id={id} cx="34%" cy="22%" r="83%">
          <stop stopColor={palette.accent} />
          <stop offset="1" stopColor={palette.coat} />
        </radialGradient>
      </defs>
      <ellipse cx="60" cy="108" rx="32" ry="5" fill="#1e1b4b" opacity=".08" />
      <g
        fill={`url(#${id})`}
        stroke={palette.coat}
        strokeWidth="1"
        strokeLinejoin="round"
      >
        {species === "rabbit" ? (
          <>
            <ellipse
              cx="44"
              cy="30"
              rx="10"
              ry="26"
              transform="rotate(-12 44 30)"
            />
            <ellipse
              cx="76"
              cy="30"
              rx="10"
              ry="26"
              transform="rotate(12 76 30)"
            />
          </>
        ) : species === "bear" ? (
          <>
            <circle cx="30" cy="35" r="14" />
            <circle cx="90" cy="35" r="14" />
          </>
        ) : species === "dragon" ? (
          <>
            <path d="M27 47 20 13 45 35M75 35 100 13 93 47" fill="#fde68a" />
            <path d="M21 66 4 54 8 86 27 92M99 66 116 54 112 86 93 92" />
          </>
        ) : (
          <path d="M26 48 23 14 49 36M71 36 97 14 94 48" />
        )}
        <ellipse cx="60" cy="70" rx={species === "fox" ? 39 : 37} ry="36" />
      </g>
      {species === "owl" ? (
        <>
          <ellipse cx="43" cy="62" rx="19" ry="21" fill={palette.cream} />
          <ellipse cx="77" cy="62" rx="19" ry="21" fill={palette.cream} />
          <path d="M53 77Q60 70 67 77L61 85H59Z" fill="#f5b762" />
        </>
      ) : (
        <>
          <ellipse cx="60" cy="81" rx="23" ry="16" fill={palette.cream} />
          <path d="m54 73 6 7 6-7" fill="#312e81" />
          <path
            d="M60 80v6m0 0-6 3m6-3 6 3"
            stroke="#312e81"
            strokeWidth="2"
            fill="none"
          />
        </>
      )}
      {[43, 77].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy="62" rx="10" ry="12" fill="#fff8ef" />
          <ellipse cx={x + 1} cy="62" rx="8" ry="10" fill={palette.eye} />
          <ellipse cx={x + 1} cy="62" rx="5.6" ry="7.6" fill="#211930" />
          <circle cx={x - 1.9} cy="58.5" r="2.7" fill="white" />
          <circle cx={x + 4.8} cy="65.8" r="1.1" fill="white" />
        </g>
      ))}
      <ellipse cx="32" cy="78" rx="6" ry="3" fill="#fb7185" opacity=".55" />
      <ellipse cx="88" cy="78" rx="6" ry="3" fill="#fb7185" opacity=".55" />
      {species === "cat" && (
        <path
          d="m26 76-16-3m16 10-16 3m84-10 16-3m-16 10 16 3"
          stroke="#312e81"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}
