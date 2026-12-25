# Saved sources for the Hafreager family tree

[Åpne lagrede kilder](https://andeplane.github.io/familytree/references/?lang=nb) · [Open in English](https://andeplane.github.io/familytree/references/?lang=en) · [Family tree](https://andeplane.github.io/familytree/) · [Project guide](../README.md)

Search by name, place, year, archive identifier or reference number. Narrow the results by collection or type. Choose **Saved copy** to open the preserved material or **Original** to visit its source. Expand the linked people to return to their profiles. To share an entry such as [Fen in 1920](https://andeplane.github.io/familytree/references/?lang=en#ref-601), select its reference number and copy the address from your browser.

The catalogue opens in Norwegian Bokmål by default. Switch to **English** in the header. The tree, gallery and catalogue remember the same preference. Source text and images retain their original spelling and language.

## Coverage

The [manifest](manifest.json) lists **824 external URLs**. We saved material for **813** and catalogue details only for **11**. Several URLs can point to the same saved image, so the archive uses 798 distinct files.

| Collection | Saved content | Catalogue only | URLs |
| --- | ---: | ---: | ---: |
| Digitalarkivet · Norwegian National Archives | 594 | 0 | 594 |
| National Library of Norway | 136 | 11 | 147 |
| Other publications | 83 | 0 | 83 |
| **Total** | **813** | **11** | **824** |

A saved copy may be a page scan, a transcription, an extract or a document. The archive preserves the material cited in this project. For a newspaper or book the copy may contain just the relevant page or pages. Read the note on each entry for its scope. **Catalogue only** means access or reuse restrictions limited the saved material to descriptive details. Some originals require access from Norway or through a participating library.

The [record gallery](https://andeplane.github.io/familytree/records/) is a smaller annotated album with help reading the handwriting. For examples of how to compare the evidence, see the source guide in [Bokmål](../SOURCES.nb.md) or [English](../SOURCES.md).

## Related records

The [supplement index](supplement.json) maps 2,287 additional Digitalarkivet links to local pages. These include 198 scans (30 shared with other entries) and three notices for restricted records. For large lists the extract may cover only relevant entries. These pages are separate from the 824 catalogue references.

The tree and books open saved material first. National Library entries link to the issue or volume identifier, with a page number where available. Geneanet blocked the automated check of ref-067. Its previously saved extract remains available. The 19 obsolete Solumslekt addresses quoted in other authors’ historical notes are preserved as plain text.

## Use the archive offline

1. Download the entire repository and extract it, or clone it. Keep the folders together. Some scans are shared with [records/images](../records/images/).
2. Open `references/index.html` in a browser. Its search data is bundled in [entries.js](entries.js). Open `records/index.html` for the annotated gallery. You can also read the saved files directly using the paths in the manifest.
3. For the interactive tree, or if the browser blocks local files, [run a local server](../README.md#run-and-test-locally) and open <http://127.0.0.1:8080/references/>. Saved files work offline. Links to original websites require an internet connection.

## What the files contain

- [da/](da/) holds Digitalarkivet transcriptions and scans. [nb/](nb/) holds National Library pages and catalogue records. [other/](other/) holds material from other publishers. In this directory name, `nb` refers to Nasjonalbiblioteket.
- [manifest.json](manifest.json) maps each original URL to a record. Its `key` identifies a catalogue entry, `path` is relative to the repository root and `kind` is `scan`, `text`, `document` or `metadata`.
- `title`, `collection`, `citation`, `note` and `captured` describe the material and when it was saved. `people` lists profile IDs that cite this URL directly. `images` and `sources` identify associated gallery images and project files.
- `bytes` and `sha256` describe the saved file, including a catalogue text file when that is all we hold. These values detect changes to local copies. They do not establish that an interpretation of the record is correct.

## Maintain the catalogue

Use Node.js 24 from the **repository root**. No package installation or network access is needed.

```sh
node references/verify.mjs
```

The verifier checks the expected URL count, unique reference keys, paths, file sizes and SHA-256 hashes. It cross-checks citations against `people.json`, `descendants.json` and both language editions of the CSV, GEDCOM and record guide. It reports the number of links by type and the number of distinct files by format. It also cross-checks supplementary pages against their incoming links, IDs, markup and scan files. It does not fetch the originals or parse the PDFs.

When adding a source, keep existing reference keys stable. Record the original URL, the scope and date of the capture, applicable credits, profile IDs and the saved file’s path, byte count and SHA-256 hash. For intentional additions, review the expected count in [counts.json](counts.json) and update the coverage totals. Add translated titles and notes in [labels.nb.json](labels.nb.json).

After changing the manifest, translations or profile names, rebuild the offline search data and check the archive again.

```sh
node references/build.mjs
node references/verify.mjs
```

[build.mjs](build.mjs) reads the manifest, Norwegian labels and profile names and writes `references/entries.js`. It does not download source material or recalculate the manifest hashes. Keep the generated file with the changes that produced it.

## Credits and reuse

The archival scans come from Nasjonalarkivet via Digitalarkivet. Newspaper and book pages come from Nasjonalbiblioteket. Other authors, local historians and publishers are identified in the individual records. The [photograph of Hafreaker](https://andeplane.github.io/familytree/records/#record59) is © Roy Olsen, 2021, via Lokalhistoriewiki, under CC BY-SA 3.0.

Check the credit and licence for each item before sharing or adapting it. For example, many National Library newspaper pages carry CC BY-NC-ND terms. The availability of a copy here does not grant additional reuse rights.
