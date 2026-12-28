# Mueller Family History

The home for the family history: an **interactive family tree**, a **wiki page for every person**,
**stories** linked to the people and places they involve, and a **playable map** that runs the years
forward and shows where everyone was.

A static site (plain HTML/CSS/JS, in `public/`) served by **Next.js** on **Vercel**, gated behind a
single shared family passphrase. Same shape as `honeymoon-research` and `fantasy-football-stats` in
this folder — **minus the database**, since nothing here is collaboratively edited: the content lives
in versioned data files, not in Postgres. If the site ever grows comments, corrections, or
family-uploaded photos, that's when to add Postgres back (see *Where a database would go*, below).

| Page | What it does |
|---|---|
| `index.html` | The family tree: one column per generation, couples on a single card. Hover any card to trace its line; search jumps to a person, by any name they used. |
| `person.html?id=eh-mueller` | One person: facts, other names, biography, close family, stories, places, tags and photographs, each statement with its confidence. |
| `stories.html` / `story.html?id=civil-war` | The narrative sections of the history, each linked to its people, places, tags and photos. |
| `places.html` / `place.html?id=mueller-farm` | Every place: who was there, when, and how sure we are. |
| `map.html` | The playable map. Press play and the year advances. |
| `people.html` | Everyone in one sortable, filterable table. |
| `tags.html` | One subject and everything it connects. Not in the menu; the tags on each page link to it. |
| `confidence.html` | How confidence works, and every point where sources disagree. |
| `document.html` / `document.html?id=2351` | Every document behind the confidence levels, and one document to read, with where the site uses it. The "View document" links open these. |
| `photos.html` | Archive photos that are missing a person, place, date or description, one large photo at a time with a form under it. Answers export as `photo-updates.json`. |
| `approvals.html` | Every person, story and place page and whether someone has verified it, the log of notes on what is wrong, and one export for both. |
| `restructure.html` | Contradictions: every place the documents disagree, each side’s documents linked, with an export of the answers. |

Hovering or focusing any person's name shows a short biography (`js/names.js`, text in `data/names.js`).

## The content

The history comes from two places: the 84-slide deck in `knowledge/`, and the family archive, a private
drive of about 5,700 files that is **not** in this repo. The site never reads either at runtime.

| File in `public/data/` | Holds |
|---|---|
| `people.js` | Names, dates and relationships |
| `places.js` | Places, and presence records: these people were here between these years |
| `stories.js` | Titles, summaries and links between people, places and photos |
| `evidence.js` | The text of every biography and story, sentence by sentence, with its sources |
| `names.js` | Other names and the one-line biographies |
| `photos.js` | Captions and who is pictured; files are in `public/photos/` |
| `tags.js` | Archive subjects for each person, story and place |
| `questions.js` | The contradictions, and the ones already answered |
| `photo-list.js` | The photos on `photos.html`: catalog details, and each file's name and folder before and now. Pictures are in `public/photos/list/`, by file number. |
| `documents.js` | The document behind each source, by archive file number: title, kind, pictures and text. Files are in `public/documents/`. |
| `reviews.js` | Pages the family has verified and notes that have been dealt with, from the `family-review.json` they export |

### Confidence

Each source is `[archive item, "proof" or "mention", what it says, origin, type]`. The level is worked out
in `js/evidence.js` and never stored, so adding a source updates it.

- **High**: one source that proves it alone (a record, or a picture with the names written on it), or three different sources.
- **Moderate**: two different sources.
- **Low**: one source.

Sources with the same origin count once. The family's trees, notes, write-ups and slides share one origin
because they were built from each other. Memories and family research are never proof alone. Where sources
disagree, the statement carries a note.

### What stays off the site

Interview recordings, identity and service numbers, and contact details or health information about living
people. Home movies stay in the archive too. **Check this before every commit: the passphrase protects the website, not this repository.**

## Deploy on Vercel (one-time setup)

1. **Import the repo.** Vercel dashboard → **Add New → Project** → select `family-history`. The
   framework preset should auto-detect as **Next.js** — if the project was imported back when this
   repo was just a README, it may say "Other"; fix it under **Settings → General → Build and
   Deployment**.
2. **Set the passphrase.** Project → **Settings → Environment Variables** → add **`FAMILY_CODE`**
   with whatever passphrase the family will use. Add it to **Production, Preview, and Development**.
   Anyone with the link *and* this passphrase can read the archive; everyone else gets the sign-in
   page.
3. **Deploy.** The first deploy runs automatically on import. If you added `FAMILY_CODE` after that
   first deploy, hit **Redeploy** — environment variables only apply to new deployments.

There's no database to attach and no cron to configure, so that's the whole setup.

**If `FAMILY_CODE` isn't set**, every request redirects to the sign-in page and every passphrase is
rejected — the site fails closed, on purpose. The sign-in page says so rather than letting people
guess.

### How the gate works

`src/middleware.ts` checks a cookie on every request — pages, data files, photos, everything except
the sign-in page itself and the login endpoint. `src/app/api/login/route.ts` sets that cookie after a
correct passphrase; `/api/logout` clears it (the "Sign out" link in the footer). The cookie holds a
SHA-256 hash of the passphrase, never the passphrase itself, and is `httpOnly` + `secure` in
production. It's Web Crypto rather than `node:crypto` because middleware runs on the Edge runtime,
where the Node built-ins aren't available.

