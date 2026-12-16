# Extraction evaluation

Run `npm run evaluate:extraction` to compare the current rule based extractor with
the small labeled set in `data/evaluation/need-extraction-synthetic.jsonl`.
The script reports category and urgency accuracy, macro precision, recall and F1,
plus exact match for quantity, city and locality.

The current extraction set contains 180 synthetic examples: 30 per category and
10 per urgency label within each category. It includes the request text plus
labels for category, quantity, city, locality and urgency. It is generated with
`python scripts/generate_synthetic_needs.py` and is not collected from NGOs.

The same command writes `data/rag/needs-synthetic.jsonl`, a companion demo corpus
with synthetic organisation names, need status, quantities, locations and
volunteer skills. This corpus is separate from the app's database and is not
loaded into the live listings automatically. It can support controlled
retrieval demos, but must not be presented as real NGO data or used to imply
that a named organisation currently needs or accepts those items.

For an internet-sourced retrieval prototype, see
`data/rag/rescuecatalog-india-aid-requests.jsonl`. It is a dated, 32-record
India slice of RescueCatalog's public aid-request feed, with original source
links retained. This feed is procurement/tender-oriented and is not a verified
directory of active charitable needs. The chat endpoint uses it only for
explicit tender/procurement questions. Ordinary giving recommendations use
needs posted in Lokahita. See `data/rag/README.md` for refresh steps and usage
limitations.

The chatbot's project-specific intent reference is
`data/rag/donation-category-intents.jsonl`. It maps example giving messages and
item synonyms to donation type and one of the app's supported need categories.
It improves request understanding and follow-up selection; it does not teach
Gemini general conversation or invent real needs.

These files are for parser evaluation and retrieval demos; they do not train or
fine-tune Gemini. Treat scores as synthetic-only development results, not field
validation or real-world model performance. For a paper result, collect
permissioned request examples, write annotation rules, have two people label
them, resolve disagreements, and keep an untouched holdout set for the reported
metrics.
