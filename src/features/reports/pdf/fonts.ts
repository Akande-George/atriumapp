import "server-only";
import path from "node:path";
import { Font } from "@react-pdf/renderer";

/** Complete font files. Ones split by language lose punctuation and Yoruba letters. */
const fontFile = (name: string) => path.join(process.cwd(), "assets/fonts", name);

export const BODY_FONT = "Inter";
export const DISPLAY_FONT = "Anton SC";

Font.register({
  family: BODY_FONT,
  fonts: [
    { src: fontFile("Inter_400Regular.ttf"), fontWeight: 400 },
    { src: fontFile("Inter_600SemiBold.ttf"), fontWeight: 600 },
  ],
});
Font.register({ family: DISPLAY_FONT, src: fontFile("AntonSC_400Regular.ttf") });
// Words stay whole, so they can be copied and searched.
Font.registerHyphenationCallback((word) => [word]);

type Position = { xAdvance: number; xOffset: number };
type LoadedFont = { layout: (...input: unknown[]) => { positions: Position[] } };

/**
 * @react-pdf/renderer 4.9.2 almost ignores the sideways shift that puts a tone mark over its letter, so ẹ́ came out as
 * ẹ with a mark beside it. Spacing works, so the shift is moved into the spacing of the glyph before and the mark itself.
 * If a later release fixes this, nothing is left to move and this can go.
 */
function placeMarks(font: LoadedFont): void {
  const layout = font.layout.bind(font);
  font.layout = (...input) => {
    const run = layout(...input);
    // The font library may reuse what it returns, so this works on copies.
    const positions = run.positions.map((position) => Object.assign(Object.create(Object.getPrototypeOf(position)), position) as Position);
    for (let index = 1; index < positions.length; index++) {
      const { xOffset } = positions[index];
      positions[index - 1].xAdvance += xOffset;
      positions[index].xAdvance -= xOffset;
      positions[index].xOffset = 0;
    }
    run.positions = positions;
    return run;
  };
}

let ready: Promise<void> | null = null;

/** Call before making a PDF. The fonts are read once and kept. */
export function prepareFonts(): Promise<void> {
  ready ??= Promise.all(
    [BODY_FONT, DISPLAY_FONT].flatMap((family) =>
      Font.getRegisteredFonts()[family].sources.map(async (source) => {
        await source.load();
        placeMarks(source.data as unknown as LoadedFont);
      }),
    ),
  ).then(
    () => undefined,
    (error) => {
      ready = null;
      throw error;
    },
  );
  return ready;
}
