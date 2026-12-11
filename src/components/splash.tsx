const C = "M392 148 344 100H156L92 164V348L156 412H344L392 364";

/** Une seule fois par ouverture : recharger la page ne relance pas l'animation. */
const ONCE =
  "try{sessionStorage.getItem('launched')?document.documentElement.dataset.launched='':sessionStorage.setItem('launched','1')}catch{}";

/**
 * Animation de lancement, avec le logo de `public/icons/icon.svg`. Seulement dans l'application installée
 * sur un téléphone ou une tablette : tout est dans globals.css (`.splash`), sans attendre le JavaScript.
 */
export function Splash() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: ONCE }} />
      <div className="splash" aria-hidden="true">
        <svg viewBox="66 48 408 416" fill="none" strokeWidth="52" strokeLinejoin="miter">
          <g transform="translate(14 0)">
            <path className="splash-c splash-cyan" pathLength={1} d={C} stroke="var(--color-cyan)" />
            <path className="splash-c splash-pink" pathLength={1} d={C} stroke="var(--color-pink)" />
            <path className="splash-c" pathLength={1} d={C} stroke="#fff" />
            <g className="splash-version">
              <path d="M166 201H244V256H166V311H260M330 201H420V311H330Z" stroke="var(--color-pink)" strokeWidth="32" />
              <path d="M272 299h28v28h-28z" fill="var(--color-pink)" />
            </g>
          </g>
        </svg>
      </div>
    </>
  );
}