It's one shared passphrase, not accounts — appropriate for a family archive, but worth knowing: it
keeps the record off the public web, and it is not a permission system. Everyone who gets in sees
everything, including pages for living relatives.

## Run it locally

```
npm install
FAMILY_CODE=whatever npm run dev     # http://localhost:3000, sign in with "whatever"
```

Without `FAMILY_CODE` set, you'll be stuck at the sign-in page — that's the gate working.

## Adding to the record

The data files are plain JS and can be edited by hand, with no build step.

- **A person**: add to `people.js`, keeping `parentIds` and `childIds` in step, and give them a line in `names.js`.
- **A sentence in a biography or story**: add `{"t": "...", "src": [...]}` to the right entry in `evidence.js`.
- **A place and who was there**: add to `window.FH.places`, then to `window.FH.presence`, with sources.
- **A document**: every source needs an entry in `documents.js`, or its link has nothing to open. Look at every page first,
  then put pictures (`<number>-<page>.jpg`, metadata removed) or text (`<number>.txt`) in `public/documents/`. Paint over private
  details in the picture itself and set `cut`. If too much is private, leave the file out and set `only`, which shows just the
  facts the site uses. Interviews, home movies and lists of living relatives are always `only`.
- **A contradiction**: when documents disagree, put `c` (what disagrees) and `q` (the question's id) on the statement, which shows a "!",
  and add the question to `questions.js` with every document on each side. A settled note uses `r` instead of `c`, with `rk`:
  `"answered"` (the family said), `"fixed"` (the documents settle it) or `"limit"` (likely, but not proven). No "!" is shown.
- **A photo**: put it in `public/photos/` with its metadata removed, and add it to `photos.js`.

Group presence records ("the family summered here, 1902–1925") don't need per-person date-fiddling:
`FH.clampToLife` in `public/js/core.js` trims every record to each person's own lifespan, so a child
born in 1921 never appears on the map in 1902, and nobody shows up after they died — except burials,
which are allowed to.

### Applying `family-answers.json`

The Contradictions page exports it: `choice` is the side picked and `answer` is anything typed. For each answer, correct every place
that states the fact (`people.js` holds the dates). Move the statement's `c` and `q` to `r` with `"rk":"answered"`, saying what the family
confirmed and what the other documents say. Add the answer as a source, `[null, "mention", "Family: ...", "family-research", "memory"]`,
then move the question from `questions` to `answered`. Leave "not sure" answers open. If an answer goes against a stronger
document, ask first.

### Applying a review file

On any person, story or place page, highlighting words offers **Revise** and **Incorrect** and a box for a note
(`js/notes.js`). Notes and approvals stay in that browser until someone exports `family-review.json` from
`approvals.html`. To apply one:

1. For each entry in `notes`, find the words in `quote` (with `context` and `section` around them) in the data files,
   check the note against the sources, and correct every place that says the same thing. The note is itself a source:
   `[null, "mention", "...", "<name>-memory", "memory"]`, unless it points to a record.
2. Copy the note into `notes` in `data/reviews.js`, keeping its `id`, `page` and `quote`, and add `status`
   (`"updated"`, `"kept"` or `"question"`), `was` and `now` (the exact words on the page, for `"updated"`), `reply`
   (one sentence: what changed and why) and `updated` (the time, as an ISO date).
3. Copy each entry in `approved` into `approved` in `data/reviews.js` as `"page": { when, print }`, unless it is `withdrawn`.
   Keep `print` as it is: a page whose words have changed since will ask to be verified again.

This file is public. Leave out anything in a note about living people's health, addresses or contact details.
The page then shows the note, what it said and what it says now, and asks for another look.

### Applying photo updates

`photo-updates.json` updates the archive on the drive (the catalog, the file names, the folders and the permanent change
log) and
`data/photo-list.js`. The script is `archive-log/site-build/apply_photo_updates.py`, kept out of this repo.

1. Show the plan, which changes nothing: `python3 archive-log/site-build/apply_photo_updates.py photo-updates.json --site public`
2. Look at every line marked `!!`, then run it again with `--apply`. If a run is cut off, use `--recover`.
3. Read the new notes in `photo-list.js` before pushing. They become public.
4. Push. The page then clears the answers that were applied. Photos with nothing missing leave the list.

Photos in the inbox or in a person's Photos folder are also refiled when their details change: by story or event first, then
place, then person. Albums, places, topics, references and event sets stay together. The script's `EVENTS`, `PLACES`, `OWN`
and `FAMILY` lists say what points to each folder. Every move goes in the change log.

Edit `photo-list.js` only this way. The scripts that first built it would drop the record of what has been applied.
New photos on the list must be from before 1970, apart from ones the site already shows. Leave out anything showing private
documents, medical care or undressed children.

## What's not here yet

- Generations 3 and 4 are fullest along the EH Mueller line.
- Home movies are on the drive but not on the site.
- Living relatives have dates and family links only, deliberately.

### Where a database would go

If the family should be able to *contribute* — corrections, comments on photos, "that's actually
Aunt Eileen," uploaded scans — that's the point where this needs Postgres, and the pattern to copy is
`honeymoon-research` in this folder: Vercel → Storage → Create Database → Postgres (Neon) → Connect
to Project, Prisma schema, one API route. Until then, data files in git are a better archive: they
diff, they review, and they can't be silently overwritten.
