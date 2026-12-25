# Diagram rules
Canvas 1600x920, dotted grid 42px, Caveat title 58px + red underline, labels 40-44px.
Pastels: #a5d8ff #d0bfff #ffc9c9 #ffec99 #b2f2bb #99e9f2 #ffa8a8; boundary #e7f5ff/#1971c2.
Routing: elbows only; separate lanes in shared channels; feedback outside the whole
diagram; bus + taps for fan-out/fan-in; single clean stroke, slight jitter; arrowheads
aligned to final segment; labels in empty space, never clipped. Audit must pass:
no segment crosses a box interior, no boxes overlap. View every PNG before delivery.

Text fitting: fitLabel wraps + shrinks 42->26px; audit rejects overflow with
grow-box guidance. Semantic mapping must be true, not grid-implied. Connector
labels in empty space only. Reserve clear bands for title/footer. Separate
lanes for every line sharing a channel.
