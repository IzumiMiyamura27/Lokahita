# Public retrieval data snapshot

`rescuecatalog-india-aid-requests.jsonl` contains the 32 records marked India
in the downloaded RescueCatalog aid-request CSV snapshot. The original CSV is
kept alongside it as `rescuecatalog-aid-requests.csv`. Each JSONL record
preserves source and catalog links, request status, and snapshot date. Refresh
the CSV from `https://rescuecatalog.com/data/aid-requests.csv`, then run
`python scripts/prepare_rescuecatalog_dataset.py` to rebuild the India slice.

This is a public procurement/tender-oriented feed, not a curated list of
charitable donation appeals or verified current NGO needs. It includes
government buyers and records whose deadlines may have passed; check each
original source before taking action. Do not tell users that a need is current
based only on this snapshot. The feed may be used for local research and a
retrieval prototype, with source attribution. Review RescueCatalog's
[terms](https://rescuecatalog.com/legal/terms/) and the rights of each linked
source before redistribution or production use; this repository copy does not
grant additional reuse rights.

## Chat donation category data

`donation-category-intents.jsonl` is the app-specific intent dataset used to
recognise what a visitor wants to give: goods, money, or time/skills, mapped to
the app's six supported need categories. It includes item synonyms, example
messages and suggested follow-up questions. The chat endpoint reads it to
classify donation offers and ask for missing details; it is a small intent
reference, not a real-world NGO or needs dataset and not model fine-tuning.

`ngos-needs-synthetic-demo.jsonl` contains 200 fictional NGO profiles paired
with sample needs across all six categories and ten cities. Generate it with
`python scripts/generate_synthetic_ngo_demo.py`. In non-production mode, the
chat uses these only when no live need matches and displays a conspicuous
fictional-demo label. Production mode always disables them. Set
`DEMO_NGO_DATA=false` to disable them during local development.

The chat endpoint searches this local JSONL corpus with lightweight BM25 term
matching only when someone explicitly asks about tenders or procurement. It
shows source links in separate listing cards. Normal donation and volunteer
suggestions use only needs posted in Lokahita. These records are not donation
cards. This is retrieval at answer time, not training or fine-tuning Gemini.
