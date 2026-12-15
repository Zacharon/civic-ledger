/** Two-ink architectural drawing. Decorative, never a map or data encoding. */
export function Capitol() {
  return (
    <svg
      className="capitol"
      aria-hidden="true"
      viewBox="0 0 650 390"
      fill="none"
      stroke="currentColor"
      strokeLinejoin="round"
    >
      <defs>
        <pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse">
          <path d="M0 4 4 0" strokeWidth=".8" />
        </pattern>
        <pattern id="colonnade" width="18" height="72" patternUnits="userSpaceOnUse">
          <rect width="18" height="72" fill="currentColor" />
          <path fill="var(--surface)" d="M1 0h10v72H1z" />
          <path d="M4 0v72M8 0v72" strokeOpacity=".35" />
        </pattern>
        <pattern id="windows" width="27" height="35" patternUnits="userSpaceOnUse">
          <path d="M6 28V9h12v19z" fill="currentColor" />
          <path d="M5 6h15M3 30h19" />
          <path d="M12 9v19M6 16h12" stroke="var(--surface)" />
        </pattern>
        <g id="wing">
          <path d="M0 284h224v103H0z" fill="var(--surface)" />
          <path d="M0 286h224v98H0z" fill="url(#windows)" />
          <path d="M0 282h224v6H0zM20 272h135v8H20z" fill="var(--surface)" strokeWidth="2" />
          <path d="M24 289h126v60H24z" fill="url(#colonnade)" />
          <path d="M14 273l73-29 75 29z" fill="var(--surface)" strokeWidth="3" />
          <path d="M36 269l51-19 53 19z" fill="url(#hatch)" />
          <path d="M12 350h152v6H12zM0 375h224" fill="var(--surface)" strokeWidth="3" />
        </g>
      </defs>
      <circle cx="337" cy="234" r="201" fill="currentColor" opacity=".07" stroke="none" />
      {[67, 87, 114, 153, 176, 217, 233, 253].map((y, i) => (
        <path
          key={y}
          opacity=".32"
          d={`M${65 + (i % 3) * 30} ${y}h${118 + i * 5}m260 0h${130 - i * 4}`}
        />
      ))}
      <g fill="var(--surface)" strokeWidth="2">
        <path d="M322 31l3-11-2-8 3-2 2-7 2 7 4 2-3 8 4 11z" fill="currentColor" />
        <path d="M314 68V39l14-10 15 10v29M309 68h39v6h-39z" />
        <path d="M313 41h30m-26 3v21m7 0V44m9 0v21m6 0V44" strokeWidth="3" />
        <path d="M214 175Q220 96 310 74h37q87 24 96 101Z" />
        <path d="M328 74h19q87 24 96 101H328Z" fill="url(#hatch)" stroke="none" />
        {[-1, 1].map((sign) => (
          <g fill="none" key={sign} transform={`translate(328 0) scale(${sign} 1)`}>
            {[15, 41, 66, 85, 101, 111].map((x) => (
              <path key={x} d={`M${x / 6} 75Q${x * 0.95} 102 ${x} 175`} strokeWidth="3" />
            ))}
            <path d="M0 93h58M0 120h92M0 157h111" strokeWidth="1" />
          </g>
        ))}
        <path d="M211 175h235v8H211zM220 184h217v27H220z" />
        {Array.from({ length: 15 }, (_, n) => n * 14 + 229).map((x) => (
          <path key={x} d={`M${x} 205v-10a4 4 0 0 1 8 0v10z`} fill="currentColor" />
        ))}
        <path d="M207 211h243v7H207zM215 219h228v60H215z" fill="url(#colonnade)" />
        <path d="M203 278h252v14H203z" />
        <use href="#wing" />
        <use href="#wing" transform="translate(656 0) scale(-1 1)" />
        <path d="M168 307h319v81H168z" fill="url(#colonnade)" />
        <path d="M150 302l178-63 178 63z" strokeWidth="4" />
        <path d="M181 297l147-51 146 51z" fill="url(#hatch)" />
        <path d="M259 291l34-17 16 5 20-22 16 22 20-6 33 18z" fill="currentColor" />
        <path d="M154 303h348v10H154zM167 374h320v7H167z" />
        <path d="M124 387h410M2 389h646" strokeWidth="5" />
      </g>
    </svg>
  );
}
