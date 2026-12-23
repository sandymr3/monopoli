/** Who made what this game is made of. On its own, because the list of photos is long and rarely read. */
import type { ReactNode } from 'react';
import { PHOTO_CREDITS, photoPage } from '../art/credits.ts';
import { SIGHTS } from '../art/photos.ts';
import { TITLE } from '../brand.ts';
import { closeDialog } from '../store/ui.ts';
import { Dialog } from './Dialog.tsx';

const Away = ({ to, children }: { to: string; children: ReactNode }) => <a className="text-ink underline decoration-edge underline-offset-3 hover:decoration-ink" href={to} target="_blank" rel="noreferrer">{children}</a>;

/** Every photo once, under the first name it stands behind. */
const PHOTOS = Object.keys(PHOTO_CREDITS).map((file) => ({ file, place: Object.keys(SIGHTS).find((name) => SIGHTS[name]!.file === file)! }));

export function CreditsDialog() {
  return (
    <Dialog id="credits" title="Credits" width="34rem" onClose={closeDialog}>
      <div className="space-y-3 text-soft">
        <p>{TITLE} is an original game in the long tradition of property-trading board games. It isn’t affiliated with or endorsed by the maker of any of them.</p>
        <p>The board, its drawings, the portraits, tokens and dice were made for this game.</p>
        <p>Dice, card and chip sounds by <Away to="https://kenney.nl">Kenney</Away> (public domain, CC0).</p>
        <p>Icons by <Away to="https://lucide.dev">Lucide</Away> (ISC licence).</p>
        <p>Type: <Away to="https://www.brailleinstitute.org/freefont/">Atkinson Hyperlegible Next</Away> by the Braille Institute, <Away to="https://fonts.google.com/specimen/Bricolage+Grotesque">Bricolage Grotesque</Away> and <Away to="https://fonts.google.com/specimen/Sofia+Sans+Condensed">Sofia Sans Condensed</Away> (SIL Open Font License).</p>
        <p>Players find each other through public Nostr relays, using <Away to="https://github.com/dmotz/trystero">Trystero</Away> (MIT licence). After that, the game runs directly between your browsers.</p>
      </div>
      <h3 className="mt-6 mb-1 text-[16px] text-note" id="photos">Photos</h3>
      <p className="text-soft">Thank you to the photographers, who share these under the <Away to="https://creativecommons.org/licenses/by/2.0/">Creative Commons Attribution 2.0</Away> licence. For this game the photos were cropped, their skies were cut out, some of the ground was extended, the colours were adjusted, and lettering on one plane was painted over. The skylines under the arch are made from them too. None of the photographers endorses the game.</p>
      <ul className="mt-3 divide-y divide-line text-[14px] text-soft" aria-labelledby="photos">
        {PHOTOS.map(({ file, place }) => {
          const [title, by, page] = PHOTO_CREDITS[file]!;
          return (
            <li key={file} className="py-2">
              <b className="block font-semibold text-ink">{place}</b>
              <span className="break-words"><Away to={photoPage(page)}>{title}</Away> by {by}{file === 'nagpur' && '. © Sankara Subramanian C (www.beontheroad.com)'}</span>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
