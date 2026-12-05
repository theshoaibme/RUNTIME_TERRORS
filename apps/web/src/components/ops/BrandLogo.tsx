interface BrandLogoProps {
  compact?: boolean
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <div className="flex items-center gap-2 select-none">
      {/* Real Cha-Pata (Tea Leaf Shoot) SVG */}
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={
          compact
            ? "size-7 shrink-0 text-emerald-600 dark:text-emerald-400"
            : "size-8 shrink-0 text-emerald-600 dark:text-emerald-400"
        }
        aria-hidden="true"
      >
        {/* Main tea leaf */}
        <path
          d="M11 27C10.5 16.5 17 8.5 29 7C28.5 19.5 21.5 26.5 11 27Z"
          fill="currentColor"
          fillOpacity="0.16"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Secondary tender tea bud leaf */}
        <path
          d="M10.5 27C6.5 22.5 6 16.5 9.5 12C13 15.5 13.5 21.5 10.5 27Z"
          fill="currentColor"
          fillOpacity="0.24"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Stem & central leaf midrib + veins */}
        <path
          d="M7 30.5C9.5 28 14 23 23.5 12.5"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <path
          d="M15.5 21L21 20M18.5 17.5L23.5 16.5"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
      </svg>

      <div className="flex items-baseline gap-1.5 leading-none">
        <span className="text-sm font-extrabold tracking-tight text-foreground">
          CHA-BAGAN
        </span>
        <span className="font-serif text-xs font-semibold italic tracking-wider text-emerald-600 dark:text-emerald-400">
          OPS AI
        </span>
      </div>
    </div>
  )
}
