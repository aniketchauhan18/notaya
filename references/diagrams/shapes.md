# Shape vocabulary
Shape means component type, never decoration.
- person: actor/user. stadium: client. cloud: external/CDN.
- hexagon: gateway, load balancer, policy gate.
- rect: service. stacked: replicas/cluster. cube: node/package.
- cylinder: database/store. parallelogram: queue/stream.
- document: file/config/audit. diamond: decision.
Arrows: solid sync, dashed async, label protocol, caller to callee.
Placement: one flow direction, tiers actors-clients-edge-services-
data-external, within-tier order by neighbour height, main path on
spine, support band separated, minimise crossings first.
Labels: edge label is a rectangle; it must collide with nothing.
