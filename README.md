# Mueller Family History

The home for the family history: an **interactive family tree**, a **wiki page for every person**,
**stories** linked to the people and places they involve, and a **playable map** that runs the years
forward and shows where everyone was.

A static site (plain HTML/CSS/JS, in `public/`) on **Vercel**. The history itself lives in versioned data files. What the
family adds (notes, approvals, answers to contradictions, photo details) lives in a free **Neon Postgres** database in the same
Vercel account, so every device shows the same thing and nothing is kept in a browser. See *The family database*.

The menu is People, Stories, Places, Documents, Map and Tasks (Needs proof, Add context, Approvals, Contradictions, Names and dates, Progress). The site name opens the family tree.
It is set in `NAV` in `js/ui.js`.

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
| `photos.html` | Archive photos that are missing a person, place, date or description, one large photo at a time with a form under it. Answers save to the family database. |
| `approvals.html` | Every person, story and place page and whether someone has verified it, and the log of notes on what is wrong. Both save to the family database. |
| `proof.html` | Needs proof: every statement with no source or only one, a single person, story, place or photo at a time. Built from the confidence levels, so it updates itself. |
| `restructure.html` | Contradictions: every place the documents disagree, each side’s documents linked, and the picture and file questions one tap can settle. Answers save to the family database. |
| `checks.html` | Names and dates: photos and documents whose removed copies had a different name or year, each with its picture. Answers save to the family database. |
| `progress.html` | Progress: what is open on each task, what the files still need, and what was finished this month and all time. Approvals, notes and new answers need a sign-in. |

Hovering or focusing any person's name shows a short biography (`js/names.js`, text in `data/names.js`).

## The content

The history comes from two places: the family's 84-slide deck, and the family archive, a private
drive of about 5,700 files. Neither is in this repo. The site never reads either at runtime.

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
| `checks.js` | The questions on `checks.html`, the files each one covers, and the ones already settled. A question with `con` is shown on `restructure.html` instead, under that heading. Use it when one tap settles the question and every picture can be shown. `set` on an option says what it changes, and `check` on a file is the Add context doubt the answer clears. New pictures are in `public/photos/check/`. |
| `progress.js` | What has been finished and on which day, for `progress.html`. Made by `node scripts/progress.mjs` from the Git history. Run it before every push that changes `public/data/`, never edit it by hand. |
| `photo-list.js` | The files on `photos.html` (Add context). `type` picks the form (`photo` if left out, `ai`, `record`, `news`, `map`, `book`), `ex` holds that form's answers, and `fresh` marks a file not in the catalog yet, with its number set aside. For the others: catalog details, and each file's name and folder before and now. Pictures are in `public/photos/list/`, by file number. |
| `documents.js` | The document behind each source, by archive file number: title, kind, pictures and text. Files are in `public/documents/`. |
| `reviews.js` | Pages the family has verified and notes that have been dealt with, from `family-review.json` |

### Confidence

Each source is `[archive item, "proof" or "mention", what it says, origin, type]`. The level is worked out
in `js/evidence.js` and never stored, so adding a source updates it.

- **High**: one source that proves it alone (a record, or a picture with the names written on it), or three different sources.
- **Moderate**: two different sources.
- **Low**: one source.

- **No source yet**: nothing counts for it. It appears first on the Needs proof page.

**The slides, the family log and the family's other write-ups are never evidence.** They retell other documents. They are listed in
`window.FH.retellings` at the top of `evidence.js`; add any new write-up there. They stay in a statement's `src` as leads, but the site
does not count them, and a disagreement with only a write-up is not a contradiction: follow the document.

Sources with the same origin count once. Memories are never proof alone. Where sources
disagree, the statement carries a note.

### What stays off the site

Interview recordings, identity and service numbers, and contact details or health information about living
people. Home movies stay in the archive too. **Check this before every commit: the website and this repository are both public.**

## The family database

Anyone can read the site. Seeing or saving notes, approvals, answers and photo details takes the family code, entered once on each device. It is one shared code, not accounts, like `new-zealand-trip` and `ironman-tracker`.

| File | What it does |
|---|---|
| `public/js/store.js` | The only code that talks to the database. Pages read with `FH.store.all(kind)` and save with `FH.store.sync(kind, map)`. It checks for changes every 4 seconds while someone is using the page. |
| `api/data.mjs` | Reads and saves. Every request checks that the device is signed in. |
| `api/session.mjs` | Checks the family code, limits wrong guesses, and starts or ends the session cookie. |
| `db/schema.sql` | `entries` holds the current version of each thing; `history` keeps every version ever saved, so an overwritten answer can be found. |

**Settings** (Vercel → family-history → Settings → Environment Variables; redeploy after a change):

- `DATABASE_URL`: set by Vercel when the database `family-history-db` was connected (Storage tab, Neon, Free plan).
- `SESSION_SECRET`: a long random string. Changing it signs everyone out.
- `FAMILY_CODE`: the shared code. Capitals, spaces and dashes don't matter. Changing it signs every device out.

The Vercel project must keep the framework preset "Other". There is no build step: `public/` is served as it is, and `api/` runs as functions.

This repo is public. Never commit the original slides, file lists from the archive, or anything with private numbers, addresses or codes in it. Deleting a file later does not remove it from the history.

### Reading what the family saved

In Claude Code, `/refresh-context` does all of this (`.claude/skills/refresh-context/SKILL.md`). By hand:

```
node --env-file=.env.local scripts/get-saved.mjs archive-log/saved/website --for website
node --env-file=.env.local scripts/get-saved.mjs archive-log/saved/files --for files
```

