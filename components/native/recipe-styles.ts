// The site's own visual recipe, written by the design stage and owned by the
// site's engineer from then on. PageRenderer links it in every page's <head>.
// The page's geometry is the platform's layout kit (app/frame.css); the site's
// look is this recipe and the styles its engineer writes. Rules that fetch,
// execute or cover the page are not allowed in it.
export const recipeStyles: string = ":root{--background:#FBF6ED;--surface:#FFFFFF;--surface-alt:#F4EDE0;--text:#1A2745;--text-soft:#44506E;--accent:#0E7B3B;--on-accent:#FFFFFF;--secondary:#142B52;--line:#DCCFB4;--radius:14px;--radius-small:9px;}body{background:var(--background);color:var(--text);font-family:'Public Sans','Segoe UI',sans-serif;line-height:1.6;}h1,h2,h3{font-family:'Lexend','Trebuchet MS',sans-serif;font-weight:700;color:var(--text);letter-spacing:-0.01em;}a{color:var(--accent);}";
