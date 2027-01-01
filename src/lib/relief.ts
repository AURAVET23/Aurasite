/** Une photo détourée en relief. Une carte de profondeur (clair = près) soulève la photo comme un bas-relief : on peut alors la
 *  tourner de quelques degrés, le museau passe devant et les oreilles restent derrière. WebGL nu, sans bibliothèque : une
 *  grille de points et deux petits programmes. Au repos, le dessin est exactement la photo ; sans WebGL, la photo reste là. */
export interface Pose {
  /** Degrés. Lacet : positif, le museau va vers la droite. Tangage : positif, il regarde vers le bas. */
  yaw: number; pitch: number;
  /** 0 : à plat ; 1 : tout près, ce qui est devant grossit. */
  near: number;
  /** Lumière qui glisse sur le relief (droite, bas). Zéro : la photo telle quelle. */
  light: [number, number];
  /** Dans une porte : 0, les montants cachent encore les côtés de l'animal ; 1, il est sorti, on le voit en entier. */
  out?: number;
}
export interface Relief { draw(pose: Pose): void; rest(): void; stop(): void }

/** Un point par pixel des cartes (97 × 169). */
const COLS = 96, ROWS = 168;
/** Épaisseur du relief, en part de la hauteur de la photo ; place gardée autour pour ce qui dépasse en tournant. */
const DEPTH = 0.2, MARGIN = 0.16;

const VERTEX = `
attribute vec3 point; attribute vec2 slope;
uniform vec4 turn; uniform vec3 form; uniform vec2 light;
varying vec2 uv; varying float lit;
void main() {
  uv = point.xy; lit = clamp(1. + dot(slope, light), .74, 1.22);
  vec3 q = vec3((point.x - .5) * form.x, .5 - point.y, (point.z - .5) * ${DEPTH});
  q = vec3(q.x * turn.x + q.z * turn.y, q.y, q.z * turn.x - q.x * turn.y);
  q = vec3(q.x, q.y * turn.z - q.z * turn.w, q.z * turn.z + q.y * turn.w);
  gl_Position = vec4(vec2(q.x / form.x, q.y) * form.y / (1. - q.z * form.z), 0., 1.);
}`;
/* Les montants de la porte : même découpe que .porte-vue dans globals.css (la tête dépasse de 9 %, le corps s'arrête aux côtés). */
const FRAGMENT = `
precision mediump float;
uniform sampler2D photo; uniform vec3 door; varying vec2 uv; varying float lit;
void main() {
  vec4 c = texture2D(photo, uv);
  float x = uv.x * door.x + door.y, y = uv.y * 1.16 - .16, past = max(-x, x - 1.) - .09 * (1. - clamp((y - .28) / .2, 0., 1.)) - door.z;
  gl_FragColor = vec4(min(c.rgb * lit, c.a), c.a) * (1. - smoothstep(-.004, .004, past));
}`;

const loaded = (src: string) => new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });

/** Prépare le relief d'une photo (`data-carte` donne sa carte). `null` : ce navigateur ne sait pas faire, la photo reste à plat. */
export async function relief(img: HTMLImageElement): Promise<Relief | null> {
  try {
    const [map] = await Promise.all([loaded(img.dataset.carte!), img.decode?.()]);
    return img.isConnected && img.naturalWidth ? build(img, map) : null;
  } catch { return null; }
}

