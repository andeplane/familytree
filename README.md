# The Hafreager family tree

[Explore the family tree](https://andeplane.github.io/familytree/) · [Read the illustrated history](history.pdf) · [Open the printable charts](charts.pdf)

The tree follows Anders Hafreager’s four grandparents and their families across Norway. Follow [Nils Jakob Hafreager](https://andeplane.github.io/familytree/#4) to Bamble, [Sigrid Marie Fehn](https://andeplane.github.io/familytree/#5) to Fen, [Karl Laurits Arvid Christensen](https://andeplane.github.io/familytree/#6) to Værøy or [Bodil Nytrøen](https://andeplane.github.io/familytree/#7) to Rendalen.

## Find someone

Scroll in either direction or drag the tree. Select a name to see the person’s story, relatives and evidence. On a phone, tap the arrow above the profile to give it more space. Use **Search** or press `/` to look for a person, farm or place. Copy the page address to share the selected profile.

Select a person to highlight their direct ancestors in green across all recorded generations. A darker green marks the parents. The count includes each ancestor once, even if multiple paths lead to them. On a computer, hover over any card to trace that person’s parents without moving the tree.

**Everyone** shows all 718 people. **Ancestors** isolates the selected person and their direct ancestors. Use **Selected person’s ancestors** in search to find a name within this group. Some ancestors appear in multiple generations and share one profile. The route in each profile shows one connection to Anders.

## Check the research

The [source guide](SOURCES.md) explains the evidence labels and links to the grandparents’ records. The tree includes 48 profiles marked **Probable link** and 213 marked **One source** (single-source leads in the data). Treat branches that depend on those connections as provisional. Choose **Exclude unverified single-source entries** to leave those 213 profiles out of search results.

- [Record gallery](https://andeplane.github.io/familytree/records/) and [plain text guide](records/guide.txt) to the 58 archival scans and one farm photograph
- [Family index](family.csv) with notes and links
- [GEDCOM file](family.ged) for genealogy software
- [Profile data](people.json) used by the app

Please include the profile link and supporting record when suggesting a correction. The original archives and photographers retain their respective rights. Check the credits and source websites before reusing images.

## Run and test the app

This is a static GitHub Pages site with no build step or third-party scripts. Serve the repository root with `python3 -m http.server 8080` and open <http://localhost:8080/>. Use `node test.mjs` with Node.js 24 to check identifiers, relationship paths, coverage and card spacing in both views.

The interface is in [index.html](index.html), [style.css](style.css) and [app.js](app.js). [layout.js](layout.js) places the cards and draws connections. Each key in `people.json` is a stable numeric profile ID. The URL fragment `#1` opens Anders.

| Fields | Meaning |
| --- | --- |
| n, r, a | Name, relationship to Anders, direct line including Anders |
| b, d, y | Birth year when available, detailed dates, short date label |
| t, note, src | Evidence label, personal history, source titles and links |
| pa, sib, half | Parents, siblings, siblings through one parent |
| asParent | Father or mother, drawn from the family records in the GEDCOM file |
| fam | Family groups with partner ID, child IDs and marriage details |
| route, shared | Path from Anders and shared ancestor IDs |

The PDF, CSV and GEDCOM files are snapshots. Changes to the profile data alone do not update those downloads.
