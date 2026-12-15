# Dingo

Notes, lists, voice memos, photos, mind maps and PDFs in one liquid glass app for the browser, kept in your own Google Drive. Install it on a phone or PC, sign in with Google, and everything is there.

Made by **Musah Abubakar Sadik - Joe Vardy**, Techloom Ghana.

## What it does

- Notes, to-do lists, mind maps, voice notes, photo notes, folders, themes and a thought of the day
- Files and PDFs: open, find, night mode, read aloud, fill and sign, combine, split, reorder, crop, compress, convert to and from pictures and text
- Scan paper into a PDF with the camera; scan or make QR codes
- Settings as in Artefact: appearance, wallpapers, glass, home categories, shortcuts, reading, app lock and library export
- Installed, it keeps a copy on the device: it opens at once, works without internet, and syncs when you’re back online (at your first touch, as Google requires). A browser tab keeps none
- Share photos, files, links and words to it from other apps (Android)
- Search finds words inside PDFs too, and opens them at the right page
- A recycle bin that holds deleted notes and files for 30 days
- Everything is done in the browser. There is no server: your content goes only to your own Drive

## Run it

Node 20 or newer, nothing to install:

    npm start      # http://localhost:5173/app/
    npm test

To use Google sign-in on your own copy, create a Web application client in Google Cloud with the Drive API on, add your address as a JavaScript origin, and put its client ID in `app/js/config.js`. The only Drive permission used is `drive.appdata`: the app's own hidden folder.

## Credits

Dingo is a modified, web version of [Artefact](https://github.com/ArtefactApp/Artefact) by Chethan616. Artefact is built on [PdfCraft for Android](https://github.com/artcraft-android/pdfcraft-android) by the ArtCraft Team and on storytold's PdfCraft, WordCraft, DeckCraft, GridCraft and LightCraft.

Dingo also uses the liquid glass of [Kyant0](https://github.com/Kyant0/AndroidLiquidGlass), bot-avatars by Jakub Antalik, [Lucide](https://lucide.dev) icons, [PDF.js](https://github.com/mozilla/pdf.js), [pdf-lib](https://github.com/Hopding/pdf-lib), [jsQR](https://github.com/cozmo/jsQR), [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator), and the fonts Outfit, Plus Jakarta Sans, Fraunces, DM Serif Display, Doto and Bricolage Grotesque. Details are in [NOTICE](NOTICE).

Dingo is not made or endorsed by the Artefact team.

## Licence

© 2026 Musah Abubakar Sadik - Joe Vardy, Techloom Ghana. Open source under the [MIT License](LICENSE). Parts made by others keep their own licences; see [NOTICE](NOTICE) and [LICENSE-APACHE](LICENSE-APACHE).