function build(img: HTMLImageElement, map: HTMLImageElement): Relief | null {
  const canvas = document.createElement("canvas"), gl = canvas.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl) return null;
  const program = gl.createProgram()!;
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(program, s); }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  // Les points : place dans la photo, profondeur, et pente (pour la lumière).
  const sheet = document.createElement("canvas"), pen = sheet.getContext("2d")!, n = COLS + 1;
  sheet.width = n; sheet.height = ROWS + 1;
  pen.drawImage(map, 0, 0, n, ROWS + 1);
  const px = pen.getImageData(0, 0, n, ROWS + 1).data, near = new Uint8Array(n * (ROWS + 1));
  for (let c = 0; c < near.length; c++) near[c] = px[c * 4];
  const points = new Float32Array(near.length * 5), cells = new Uint16Array(COLS * ROWS * 6);
  for (let j = 0, c = 0, k = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++, c++) {
    points[k++] = i / COLS; points[k++] = j / ROWS; points[k++] = near[c] / 255;
    points[k++] = (near[i ? c - 1 : c] - near[i < COLS ? c + 1 : c]) / 255; points[k++] = (near[j ? c - n : c] - near[j < ROWS ? c + n : c]) / 255;
  }
  // Les carreaux du fond d'abord, ceux de devant ensuite : en tournant, la poitrine passe devant le dos, et jamais l'inverse.
  // Rangés par casiers de profondeur (256), en deux passages : un téléphone modeste n'y passe que quelques millisecondes.
  const shelf = new Uint32Array(257);
  for (let c = 0; c < COLS * ROWS; c++) shelf[near[c + Math.floor(c / COLS)] + 1]++;
  for (let d = 0; d < 256; d++) shelf[d + 1] += shelf[d];
  for (let c = 0; c < COLS * ROWS; c++) {
    const a = c + Math.floor(c / COLS), k = shelf[near[a]]++ * 6;   // deux triangles : a, a+1, a+n puis a+1, a+n+1, a+n
    cells[k] = a; cells[k + 1] = cells[k + 3] = a + 1; cells[k + 2] = cells[k + 5] = a + n; cells[k + 4] = a + n + 1;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, cells, gl.STATIC_DRAW);
  for (const [name, size, at] of [["point", 3, 0], ["slope", 2, 12]] as const) { const a = gl.getAttribLocation(program, name); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, size, gl.FLOAT, false, 20, at); }
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  for (const edge of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, edge, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const [turn, form, light, door] = ["turn", "form", "light", "door"].map((u) => gl.getUniformLocation(program, u)), ratio = img.naturalWidth / img.naturalHeight;

  // Le dessin se pose exactement sur la photo, avec une marge tout autour. Dans une porte, c'est la feuille de style qui le
  // place (.porte-vue > .en-relief) : il suit la porte quand elle s'élargit sous la souris.
  const frame = img.closest<HTMLElement>(".porte-vue"), jambs = { scale: 0, left: 0.5 };
  let sized = false;
  const fit = () => {
    const w = img.offsetWidth, h = img.offsetHeight, sharp = Math.min(window.devicePixelRatio || 1, 2), full = 1 + 2 * MARGIN;
    sized = w > 0 && h > 0;
    if (!sized) return;   // animal caché à cette largeur d'écran
    // Où est la photo entre les montants : sa largeur, puis son bord gauche, en largeurs de porte.
    if (frame) { jambs.scale = w / frame.clientWidth; jambs.left = 0.5 + new DOMMatrix(getComputedStyle(img).transform).e / frame.clientWidth; }
    else Object.assign(canvas.style, { left: `${img.offsetLeft - w * MARGIN}px`, top: `${img.offsetTop - h * MARGIN}px`, width: `${w * full}px`, height: `${h * full}px` });
    canvas.width = Math.round(w * full * sharp); canvas.height = Math.round(h * full * sharp);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  const show = (on: boolean) => { canvas.style.visibility = on ? "visible" : "hidden"; img.style.visibility = on ? "hidden" : ""; };
  canvas.setAttribute("aria-hidden", "true"); canvas.className = "en-relief";
  show(false); img.after(canvas); fit();
  const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
  sizes?.observe(img); window.addEventListener("resize", fit);
  let over = false;
  const stop = () => { if (over) return; over = true; sizes?.disconnect(); window.removeEventListener("resize", fit); show(false); canvas.remove(); gl.getExtension("WEBGL_lose_context")?.loseContext(); };
  // Le téléphone peut reprendre la mémoire graphique quand l'onglet dort : la photo revient, à plat.
  canvas.addEventListener("webglcontextlost", stop);
  return {
    draw(p) {
      if (over || !sized) return;
      const y = (p.yaw * Math.PI) / 180, x = (p.pitch * Math.PI) / 180;
      gl.uniform4f(turn, Math.cos(y), Math.sin(y), Math.cos(x), Math.sin(x));
      gl.uniform3f(form, ratio, 2 / (1 + 2 * MARGIN), p.near);
      gl.uniform2f(light, p.light[0], p.light[1]);
      gl.uniform3f(door, jambs.scale, jambs.left, frame ? (p.out ?? 0) * 0.6 : 9);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES, cells.length, gl.UNSIGNED_SHORT, 0);
      show(true);
    },
    rest() { if (!over) show(false); },
    stop,
  };
}
