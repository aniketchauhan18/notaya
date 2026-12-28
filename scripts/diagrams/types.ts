export interface Box {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  label: string;
  shape?:
    | "rect"
    | "ellipse"
    | "diamond"
    | "cylinder"
    | "hexagon"
    | "parallelogram"
    | "cloud"
    | "person"
    | "document"
    | "cube"
    | "stacked"
    | "stadium"
    | "uml";
}
export interface Point {
  x: number;
  y: number;
}
export interface Connector {
  from: string;
  to: string;
  points: Point[];
  color?: string;
  label?: string;
  dashed?: boolean;
  noArrow?: boolean;
  ring?: boolean;
}
export interface Container {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  fill: string;
  border: string;
}
export interface DiagramSpec {
  direction?: "horizontal" | "vertical";
  title: string;
  width?: number;
  height?: number;
  boxes: Box[];
  connectors: Connector[];
  footer?: string;
  alt?: string;
  containers?: Container[];
}
