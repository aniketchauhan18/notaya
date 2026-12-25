# Diagram spec JSON
{ "title": string, "width": 1600, "height": 920, "footer": string?,
  "boxes": [{ "id","x","y","w","h","fill","label","shape": "rect|ellipse|diamond" }],
  "connectors": [{ "from","to","points": [{"x","y"}], "color"?, "label"? }] }
Connector points are elbow waypoints in empty channels. Endpoints touch box edges.
