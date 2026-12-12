ANUPAM PAINTS — BLOG EXPANSION PATCH
December 2026

WHAT THIS DOES
--------------
1. Adds 6 new blog posts (3 decorative, 3 specifier/industrial), ~1,100 to
   1,400 words each, dated 27 Nov to 11 Dec 2026 so they sit at the top of
   the index.

2. Writes the 2 missing article bodies. These two posts are currently on
   the blog index but have no article page, so both cards lead to a
   "Post not found" screen:
       - iso-12944-corrosivity-categories-explained
       - india-paint-price-war-2026-what-project-buyers-should-know
   Their title, date, read time, category and image are read from the
   existing index entry, so the card and the article stay in agreement.

3. De-lists the duplicated heat-reflective post. There are currently two
   near-identical posts on the same subject:
       heat-reflective-coatings-buildings-india              (14 Aug) — KEPT
       heat-reflective-roof-coatings-india-summer-temperatures (8 Jul) — REMOVED
   Only the index entry is removed. The article page is left in place, so
   any existing inbound link still resolves rather than 404ing.


HOW TO RUN
----------
    cd ~/Downloads/anupam-paints
    unzip -o ~/Downloads/blog-dec2026.zip
    node install.js --dry          # shows every change, writes nothing
    node install.js                # applies, then re-verifies
    npx next build 2>&1 | tail -5
    git add -A && git commit -m "blog: 6 new posts, fix 2 dead links, de-list duplicate" && git push

It finds the project root itself, so it also works if you extract into a
subfolder and run it from there.


WHAT IT CHECKS
--------------
Before writing:
  - the payload JSON is valid and every post has all required fields
  - no slug in the payload already exists in either file (so re-running
    cannot create duplicates — it skips instead)
  - both insertion points were actually found and the files grew
  - the block being removed contains exactly one post, and the right one
  - no duplicate slugs and no duplicate article keys in the result
  - every post on the index has an article body
  - braces and brackets balance in both files

After writing, it re-reads both files and evaluates the two data
structures as real JavaScript, which is what catches a quote-escaping
mistake that a text diff would not. It also checks that every bold marker
is balanced, every internal link is closed and points at a real route, and
reports the word count of each article.

If verification fails, nothing is left broken — it prints the two cp
commands to restore from the backups.


BACKUPS
-------
Both files are copied to *.bak-<timestamp> before anything is written.
Delete them once the build is green.


FILES
-----
install.js                    the patch
verify.js                     the verification pass (called by install.js)
payload/posts-decorative.json 3 decorative posts
payload/posts-technical.json  3 specifier posts
payload/posts-recovery.json   the 2 missing article bodies


NOT DONE — WORTH A LOOK
-----------------------
- Hero images reuse paths already on the site. If you want distinct images
  per post, the image field is the first thing to change in the payload or
  directly in the two page.tsx files.

- The washability post deliberately does not quote scrub-cycle classes for
  specific Anupam products, because those are measured values and I do not
  have them. It tells the reader to ask for the class and the method. Once
  the lab gives you the ISO 11998 class per product, those numbers would
  strengthen the post considerably.

- There are 4 leftover .blogbackup-* files in src/app/blog/ from earlier
  sessions. Harmless, but worth deleting.

- The blog is still a hardcoded array. The admin panel writes posts to
  Supabase but the site never reads from it, so posts added through
  /admin/blog do not appear. Worth fixing before you add many more.
