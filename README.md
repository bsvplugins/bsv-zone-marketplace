# Marketplace kit for the BSV Zone catalogue

Run your own marketplace for videos, music, ebooks and files on Bitcoin SV, under your own name and design. Your site reads the same shared, on-chain catalogue as [bsv.zone](https://bsv.zone). Creators are paid directly in BSV on every sale, and you can add your own fee on top.

This is the full website that BSV Zone runs, released under the GNU Affero General Public License v3 (see `LICENSE`). The BSV Zone name and logos are **not** licensed to you: use your own.

## How it works

- **Shared catalogue.** Listings, prices and payment splits are recorded on the BSV blockchain and indexed by the BSV Zone overlay. Your site reads them through the BSV Zone API and overlay.
- **Your site, your responsibility.** You run your site, write its terms, privacy policy and legal contacts, and answer for what it shows and the laws where you operate.
- **Moderation.** Listings that BSV Zone moderators remove are hidden by the API and overlay your site reads, so takedowns apply to your site automatically. The signed moderation feed at `https://api.bsv.zone/feed/moderation` lists them all if you build your own front end. You must honour removals for child safety, terrorism, intimate images, illegal content and malware within 24 hours. You can also hide more listings on your own site (Site admin › Hidden on this site).
- **Selling.** Paid files are encrypted, and the BSV Zone key service releases the key once a buyer has paid. To sell through it, apply at [bsv.zone/operators](https://bsv.zone/operators) and wait for approval. BSV Zone keeps its 1% platform fee; your fee (up to 10%) is added on top of the price and paid to your wallet in the same transaction. Collect it from Library › Earnings on your site.

## Set up

You need Node.js 22 or later, or Docker.

1. **Apply** at [bsv.zone/operators](https://bsv.zone/operators) with the wallet that will receive your fee. Choose a short ID (for example `my-market`) and give your site's https address. Wait until your application shows "Approved".
2. **Configure.** Copy `.env.example` to `.env` and fill it in. At least:
   - `NEXT_PUBLIC_OPERATOR_ID`: your approved ID.
   - `NEXT_PUBLIC_SITE_NAME`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_APP_ORIGINATOR` (your domain, e.g. `example.com`).
   - `OPERATOR_ADMIN_KEYS`: the identity keys (66 characters, 02… or 03…) of the wallets allowed to change your site's pages.
3. **Brand it.** Once the site is running, open `/admin` with an admin wallet and use **Branding**. You can:
   - upload your logo and browser icon;
   - choose every colour: page, cards, text, borders, buttons, links and each section;
   - pick fonts or upload your own (served from your site, never a font service);
   - choose a button shape;
   - keep, remove or replace each home page banner's artwork;
   - add your own CSS.

   A live preview shows the result and warns about text that would be hard to read. Saving applies the look at once, with no rebuild. For the app icons and social sharing images, replace the files in `apps/web/public/app-icons` and `apps/web/public/social`.
4. **Run it.**
   - Docker: `docker compose up -d --build` (your pages are kept in the `site-data` volume).
   - Or: `npm ci && npm run build && npm start` (pages are kept in `OPERATOR_DATA_DIR`, default `./data`).
   Put it behind HTTPS at the address you registered: the BSV Zone API only accepts browsers from approved addresses.
5. **Write your pages.** In `/admin`, Write your **Terms of use**, **Privacy policy** and **Legal contacts and notices**, and add any other pages (they appear at `/p/<address>`). You can change or delete them at any time. Until you write them, those addresses say they have not been published yet. Have a lawyer check them.

## What your visitors sign

Buyers and creators still create a profile and sign the BSV Zone catalogue Terms, because everything they publish and buy goes through the shared catalogue and the BSV Zone key service. Your own terms sit alongside them and cover your site.

## Your obligations under the AGPL

If you change this code and run it for the public, you must offer your visitors the source code of your version. Set `NEXT_PUBLIC_SOURCE_URL` to where it is published; the footer of your legal pages links to it.

## Not legal advice

Nothing here is legal advice. You are responsible for complying with the laws that apply to your marketplace.
