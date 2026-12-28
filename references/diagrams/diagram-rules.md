# Diagram rules
Canvas 1600x920, dotted grid 42px, handwritten Caveat titles and labels in guides and standalone drawings.
Pastels: #a5d8ff #d0bfff #ffc9c9 #ffec99 #b2f2bb #99e9f2 #ffa8a8; boundary #e7f5ff/#1971c2.
Routing: elbows only; separate lanes in shared channels; feedback outside the whole
diagram; bus + taps for fan-out/fan-in; single clean stroke, slight jitter; arrowheads
aligned to final segment; labels in empty space, never clipped. Audit must pass:
no segment crosses a box interior, no boxes overlap and perpendicular connectors do not cross through each other. Shared endpoints and T junctions are allowed. View every PNG before delivery.

Text fitting: fitLabel wraps + shrinks 42->26px; audit rejects overflow with
grow-box guidance. Semantic mapping must be true, not grid-implied. Connector
labels in empty space only. Reserve clear bands for title/footer. Separate
lanes for every line sharing a channel.

For layered architecture, group related components in tinted containers and keep their headers clear. Prefer growing a box to shrinking text below 30px. Check arrowheads actually terminate at the correct target. Keep at least 18px of text padding. Use consistent sizes inside each layer and avoid accidental alignment suggesting false relationships. Split a figure with roughly twenty nodes if it is hard to read at print scale. Check the centred result after rendering.