`.env.local` needs only the `DATABASE_URL` line. Get it with `npx vercel env pull .env.local`, or copy the line privately from a computer that has it.

**Two computers, two lists.** The website and the family's files are updated separately, so each answer is tracked for both. `sync/website.json` and
`sync/files.json` record what each side has applied (ids and times only), and `scripts/mark-done.mjs` adds to them. An answer used on the website stays on the
files list until the computer with the files applies it. `sync/settled-questions.json` keeps settled questions in full for the same reason.
`scripts/photos-to-site.mjs` puts photo answers on the website from a computer without the archive.

This writes `family-answers.json`, `family-review.json`, `photo-updates.json` and `catalog-answers.json`, holding only what that side has not applied yet, and changes
nothing. Apply them as described below. The "Download a copy" buttons on the site make the same files.
Keep them in `archive-log/`, which is never pushed: notes can mention living people.

## Run it locally

```
npm install
npx vercel env pull .env.local
node --env-file=.env.local scripts/dev.mjs     # http://localhost:3000
```

This uses the real database. Add `FAMILY_CODE` and `SESSION_SECRET` (32 or more characters) to `.env.local` first; they can be any values for local use.

## Adding to the record

The data files are plain JS and can be edited by hand, with no build step.

- **A person**: add to `people.js`, keeping `parentIds` and `childIds` in step, and give them a line in `names.js`.
- **Voice**: write like the family log and slides. Plain past tense, short factual sentences, ages and asides in parentheses, "according to Suzie" or
  "Eileen said" for memories, "it is likely" when unsure. No em dashes anywhere, no semicolons, no dramatic openings. Quotes stay word for word.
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
born in 1921 never appears on the map in 1902, and nobody shows up after they died, except burials,
which are allowed to.

### Applying `family-answers.json`

It comes from the database (see *Reading what the family saved*): `choice` is the side picked and `answer` is anything typed. For each answer, correct every place
that states the fact (`people.js` holds the dates). Move the statement's `c` and `q` to `r` with `"rk":"answered"`, saying what the family
confirmed and what the other documents say. Add the answer as a source, `[null, "mention", "Family: ...", "family-research", "memory"]`,
then move the question from `questions` to `answered`. Leave "not sure" answers open. If an answer goes against a stronger
document, ask first.

### Applying a review file

On any person, story or place page, highlighting words offers **Revise** and **Incorrect** and a box for a note
(`js/notes.js`). Notes and approvals save to the family database; `scripts/get-saved.mjs` writes them to
`family-review.json`. To apply them:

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

`photo-updates.json` updates the archive (the catalog, the file names and the permanent change log) and `data/photo-list.js`. The script is `archive-log/site-build/apply_photo_updates.py`, kept out of this repo.

1. Show the plan, which changes nothing: `python3 archive-log/site-build/apply_photo_updates.py photo-updates.json --site public --root "<archive folder>" --keep-folders`
2. Look at every line marked `!!`, then run it again with `--apply`. If a run is cut off, use `--recover`.
3. Read the new notes in `photo-list.js` before pushing. They become public.
4. Push. The page then clears the answers that were applied. Photos with nothing missing leave the list.

The family keeps its own folders, so always use `--keep-folders`. Without it the script can move photos to other folders.

Edit `photo-list.js` only this way. The scripts that first built it would drop the record of what has been applied.
New photos on the list must be from before 1970, apart from ones the site already shows. Leave out anything showing private
documents, medical care or undressed children.

### Applying new files

`new-files.json` holds what the family added about files that are not in the archive catalog yet (`fresh` in `photo-list.js`).

1. Skip anything marked `notFamily`, and tell the family which ones they are.
2. For each other file, add a catalog entry under its number `n`, using `changes` over what `photo-list.js` already says. `type` and `extra.kind` give the
   catalog's Type. Put `extra` and `note` in "Check this" or the matching column. Then rename the file to `newName`, with _02, _03 and so on
   if that name is taken, and log it. In `photo-updates.json`, `type` and `extra` can also be filled in for older files: add those to the entry by hand.
3. In `photo-list.js`, take out `fresh` and put in the new name and details, with `upd` set to the time. Read it before pushing, because it becomes public.

### Applying catalog answers

`catalog-answers.json` holds the answers from the Names and dates tab. Do this whenever the saved answers are read, so the archive catalog and the site stay the same.

1. Read each entry in `read` first. These were typed, or picked without a set change. For each file, fill in `changes`
   (`people` as `{"from": [...], "to": [...]}`, `date` as `{"from": "...", "to": "..."}`, `desc` the same way), then move its files into `photos`.
   Spell people the way the catalog does. Leave "Not sure" answers in `read`: those questions stay open.
2. Show the plan: `python3 archive-log/site-build/apply_photo_updates.py archive-log/saved/catalog-answers.json --site public --root "<archive folder>" --keep-folders`.
   Look at every line marked `!!`, then run it again with `--apply`. This updates the catalog, the answer column on its "Names to check"
   and "Years to check" sheets, the change log and `photo-list.js`. It does not rename or move files.
3. Correct the same fact anywhere else on the site: `photos.js`, `documents.js`, `evidence.js`, `people.js`. Add the answer as a source, as for a contradiction.
4. Run `node scripts/settle-checks.mjs archive-log/saved/catalog-answers.json`, which moves the answered questions to "Already settled".
   Read what it moved before pushing. The answers become public.
5. Look at the pages, then push.

## What's not here yet

- Generations 3 and 4 are fullest along the EH Mueller line.
- Home movies are on the drive but not on the site.
- Living relatives have dates and family links only, deliberately.
