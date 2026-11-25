import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import {
  X,
  Compass,
  PenTool,
  LayoutGrid,
  RotateCw,
  Undo2,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Maximize2,
  MousePointer2,
  Pencil,
  Crosshair,
  ArrowRight,
  Upload,
  Image as ImageIcon,
  Shapes,
  Sparkles,
} from 'lucide-react';

export type IrregularShedShapeType = 'rectangular' | 'tapered' | 'chamfered' | 'l-shaped' | 'custom';

export interface IrregularShedConfig {
  enabled: boolean;
  shapeType: IrregularShedShapeType;
  /** Shed-local 2D vertices in meters: x centered in [-width/2, +width/2], y in [0, length] */
  vertices: { x: number; y: number }[];
  areaM2: number;
  perimeterM: number;
  label: string;
}

export interface PlotLayoutPlannerProps {
  isOpen: boolean;
  onClose: () => void;
  shedWidthM: number;
  shedLengthM: number;
  eaveHeightM: number;
  dimensionUnit: 'm' | 'ft';
  irregularBoundary?: IrregularShedConfig;
  onApplyDimensions: (
    widthM: number,
    lengthM: number,
    irregularBoundary?: IrregularShedConfig
  ) => void;
}

interface Pt {
  x: number;
  y: number;
}

type PlotMode = 'layout' | 'draw';
type DrawTool = 'polygon' | 'freehand';
type RoadSide = 'Front' | 'Back' | 'Left' | 'Right';
type CornerCode = 'FL' | 'FR' | 'BL' | 'BR';

const FT_PER_M = 3.28084;
const M_PER_FT = 0.3048;

function polygonArea(pts: Pt[]): number {
  if (pts.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

function polygonPerimeter(pts: Pt[], closed: boolean): number {
  if (pts.length < 2) return 0;
  let total = 0;
  const count = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < count; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return total;
}

function polygonCentroid(pts: Pt[]): Pt {
  if (pts.length === 0) return { x: 0, y: 0 };
  let sx = 0;
  let sy = 0;
  for (const p of pts) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / pts.length, y: sy / pts.length };
}

function pointInPolygon(pt: Pt, poly: Pt[]): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-9) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function simplifyPath(pts: Pt[], tolerance: number): Pt[] {
  if (pts.length <= 3) return pts;
  let maxDist = 0;
  let idx = 0;
  const first = pts[0];
  const last = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) {
    const d = distToSegment(pts[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      idx = i;
    }
  }
  if (maxDist > tolerance) {
    const left = simplifyPath(pts.slice(0, idx + 1), tolerance);
    const right = simplifyPath(pts.slice(idx), tolerance);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

/** Shrink a closed polygon inward toward its centroid by `marginM` meters (robust fallback for arbitrary convex/concave plots) */
function insetPolygon(poly: Pt[], marginM: number): Pt[] {
  if (poly.length < 3) return [];
  const c = polygonCentroid(poly);
  // Compute signed area to know winding direction
  let signed2 = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    signed2 += a.x * b.y - b.x * a.y;
  }
  const ccw = signed2 > 0;
  const insetPts: Pt[] = [];
  const n = poly.length;

  for (let i = 0; i < n; i++) {
    const prev = poly[(i - 1 + n) % n];
    const curr = poly[i];
    const next = poly[(i + 1) % n];

    const e1x = curr.x - prev.x;
    const e1y = curr.y - prev.y;
    const len1 = Math.hypot(e1x, e1y) || 1;
    const e2x = next.x - curr.x;
    const e2y = next.y - curr.y;
    const len2 = Math.hypot(e2x, e2y) || 1;

    // Inward unit normals for both adjacent edges
    const n1x = (ccw ? -e1y : e1y) / len1;
    const n1y = (ccw ? e1x : -e1x) / len1;
    const n2x = (ccw ? -e2y : e2y) / len2;
    const n2y = (ccw ? e2x : -e2x) / len2;

    const bx = n1x + n2x;
    const by = n1y + n2y;
    const bLen = Math.hypot(bx, by);
    if (bLen > 0.15) {
      const cosHalf = Math.max(0.35, (bx * n1x + by * n1y) / bLen);
      const dist = Math.min(marginM / cosHalf, marginM * 2.2);
      const cand = { x: curr.x + (bx / bLen) * dist, y: curr.y + (by / bLen) * dist };
      if (pointInPolygon(cand, poly)) {
        insetPts.push(cand);
        continue;
      }
    }
    // Fallback: move toward centroid
    const dx = c.x - curr.x;
    const dy = c.y - curr.y;
    const dLen = Math.hypot(dx, dy) || 1;
    const step = Math.min(marginM, dLen * 0.45);
    insetPts.push({ x: curr.x + (dx / dLen) * step, y: curr.y + (dy / dLen) * step });
  }

  return insetPts;
}

export const PlotLayoutPlanner: React.FC<PlotLayoutPlannerProps> = ({
  isOpen,
  onClose,
  shedWidthM,
  shedLengthM,
  eaveHeightM,
  dimensionUnit,
  irregularBoundary,
  onApplyDimensions,
}) => {
  const [mode, setMode] = useState<PlotMode>('layout');
  const [drawTool, setDrawTool] = useState<DrawTool>('polygon');

  // Rectangular plot configuration (stored internally in meters)
  const [plotWidthM, setPlotWidthM] = useState<number>(() => Math.max(20, Math.ceil((shedWidthM + 8) / 2) * 2));
  const [plotLengthM, setPlotLengthM] = useState<number>(() => Math.max(30, Math.ceil((shedLengthM + 10) / 2) * 2));
  const [roadSide, setRoadSide] = useState<RoadSide>('Front');
  const [setbackFrontM, setSetbackFrontM] = useState<number>(4.5);
  const [setbackRearM, setSetbackRearM] = useState<number>(3.0);
  const [setbackLeftM, setSetbackLeftM] = useState<number>(2.5);
  const [setbackRightM, setSetbackRightM] = useState<number>(2.5);

  // Shed draft dimensions (editable inside planner before applying)
  const [draftWidthM, setDraftWidthM] = useState<number>(shedWidthM);
  const [draftLengthM, setDraftLengthM] = useState<number>(shedLengthM);
  const [shedRotated, setShedRotated] = useState<boolean>(false);

  // Irregular shed boundary configuration
  const [shedShapeType, setShedShapeType] = useState<IrregularShedShapeType>(
    irregularBoundary?.enabled ? irregularBoundary.shapeType : 'rectangular'
  );
  const [taperBackWidthM, setTaperBackWidthM] = useState<number>(() => Math.max(4, Number((shedWidthM * 0.72).toFixed(1))));
  const [chamferSizeM, setChamferSizeM] = useState<number>(3.5);
  const [chamferCorner, setChamferCorner] = useState<CornerCode>('FR');
  const [lCutWidthM, setLCutWidthM] = useState<number>(() => Math.max(3, Number((shedWidthM * 0.35).toFixed(1))));
  const [lCutLengthM, setLCutLengthM] = useState<number>(() => Math.max(3, Number((shedLengthM * 0.35).toFixed(1))));
  const [lCorner, setLCorner] = useState<CornerCode>('BR');
  const [customShedSetbackM, setCustomShedSetbackM] = useState<number>(2.0);
  const [customShedLocalVerts, setCustomShedLocalVerts] = useState<Pt[]>(
    irregularBoundary?.enabled && irregularBoundary.shapeType === 'custom' && irregularBoundary.vertices.length >= 3
      ? irregularBoundary.vertices.map((v) => ({ x: v.x, y: v.y }))
      : []
  );

  // Uploaded Plot Drawing Underlay state
  const [uploadedDrawingUrl, setUploadedDrawingUrl] = useState<string | null>(null);
  const [uploadedDrawingName, setUploadedDrawingName] = useState<string>('');
  const [drawingAspect, setDrawingAspect] = useState<number>(1.33);
  const [drawingOpacity, setDrawingOpacity] = useState<number>(0.45);
  const [drawingWidthM, setDrawingWidthM] = useState<number>(36);
  const [drawingOffsetX, setDrawingOffsetX] = useState<number>(0);
  const [drawingOffsetY, setDrawingOffsetY] = useState<number>(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Shed center in world meters (plot origin is 0,0 top-left of board)
  const [shedCenter, setShedCenter] = useState<Pt>({ x: plotWidthM / 2, y: plotLengthM / 2 });

  // Custom drawn plot polygon
  const [drawnPoints, setDrawnPoints] = useState<Pt[]>([
    { x: 4, y: 4 },
    { x: 34, y: 4 },
    { x: 38, y: 26 },
    { x: 24, y: 36 },
    { x: 4, y: 36 },
  ]);
  const [isPolygonClosed, setIsPolygonClosed] = useState<boolean>(true);
  const [freehandStroke, setFreehandStroke] = useState<Pt[]>([]);
  const [hoverPt, setHoverPt] = useState<Pt | null>(null);
  const [snapGridM, setSnapGridM] = useState<number>(0.5);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingShedRef = useRef<{ offsetX: number; offsetY: number } | null>(null);
  const isDrawingFreehandRef = useRef<boolean>(false);

  // Sync draft shed dimensions when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setDraftWidthM(shedWidthM);
    setDraftLengthM(shedLengthM);
    setPlotWidthM((prev) => Math.max(prev, Math.ceil((shedWidthM + 6) / 2) * 2));
    setPlotLengthM((prev) => Math.max(prev, Math.ceil((shedLengthM + 8) / 2) * 2));
    setTaperBackWidthM((prev) => Math.min(Math.max(4, prev), Math.max(4, shedWidthM)));
    setLCutWidthM((prev) => Math.min(Math.max(2, prev), Math.max(2, shedWidthM * 0.55)));
    setLCutLengthM((prev) => Math.min(Math.max(2, prev), Math.max(2, shedLengthM * 0.55)));
    if (irregularBoundary?.enabled) {
      setShedShapeType(irregularBoundary.shapeType);
      if (irregularBoundary.shapeType === 'custom' && irregularBoundary.vertices.length >= 3) {
        setCustomShedLocalVerts(irregularBoundary.vertices.map((v) => ({ x: v.x, y: v.y })));
      }
    } else {
      setShedShapeType('rectangular');
    }
  }, [isOpen, shedWidthM, shedLengthM, irregularBoundary]);

  // Handle Plot Drawing image upload
  const handleDrawingFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    if (!file.type.startsWith('image/')) {
      setUploadError('Please upload a PNG, JPG, or WebP plot drawing image.');
      e.target.value = '';
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setUploadError('Image exceeds 15 MB limit. Please upload a smaller plot drawing.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!dataUrl) return;
      const img = new window.Image();
      img.onload = () => {
        const aspect = img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1.33;
        setDrawingAspect(aspect);
        setUploadedDrawingUrl(dataUrl);
        setUploadedDrawingName(file.name);
        setDrawingWidthM(Math.max(20, Math.round(plotWidthM * 1.05)));
        setDrawingOffsetX(mode === 'layout' ? 0 : 2);
        setDrawingOffsetY(mode === 'layout' ? 0 : 2);
        // Automatically switch to Draw Plot mode so user can trace their uploaded plot drawing immediately
        setMode('draw');
      };
      img.onerror = () => {
        setUploadError('Could not decode the uploaded image file.');
      };
      img.src = dataUrl;
    };
    reader.onerror = () => {
      setUploadError('Failed to read the selected plot drawing file.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Keep shed centered when switching modes or resizing plot
  const centerShedInPlot = useCallback(
    (targetMode: PlotMode, pts: Pt[], pW: number, pL: number) => {
      if (targetMode === 'layout') {
        const minX = setbackLeftM;
        const maxX = Math.max(minX, pW - setbackRightM);
        const minY = setbackRearM;
        const maxY = Math.max(minY, pL - setbackFrontM);
        setShedCenter({ x: (minX + maxX) / 2, y: (minY + maxY) / 2 });
      } else if (pts.length >= 3) {
        const c = polygonCentroid(pts);
        setShedCenter({
          x: Math.round(c.x / 0.5) * 0.5,
          y: Math.round(c.y / 0.5) * 0.5,
        });
      }
    },
    [setbackFrontM, setbackLeftM, setbackRearM, setbackRightM]
  );

  // Active bounding dimensions on canvas
  const footprintW = shedRotated ? draftLengthM : draftWidthM;
  const footprintL = shedRotated ? draftWidthM : draftLengthM;

  // Build normalized shed-local vertices (x centered around 0 in [-draftWidthM/2, +draftWidthM/2], y in [0, draftLengthM], where y=0 is Back/Rear and y=draftLengthM is Front)
  const shedLocalVertices = useMemo<Pt[]>(() => {
    const hw = draftWidthM / 2;
    const len = draftLengthM;

    if (shedShapeType === 'tapered') {
      const bw = Math.max(3, Math.min(draftWidthM, taperBackWidthM));
      const hbw = bw / 2;
      return [
        { x: -hbw, y: 0 },
        { x: hbw, y: 0 },
        { x: hw, y: len },
        { x: -hw, y: len },
      ];
    }

    if (shedShapeType === 'chamfered') {
      const c = Math.max(1, Math.min(draftWidthM * 0.48, draftLengthM * 0.48, chamferSizeM));
      if (chamferCorner === 'BL') {
        return [
          { x: -hw + c, y: 0 },
          { x: hw, y: 0 },
          { x: hw, y: len },
          { x: -hw, y: len },
          { x: -hw, y: c },
        ];
      }
      if (chamferCorner === 'BR') {
        return [
          { x: -hw, y: 0 },
          { x: hw - c, y: 0 },
          { x: hw, y: c },
          { x: hw, y: len },
          { x: -hw, y: len },
        ];
      }
      if (chamferCorner === 'FL') {
        return [
          { x: -hw, y: 0 },
          { x: hw, y: 0 },
          { x: hw, y: len },
          { x: -hw + c, y: len },
          { x: -hw, y: len - c },
        ];
      }
      // FR
      return [
        { x: -hw, y: 0 },
        { x: hw, y: 0 },
        { x: hw, y: len - c },
        { x: hw - c, y: len },
        { x: -hw, y: len },
      ];
    }

    if (shedShapeType === 'l-shaped') {
      const cw = Math.max(2, Math.min(draftWidthM * 0.65, lCutWidthM));
      const cl = Math.max(2, Math.min(draftLengthM * 0.65, lCutLengthM));
      if (lCorner === 'BR') {
        return [
          { x: -hw, y: 0 },
          { x: hw - cw, y: 0 },
          { x: hw - cw, y: cl },
          { x: hw, y: cl },
          { x: hw, y: len },
          { x: -hw, y: len },
        ];
      }
      if (lCorner === 'BL') {
        return [
          { x: -hw + cw, y: 0 },
          { x: hw, y: 0 },
          { x: hw, y: len },
          { x: -hw, y: len },
          { x: -hw, y: cl },
          { x: -hw + cw, y: cl },
        ];
      }
      if (lCorner === 'FL') {
        return [
          { x: -hw, y: 0 },
          { x: hw, y: 0 },
          { x: hw, y: len },
          { x: -hw + cw, y: len },
          { x: -hw + cw, y: len - cl },
          { x: -hw, y: len - cl },
        ];
      }
      // FR
      return [
        { x: -hw, y: 0 },
        { x: hw, y: 0 },
        { x: hw, y: len - cl },
        { x: hw - cw, y: len - cl },
        { x: hw - cw, y: len },
        { x: -hw, y: len },
      ];
    }

    if (shedShapeType === 'custom' && customShedLocalVerts.length >= 3) {
      return customShedLocalVerts;
    }

    // Standard rectangular footprint
    return [
      { x: -hw, y: 0 },
      { x: hw, y: 0 },
      { x: hw, y: len },
      { x: -hw, y: len },
    ];
  }, [
    shedShapeType,
    draftWidthM,
    draftLengthM,
    taperBackWidthM,
    chamferSizeM,
    chamferCorner,
    lCutWidthM,
    lCutLengthM,
    lCorner,
    customShedLocalVerts,
  ]);

  // Transform shed-local vertices to canvas world coordinates (accounting for shedCenter & optional 90° rotation)
  const shedWorldPoly = useMemo<Pt[]>(() => {
    const halfL = draftLengthM / 2;
    return shedLocalVertices.map((v) => {
      const lx = v.x;
      const ly = v.y - halfL;
      if (shedRotated) {
        return { x: shedCenter.x - ly, y: shedCenter.y + lx };
      }
      return { x: shedCenter.x + lx, y: shedCenter.y + ly };
    });
  }, [shedLocalVertices, draftLengthM, shedRotated, shedCenter]);

  // World coordinate bounds for SVG viewport
  const boardMetrics = useMemo(() => {
    if (mode === 'layout') {
      const pad = Math.max(5, Math.max(plotWidthM, plotLengthM) * 0.16);
      const minX = -pad;
      const minY = -pad;
      const width = plotWidthM + pad * 2;
      const height = plotLengthM + pad * 2;
      return { minX, minY, width, height };
    }
    const allPts = [...drawnPoints, ...freehandStroke, ...shedWorldPoly];
    const drawingH = drawingWidthM / Math.max(0.25, drawingAspect);
    const maxCoordX = Math.max(
      44,
      uploadedDrawingUrl ? drawingOffsetX + drawingWidthM + 4 : 0,
      shedCenter.x + footprintW / 2 + 8,
      ...allPts.map((p) => p.x + 8)
    );
    const maxCoordY = Math.max(
      40,
      uploadedDrawingUrl ? drawingOffsetY + drawingH + 4 : 0,
      shedCenter.y + footprintL / 2 + 8,
      ...allPts.map((p) => p.y + 8)
    );
    return { minX: 0, minY: 0, width: maxCoordX, height: maxCoordY };
  }, [
    mode,
    plotWidthM,
    plotLengthM,
    drawnPoints,
    freehandStroke,
    shedWorldPoly,
    shedCenter,
    footprintW,
    footprintL,
    uploadedDrawingUrl,
    drawingWidthM,
    drawingAspect,
    drawingOffsetX,
    drawingOffsetY,
  ]);

  const toDisplayLen = (m: number) =>
    dimensionUnit === 'ft' ? `${(m * FT_PER_M).toFixed(1)} ft` : `${m.toFixed(1)} m`;

  const toDisplayArea = (m2: number) =>
    dimensionUnit === 'ft'
      ? `${Math.round(m2 * FT_PER_M * FT_PER_M).toLocaleString('en-US')} sq.ft`
      : `${Math.round(m2).toLocaleString('en-US')} m²`;

  const fromInputVal = (val: number) =>
    dimensionUnit === 'ft' ? Math.max(0, val * M_PER_FT) : Math.max(0, val);

  const toInputVal = (m: number) =>
    dimensionUnit === 'ft' ? Number((m * FT_PER_M).toFixed(1)) : Number(m.toFixed(2));

  // Plot boundary polygon for area & containment checks
  const activePlotPoly = useMemo<Pt[]>(() => {
    if (mode === 'layout') {
      return [
        { x: 0, y: 0 },
        { x: plotWidthM, y: 0 },
        { x: plotWidthM, y: plotLengthM },
        { x: 0, y: plotLengthM },
      ];
    }
    return isPolygonClosed && drawnPoints.length >= 3 ? drawnPoints : [];
  }, [mode, plotWidthM, plotLengthM, isPolygonClosed, drawnPoints]);

  // Fit & setback diagnostics
  const siteStats = useMemo(() => {
    const plotAreaM2 = polygonArea(activePlotPoly);
    const perimeterM = polygonPerimeter(activePlotPoly, true);
    const shedAreaM2 = polygonArea(shedWorldPoly);
    const shedPerimeterM = polygonPerimeter(shedWorldPoly, true);
    const coveragePct = plotAreaM2 > 0 ? (shedAreaM2 / plotAreaM2) * 100 : 0;

    if (mode === 'layout') {
      const xs = shedWorldPoly.map((p) => p.x);
      const ys = shedWorldPoly.map((p) => p.y);
      const minSX = Math.min(...xs);
      const maxSX = Math.max(...xs);
      const minSY = Math.min(...ys);
      const maxSY = Math.max(...ys);

      const clearLeft = minSX;
      const clearRight = plotWidthM - maxSX;
      const clearRear = minSY;
      const clearFront = plotLengthM - maxSY;
      const fitsSetbacks =
        clearLeft >= setbackLeftM - 0.02 &&
        clearRight >= setbackRightM - 0.02 &&
        clearRear >= setbackRearM - 0.02 &&
        clearFront >= setbackFrontM - 0.02;
      const fitsBoundary = clearLeft >= -0.02 && clearRight >= -0.02 && clearRear >= -0.02 && clearFront >= -0.02;
      return {
        plotAreaM2,
        perimeterM,
        shedAreaM2,
        shedPerimeterM,
        coveragePct,
        fits: fitsSetbacks,
        fitsBoundary,
        clearances: { front: clearFront, rear: clearRear, left: clearLeft, right: clearRight },
      };
    }

    if (activePlotPoly.length < 3) {
      return {
        plotAreaM2: 0,
        perimeterM: polygonPerimeter(drawnPoints, false),
        shedAreaM2,
        shedPerimeterM,
        coveragePct: 0,
        fits: false,
        fitsBoundary: false,
        clearances: null,
      };
    }

    const samplePts: Pt[] = [...shedWorldPoly, polygonCentroid(shedWorldPoly)];
    for (let i = 0; i < shedWorldPoly.length; i++) {
      const a = shedWorldPoly[i];
      const b = shedWorldPoly[(i + 1) % shedWorldPoly.length];
      samplePts.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    }
    const allInside = samplePts.every((p) => pointInPolygon(p, activePlotPoly));
    return {
      plotAreaM2,
      perimeterM,
      shedAreaM2,
      shedPerimeterM,
      coveragePct,
      fits: allInside,
      fitsBoundary: allInside,
      clearances: null,
    };
  }, [
    activePlotPoly,
    shedWorldPoly,
    mode,
    plotWidthM,
    plotLengthM,
    setbackLeftM,
    setbackRightM,
    setbackRearM,
    setbackFrontM,
    drawnPoints,
  ]);

  // Fit an irregular custom shed directly inside the drawn plot polygon using configurable setback inset
  const handleMatchIrregularPlot = () => {
    const sourcePoly =
      mode === 'draw' && isPolygonClosed && drawnPoints.length >= 3
        ? drawnPoints
        : activePlotPoly;
    if (sourcePoly.length < 3) return;

    const inset = insetPolygon(sourcePoly, Math.max(0.5, customShedSetbackM));
    if (inset.length < 3) return;

    const xs = inset.map((p) => p.x);
    const ys = inset.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const bw = Math.max(4, Number((maxX - minX).toFixed(2)));
    const bl = Math.max(4, Number((maxY - minY).toFixed(2)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    const normalizedLocal = inset.map((p) => ({
      x: Number((p.x - cx).toFixed(3)),
      y: Number((p.y - minY).toFixed(3)),
    }));

    setShedRotated(false);
    setDraftWidthM(bw);
    setDraftLengthM(bl);
    setShedCenter({ x: cx, y: cy });
    setCustomShedLocalVerts(normalizedLocal);
    setShedShapeType('custom');
  };

  // Convert client pointer position to world meters on SVG canvas
  const getWorldPoint = useCallback(
    (clientX: number, clientY: number, snap = true): Pt => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const rect = svg.getBoundingClientRect();
      const scale = Math.min(rect.width / boardMetrics.width, rect.height / boardMetrics.height);
      const renderedW = boardMetrics.width * scale;
      const renderedH = boardMetrics.height * scale;
      const offsetX = (rect.width - renderedW) / 2;
      const offsetY = (rect.height - renderedH) / 2;
      const rawX = boardMetrics.minX + (clientX - rect.left - offsetX) / scale;
      const rawY = boardMetrics.minY + (clientY - rect.top - offsetY) / scale;
      if (!snap || snapGridM <= 0) return { x: rawX, y: rawY };
      return {
        x: Math.round(rawX / snapGridM) * snapGridM,
        y: Math.round(rawY / snapGridM) * snapGridM,
      };
    },
    [boardMetrics, snapGridM]
  );

  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = getWorldPoint(e.clientX, e.clientY, true);
    const rawPt = getWorldPoint(e.clientX, e.clientY, false);

    // Check if user grabbed inside the shed footprint polygon to drag it
    const onShed = pointInPolygon(rawPt, shedWorldPoly);

    if (mode === 'layout' || (mode === 'draw' && isPolygonClosed && onShed)) {
      if (onShed) {
        e.currentTarget.setPointerCapture(e.pointerId);
        draggingShedRef.current = {
          offsetX: rawPt.x - shedCenter.x,
          offsetY: rawPt.y - shedCenter.y,
        };
        return;
      }
      if (mode === 'layout') return;
    }

    if (mode === 'draw') {
      if (drawTool === 'freehand') {
        e.currentTarget.setPointerCapture(e.pointerId);
        isDrawingFreehandRef.current = true;
        setIsPolygonClosed(false);
        setDrawnPoints([]);
        setFreehandStroke([rawPt]);
      } else {
        if (isPolygonClosed) {
          setIsPolygonClosed(false);
          setDrawnPoints([pt]);
        } else {
          if (drawnPoints.length >= 3) {
            const first = drawnPoints[0];
            if (Math.hypot(pt.x - first.x, pt.y - first.y) <= Math.max(1.2, snapGridM * 2)) {
              setIsPolygonClosed(true);
              centerShedInPlot('draw', drawnPoints, plotWidthM, plotLengthM);
              return;
            }
          }
          setDrawnPoints((prev) => [...prev, pt]);
        }
      }
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = getWorldPoint(e.clientX, e.clientY, true);
    const rawPt = getWorldPoint(e.clientX, e.clientY, false);
    setHoverPt(pt);

    if (draggingShedRef.current) {
      const nextX = Math.round((rawPt.x - draggingShedRef.current.offsetX) / 0.5) * 0.5;
      const nextY = Math.round((rawPt.y - draggingShedRef.current.offsetY) / 0.5) * 0.5;
      setShedCenter({ x: nextX, y: nextY });
      return;
    }

    if (isDrawingFreehandRef.current && mode === 'draw' && drawTool === 'freehand') {
      setFreehandStroke((prev) => {
        if (prev.length === 0) return [rawPt];
        const last = prev[prev.length - 1];
        if (Math.hypot(rawPt.x - last.x, rawPt.y - last.y) < 0.45) return prev;
        return [...prev, rawPt];
      });
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingShedRef.current) {
      draggingShedRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      return;
    }

    if (isDrawingFreehandRef.current) {
      isDrawingFreehandRef.current = false;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      if (freehandStroke.length >= 4) {
        const simplified = simplifyPath(freehandStroke, 0.85).map((p) => ({
          x: Math.round(p.x / snapGridM) * snapGridM,
          y: Math.round(p.y / snapGridM) * snapGridM,
        }));
        if (simplified.length >= 3) {
          setDrawnPoints(simplified);
          setIsPolygonClosed(true);
          centerShedInPlot('draw', simplified, plotWidthM, plotLengthM);
        }
      }
      setFreehandStroke([]);
    }
  };

  const handleAutoFitShed = () => {
    if (shedShapeType === 'custom' && mode === 'draw' && activePlotPoly.length >= 3) {
      handleMatchIrregularPlot();
      return;
    }

    if (mode === 'layout') {
      const availW = Math.max(4, Math.floor((plotWidthM - setbackLeftM - setbackRightM) * 2) / 2);
      const availL = Math.max(4, Math.floor((plotLengthM - setbackFrontM - setbackRearM) * 2) / 2);
      if (shedRotated) {
        setDraftWidthM(availL);
        setDraftLengthM(availW);
      } else {
        setDraftWidthM(availW);
        setDraftLengthM(availL);
      }
      setShedCenter({
        x: setbackLeftM + availW / 2,
        y: setbackRearM + availL / 2,
      });
      return;
    }

    if (activePlotPoly.length < 3) return;
    const xs = activePlotPoly.map((p) => p.x);
    const ys = activePlotPoly.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    const c = polygonCentroid(activePlotPoly);
    const step = 0.5;
    let bestArea = 0;
    let bestRect = { cx: c.x, cy: c.y, w: 6, l: 8 };

    const centerCandidates: Pt[] = [
      c,
      { x: (minX + maxX) / 2, y: (minY + maxY) / 2 },
      { x: (c.x + (minX + maxX) / 2) / 2, y: (c.y + (minY + maxY) / 2) / 2 },
    ];

    for (const ctr of centerCandidates) {
      if (!pointInPolygon(ctr, activePlotPoly)) continue;
      const margin = 1.5;
      for (let rw = 6; rw <= maxX - minX - 2 * margin; rw += 1) {
        for (let rl = 6; rl <= maxY - minY - 2 * margin; rl += 1) {
          if (rw * rl <= bestArea) continue;
          const hw = rw / 2 + margin;
          const hl = rl / 2 + margin;
          const testPts: Pt[] = [
            { x: ctr.x - hw, y: ctr.y - hl },
            { x: ctr.x + hw, y: ctr.y - hl },
            { x: ctr.x + hw, y: ctr.y + hl },
            { x: ctr.x - hw, y: ctr.y + hl },
            { x: ctr.x, y: ctr.y - hl },
            { x: ctr.x, y: ctr.y + hl },
            { x: ctr.x - hw, y: ctr.y },
            { x: ctr.x + hw, y: ctr.y },
          ];
          if (testPts.every((p) => pointInPolygon(p, activePlotPoly))) {
            bestArea = rw * rl;
            bestRect = {
              cx: Math.round(ctr.x / step) * step,
              cy: Math.round(ctr.y / step) * step,
              w: Math.floor(rw * 2) / 2,
              l: Math.floor(rl * 2) / 2,
            };
          }
        }
      }
    }

    if (shedRotated) {
      setDraftWidthM(bestRect.l);
      setDraftLengthM(bestRect.w);
    } else {
      setDraftWidthM(bestRect.w);
      setDraftLengthM(bestRect.l);
    }
    setShedCenter({ x: bestRect.cx, y: bestRect.cy });
  };

  const loadPresetPolygon = (preset: 'rect' | 'chamfer' | 'lshape' | 'trapezoid') => {
    let pts: Pt[];
    if (preset === 'rect') {
      pts = [
        { x: 4, y: 4 },
        { x: 34, y: 4 },
        { x: 34, y: 34 },
        { x: 4, y: 34 },
      ];
    } else if (preset === 'chamfer') {
      pts = [
        { x: 4, y: 4 },
        { x: 30, y: 4 },
        { x: 38, y: 12 },
        { x: 38, y: 34 },
        { x: 4, y: 34 },
      ];
    } else if (preset === 'lshape') {
      pts = [
        { x: 4, y: 4 },
        { x: 36, y: 4 },
        { x: 36, y: 22 },
        { x: 24, y: 22 },
        { x: 24, y: 36 },
        { x: 4, y: 36 },
      ];
    } else {
      pts = [
        { x: 6, y: 4 },
        { x: 32, y: 4 },
        { x: 38, y: 34 },
        { x: 4, y: 34 },
      ];
    }
    setDrawnPoints(pts);
    setIsPolygonClosed(true);
    centerShedInPlot('draw', pts, plotWidthM, plotLengthM);
  };

  const handleApplyToBuilding = () => {
    const shapeLabels: Record<IrregularShedShapeType, string> = {
      rectangular: 'Standard Rectangular',
      tapered: 'Tapered / Trapezoidal Boundary',
      chamfered: `Chamfered Corner (${chamferCorner})`,
      'l-shaped': `L-Shaped Boundary (${lCorner} Cutout)`,
      custom: 'Custom Site-Matched Polygon',
    };

    const isIrregular = shedShapeType !== 'rectangular' && shedLocalVertices.length >= 3;
    const boundaryPayload: IrregularShedConfig | undefined = isIrregular
      ? {
          enabled: true,
          shapeType: shedShapeType,
          vertices: shedLocalVertices.map((v) => ({
            x: Number(v.x.toFixed(3)),
            y: Number(v.y.toFixed(3)),
          })),
          areaM2: Number(siteStats.shedAreaM2.toFixed(2)),
          perimeterM: Number(siteStats.shedPerimeterM.toFixed(2)),
          label: shapeLabels[shedShapeType],
        }
      : {
          enabled: false,
          shapeType: 'rectangular',
          vertices: [],
          areaM2: Number((draftWidthM * draftLengthM).toFixed(2)),
          perimeterM: Number((2 * (draftWidthM + draftLengthM)).toFixed(2)),
          label: 'Standard Rectangular',
        };

    onApplyDimensions(draftWidthM, draftLengthM, boundaryPayload);
  };

  if (!isOpen) return null;

  const gridStep = boardMetrics.width > 55 ? 5 : 2;
  const gridLinesX: number[] = [];
  for (let gx = Math.floor(boardMetrics.minX / gridStep) * gridStep; gx <= boardMetrics.minX + boardMetrics.width; gx += gridStep) {
    gridLinesX.push(gx);
  }
  const gridLinesY: number[] = [];
  for (let gy = Math.floor(boardMetrics.minY / gridStep) * gridStep; gy <= boardMetrics.minY + boardMetrics.height; gy += gridStep) {
    gridLinesY.push(gy);
  }

  const labelFontSize = Math.max(0.65, boardMetrics.width * 0.022);
  const smallFontSize = Math.max(0.55, boardMetrics.width * 0.018);
  const strokeUnit = Math.max(0.06, boardMetrics.width * 0.0028);
  const drawingHeightM = drawingWidthM / Math.max(0.25, drawingAspect);

  return (
    <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-sm z-50 flex items-center justify-center p-1.5 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-6xl max-h-[96dvh] flex flex-col overflow-hidden">
        {/* Hidden Plot Drawing Upload Input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleDrawingFileChange}
          className="hidden"
        />

        {/* Top Modal Header — Fully Responsive */}
        <div className="bg-slate-900 text-white px-3.5 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/40 flex items-center justify-center shrink-0">
                <Compass className="w-4 h-4 text-blue-400" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-semibold tracking-tight leading-tight truncate">
                  Site Plot Layout &amp; Drawing Studio
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-400 truncate hidden xs:block sm:block">
                  Upload plot drawings, trace boundaries &amp; configure regular or irregular PEB sheds
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="sm:hidden p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors shrink-0"
              aria-label="Close plot layout planner"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 flex-wrap">
            <div className="flex bg-slate-800 p-0.5 rounded-lg border border-slate-700 flex-1 sm:flex-initial">
              <button
                type="button"
                onClick={() => {
                  setMode('layout');
                  centerShedInPlot('layout', drawnPoints, plotWidthM, plotLengthM);
                }}
                className={`flex-1 sm:flex-initial px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                  mode === 'layout' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Plot Layout
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('draw');
                  centerShedInPlot('draw', drawnPoints, plotWidthM, plotLengthM);
                }}
                className={`flex-1 sm:flex-initial px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                  mode === 'draw' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
                Draw Plot
              </button>
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 sm:px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Drawing</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="hidden sm:inline-flex p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
              aria-label="Close plot layout planner"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main Workspace Split — Canvas-First on Mobile, Side-by-Side on Desktop */}
        <div className="flex-1 flex flex-col lg:grid lg:grid-cols-12 min-h-0 overflow-y-auto lg:overflow-hidden">
          {/* Interactive Drafting Canvas (Top on Mobile, Right 8-col on Desktop) */}
          <div className="order-1 lg:order-2 lg:col-span-8 bg-slate-100 flex flex-col shrink-0 lg:shrink lg:min-h-0 border-b lg:border-b-0 border-slate-200">
            <div className="px-3 sm:px-4 py-2 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-600">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-semibold text-slate-800 truncate">
                  {mode === 'layout' ? 'Scaled Site Plan View' : 'Interactive Plot Drafting Canvas'}
                </span>
                <span className="text-slate-300 hidden sm:inline">|</span>
                <span className="hidden sm:inline truncate">Drag blue shed footprint to reposition</span>
              </div>
              {hoverPt && (
                <span className="font-mono tabular-nums text-slate-500">
                  X {toDisplayLen(hoverPt.x)}, Y {toDisplayLen(hoverPt.y)}
                </span>
              )}
            </div>

            <div className="h-[38vh] min-h-[240px] sm:h-[46vh] lg:h-auto lg:flex-1 p-2 sm:p-3 relative flex items-center justify-center overflow-hidden">
              <svg
                ref={svgRef}
                viewBox={`${boardMetrics.minX} ${boardMetrics.minY} ${boardMetrics.width} ${boardMetrics.height}`}
                preserveAspectRatio="xMidYMid meet"
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                className="w-full h-full bg-white rounded-lg border border-slate-300 shadow-inner select-none touch-none cursor-crosshair"
              >
                {/* Uploaded Plot Drawing Underlay */}
                {uploadedDrawingUrl && (
                  <image
                    href={uploadedDrawingUrl}
                    x={drawingOffsetX}
                    y={drawingOffsetY}
                    width={drawingWidthM}
                    height={drawingHeightM}
                    opacity={drawingOpacity}
                    preserveAspectRatio="xMidYMid meet"
                    pointerEvents="none"
                  />
                )}

                {/* Drafting Grid */}
                <g pointerEvents="none">
                  {gridLinesX.map((gx) => (
                    <line
                      key={`gx_${gx}`}
                      x1={gx}
                      y1={boardMetrics.minY}
                      x2={gx}
                      y2={boardMetrics.minY + boardMetrics.height}
                      stroke="#e2e8f0"
                      strokeWidth={strokeUnit * 0.5}
                    />
                  ))}
                  {gridLinesY.map((gy) => (
                    <line
                      key={`gy_${gy}`}
                      x1={boardMetrics.minX}
                      y1={gy}
                      x2={boardMetrics.minX + boardMetrics.width}
                      y2={gy}
                      stroke="#e2e8f0"
                      strokeWidth={strokeUnit * 0.5}
                    />
                  ))}
                </g>

                {/* Layout Mode: Plot Boundary + Access Road + Setback Envelope */}
                {mode === 'layout' && (
                  <g pointerEvents="none">
                    {/* Access Road Strip */}
                    {roadSide === 'Front' && (
                      <g>
                        <rect
                          x={-2}
                          y={plotLengthM + 0.5}
                          width={plotWidthM + 4}
                          height={3.2}
                          fill="#334155"
                          rx={0.2}
                        />
                        <line
                          x1={-1.5}
                          y1={plotLengthM + 2.1}
                          x2={plotWidthM + 1.5}
                          y2={plotLengthM + 2.1}
                          stroke="#f8fafc"
                          strokeWidth={strokeUnit * 0.8}
                          strokeDasharray={`${strokeUnit * 6} ${strokeUnit * 4}`}
                        />
                        <text
                          x={plotWidthM / 2}
                          y={plotLengthM + 2.4}
                          textAnchor="middle"
                          fill="#f8fafc"
                          fontSize={smallFontSize}
                          fontWeight="700"
                        >
                          ACCESS ROAD (FRONT)
                        </text>
                      </g>
                    )}
                    {roadSide === 'Back' && (
                      <g>
                        <rect x={-2} y={-3.7} width={plotWidthM + 4} height={3.2} fill="#334155" rx={0.2} />
                        <text
                          x={plotWidthM / 2}
                          y={-1.8}
                          textAnchor="middle"
                          fill="#f8fafc"
                          fontSize={smallFontSize}
                          fontWeight="700"
                        >
                          ACCESS ROAD (BACK)
                        </text>
                      </g>
                    )}
                    {roadSide === 'Left' && (
                      <g>
                        <rect x={-3.7} y={-2} width={3.2} height={plotLengthM + 4} fill="#334155" rx={0.2} />
                        <text
                          x={-2.1}
                          y={plotLengthM / 2}
                          textAnchor="middle"
                          fill="#f8fafc"
                          fontSize={smallFontSize}
                          fontWeight="700"
                          transform={`rotate(-90 -2.1 ${plotLengthM / 2})`}
                        >
                          ACCESS ROAD (LEFT)
                        </text>
                      </g>
                    )}
                    {roadSide === 'Right' && (
                      <g>
                        <rect x={plotWidthM + 0.5} y={-2} width={3.2} height={plotLengthM + 4} fill="#334155" rx={0.2} />
                        <text
                          x={plotWidthM + 2.1}
                          y={plotLengthM / 2}
                          textAnchor="middle"
                          fill="#f8fafc"
                          fontSize={smallFontSize}
                          fontWeight="700"
                          transform={`rotate(90 ${plotWidthM + 2.1} ${plotLengthM / 2})`}
                        >
                          ACCESS ROAD (RIGHT)
                        </text>
                      </g>
                    )}

                    {/* Outer Plot Rectangle */}
                    <rect
                      x={0}
                      y={0}
                      width={plotWidthM}
                      height={plotLengthM}
                      fill={uploadedDrawingUrl ? 'rgba(241, 245, 249, 0.25)' : 'rgba(241, 245, 249, 0.7)'}
                      stroke="#0f172a"
                      strokeWidth={strokeUnit * 1.6}
                    />

                    {/* Buildable Setback Zone */}
                    {plotWidthM > setbackLeftM + setbackRightM && plotLengthM > setbackRearM + setbackFrontM && (
                      <rect
                        x={setbackLeftM}
                        y={setbackRearM}
                        width={plotWidthM - setbackLeftM - setbackRightM}
                        height={plotLengthM - setbackRearM - setbackFrontM}
                        fill="rgba(16, 185, 129, 0.08)"
                        stroke="#10b981"
                        strokeWidth={strokeUnit * 1.1}
                        strokeDasharray={`${strokeUnit * 5} ${strokeUnit * 3}`}
                      />
                    )}

                    {/* Plot Dimension Callouts */}
                    <text
                      x={plotWidthM / 2}
                      y={-0.75}
                      textAnchor="middle"
                      fill="#0f172a"
                      fontSize={labelFontSize}
                      fontWeight="700"
                    >
                      {toDisplayLen(plotWidthM)}
                    </text>
                    <text
                      x={-0.85}
                      y={plotLengthM / 2}
                      textAnchor="middle"
                      fill="#0f172a"
                      fontSize={labelFontSize}
                      fontWeight="700"
                      transform={`rotate(-90 -0.85 ${plotLengthM / 2})`}
                    >
                      {toDisplayLen(plotLengthM)}
                    </text>
                  </g>
                )}

                {/* Draw Mode: Custom Site Polygon & Freehand Stroke */}
                {mode === 'draw' && (
                  <g pointerEvents="none">
                    {drawnPoints.length >= 2 && (
                      isPolygonClosed ? (
                        <polygon
                          points={drawnPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                          fill={uploadedDrawingUrl ? 'rgba(226, 232, 240, 0.22)' : 'rgba(226, 232, 240, 0.52)'}
                          stroke="#0f172a"
                          strokeWidth={strokeUnit * 1.7}
                        />
                      ) : (
                        <polyline
                          points={drawnPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                          fill="none"
                          stroke="#2563eb"
                          strokeWidth={strokeUnit * 1.7}
                        />
                      )
                    )}

                    {/* Edge Length Labels on Drawn Plot */}
                    {drawnPoints.length >= 2 &&
                      drawnPoints.map((pt, idx) => {
                        if (!isPolygonClosed && idx === drawnPoints.length - 1) return null;
                        const next = drawnPoints[(idx + 1) % drawnPoints.length];
                        const segLen = Math.hypot(next.x - pt.x, next.y - pt.y);
                        if (segLen < 1.5) return null;
                        const mx = (pt.x + next.x) / 2;
                        const my = (pt.y + next.y) / 2;
                        return (
                          <text
                            key={`edge_lbl_${idx}`}
                            x={mx}
                            y={my - strokeUnit * 3}
                            textAnchor="middle"
                            fill="#0f172a"
                            fontSize={smallFontSize}
                            fontWeight="700"
                          >
                            {toDisplayLen(segLen)}
                          </text>
                        );
                      })}

                    {/* Rubber-band preview line for polygon vertex tool */}
                    {!isPolygonClosed && drawTool === 'polygon' && drawnPoints.length > 0 && hoverPt && (
                      <line
                        x1={drawnPoints[drawnPoints.length - 1].x}
                        y1={drawnPoints[drawnPoints.length - 1].y}
                        x2={hoverPt.x}
                        y2={hoverPt.y}
                        stroke="#3b82f6"
                        strokeWidth={strokeUnit}
                        strokeDasharray={`${strokeUnit * 4} ${strokeUnit * 3}`}
                      />
                    )}

                    {/* Active freehand stroke */}
                    {freehandStroke.length >= 2 && (
                      <polyline
                        points={freehandStroke.map((p) => `${p.x},${p.y}`).join(' ')}
                        fill="none"
                        stroke="#2563eb"
                        strokeWidth={strokeUnit * 1.8}
                      />
                    )}

                    {/* Polygon Vertices */}
                    {drawnPoints.map((pt, idx) => (
                      <circle
                        key={`vert_${idx}`}
                        cx={pt.x}
                        cy={pt.y}
                        r={idx === 0 && !isPolygonClosed ? strokeUnit * 3.8 : strokeUnit * 2.4}
                        fill={idx === 0 && !isPolygonClosed ? '#10b981' : '#0f172a'}
                        stroke="#ffffff"
                        strokeWidth={strokeUnit * 0.9}
                      />
                    ))}
                  </g>
                )}

                {/* Draggable PEB Shed Footprint Polygon (Regular OR Irregular!) */}
                {shedWorldPoly.length >= 3 && (
                  <g className="cursor-grab active:cursor-grabbing">
                    <polygon
                      points={shedWorldPoly.map((p) => `${p.x},${p.y}`).join(' ')}
                      fill={siteStats.fits ? 'rgba(37, 99, 235, 0.24)' : 'rgba(245, 158, 11, 0.28)'}
                      stroke={siteStats.fits ? '#1d4ed8' : '#d97706'}
                      strokeWidth={strokeUnit * 2.0}
                      strokeLinejoin="round"
                    />
                    {/* Shed Edge Dimension Labels for Irregular Shapes */}
                    {shedShapeType !== 'rectangular' &&
                      shedWorldPoly.map((pt, idx) => {
                        const next = shedWorldPoly[(idx + 1) % shedWorldPoly.length];
                        const edgeLen = Math.hypot(next.x - pt.x, next.y - pt.y);
                        if (edgeLen < 1.2) return null;
                        const mx = (pt.x + next.x) / 2;
                        const my = (pt.y + next.y) / 2;
                        return (
                          <text
                            key={`shed_edge_${idx}`}
                            x={mx}
                            y={my + strokeUnit * 1.2}
                            textAnchor="middle"
                            fill="#1e3a8a"
                            fontSize={smallFontSize * 0.88}
                            fontWeight="700"
                            pointerEvents="none"
                          >
                            {toDisplayLen(edgeLen)}
                          </text>
                        );
                      })}

                    {/* Center Label */}
                    {(() => {
                      const sc = polygonCentroid(shedWorldPoly);
                      return (
                        <g pointerEvents="none">
                          <text
                            x={sc.x}
                            y={sc.y - labelFontSize * 0.2}
                            textAnchor="middle"
                            fill="#0f172a"
                            fontSize={labelFontSize}
                            fontWeight="800"
                          >
                            PEB SHED
                          </text>
                          <text
                            x={sc.x}
                            y={sc.y + labelFontSize * 0.95}
                            textAnchor="middle"
                            fill="#1e40af"
                            fontSize={smallFontSize}
                            fontWeight="700"
                          >
                            {shedShapeType === 'rectangular'
                              ? `${toDisplayLen(draftWidthM)} × ${toDisplayLen(draftLengthM)}`
                              : `${toDisplayArea(siteStats.shedAreaM2)} (${shedShapeType.toUpperCase()})`}
                          </text>
                        </g>
                      );
                    })()}
                  </g>
                )}
              </svg>
            </div>
          </div>

          {/* Parameter Rail (Below Canvas on Mobile, Left 4-col Scrollable Rail on Desktop) */}
          <div className="order-2 lg:order-1 lg:col-span-4 lg:border-r border-slate-200 bg-slate-50/80 p-3 sm:p-4 lg:overflow-y-auto flex flex-col gap-3.5">
            {/* Uploaded Plot Drawing Controls Card */}
            <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-blue-600" />
                  Plot Drawing Reference
                </span>
                {uploadedDrawingUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setUploadedDrawingUrl(null);
                      setUploadedDrawingName('');
                      setUploadError(null);
                    }}
                    className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 whitespace-nowrap"
                  >
                    Remove
                  </button>
                )}
              </div>

              {uploadError && (
                <p className="text-[11px] text-rose-600 font-medium">{uploadError}</p>
              )}

              {!uploadedDrawingUrl ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-2 px-3 rounded-md border border-dashed border-slate-300 bg-slate-50 hover:bg-blue-50/50 hover:border-blue-400 text-xs font-semibold text-slate-700 flex items-center justify-center gap-2 transition-colors"
                >
                  <Upload className="w-3.5 h-3.5 text-blue-600" />
                  Upload Site Plan / Plot Survey (PNG, JPG)
                </button>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] bg-slate-50 px-2.5 py-1.5 rounded border border-slate-200">
                    <span className="truncate font-medium text-slate-700">{uploadedDrawingName}</span>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-blue-600 hover:text-blue-700 font-semibold shrink-0"
                    >
                      Replace
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600">
                        Drawing Scale Width ({dimensionUnit})
                      </span>
                      <input
                        type="number"
                        step="1"
                        min="6"
                        value={toInputVal(drawingWidthM)}
                        onChange={(e) => setDrawingWidthM(Math.max(6, fromInputVal(Number(e.target.value) || 0)))}
                        className="px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600">
                        Opacity ({Math.round(drawingOpacity * 100)}%)
                      </span>
                      <input
                        type="range"
                        min={15}
                        max={90}
                        value={Math.round(drawingOpacity * 100)}
                        onChange={(e) => setDrawingOpacity(Number(e.target.value) / 100)}
                        className="mt-1.5 accent-blue-600"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600">Offset X ({dimensionUnit})</span>
                      <input
                        type="number"
                        step="0.5"
                        value={toInputVal(drawingOffsetX)}
                        onChange={(e) => setDrawingOffsetX(dimensionUnit === 'ft' ? (Number(e.target.value) || 0) * M_PER_FT : Number(e.target.value) || 0)}
                        className="px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600">Offset Y ({dimensionUnit})</span>
                      <input
                        type="number"
                        step="0.5"
                        value={toInputVal(drawingOffsetY)}
                        onChange={(e) => setDrawingOffsetY(dimensionUnit === 'ft' ? (Number(e.target.value) || 0) * M_PER_FT : Number(e.target.value) || 0)}
                        className="px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>

            {mode === 'layout' ? (
              <>
                <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                      Plot Dimensions ({dimensionUnit})
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {toDisplayArea(plotWidthM * plotLengthM)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600">Plot Width</span>
                      <input
                        type="number"
                        step="0.5"
                        min="6"
                        value={toInputVal(plotWidthM)}
                        onChange={(e) => setPlotWidthM(Math.max(6, fromInputVal(Number(e.target.value) || 0)))}
                        className="px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600">Plot Depth / Length</span>
                      <input
                        type="number"
                        step="0.5"
                        min="6"
                        value={toInputVal(plotLengthM)}
                        onChange={(e) => setPlotLengthM(Math.max(6, fromInputVal(Number(e.target.value) || 0)))}
                        className="px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="pt-2 border-t border-slate-100">
                    <span className="text-[11px] font-medium text-slate-600 block mb-1.5">Access Road Facing</span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['Front', 'Back', 'Left', 'Right'] as RoadSide[]).map((side) => (
                        <button
                          key={side}
                          type="button"
                          onClick={() => setRoadSide(side)}
                          className={`py-1.5 text-xs font-semibold rounded-md border transition-colors ${
                            roadSide === side
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {side}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-2.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-700 block">
                    Construction Setbacks ({dimensionUnit})
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600">Front Setback</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={toInputVal(setbackFrontM)}
                        onChange={(e) => setSetbackFrontM(fromInputVal(Number(e.target.value) || 0))}
                        className="px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600">Rear Setback</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={toInputVal(setbackRearM)}
                        onChange={(e) => setSetbackRearM(fromInputVal(Number(e.target.value) || 0))}
                        className="px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600">Left Margin</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={toInputVal(setbackLeftM)}
                        onChange={(e) => setSetbackLeftM(fromInputVal(Number(e.target.value) || 0))}
                        className="px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600">Right Margin</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={toInputVal(setbackRightM)}
                        onChange={(e) => setSetbackRightM(fromInputVal(Number(e.target.value) || 0))}
                        className="px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </label>
                  </div>
                </div>
              </>
            ) : (
              <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-2.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-700 block">
                  Custom Plot Drawing Tools
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDrawTool('polygon')}
                    className={`px-3 py-2 rounded-md border text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                      drawTool === 'polygon'
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <MousePointer2 className="w-3.5 h-3.5" />
                    Plot Vertices
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawTool('freehand')}
                    className={`px-3 py-2 rounded-md border text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                      drawTool === 'freehand'
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Freehand Sketch
                  </button>
                </div>

                <p className="text-[11px] text-slate-600 leading-relaxed">
                  {drawTool === 'polygon'
                    ? 'Tap/click on the grid (or over your uploaded drawing) to place plot corners. Tap the green first vertex to close.'
                    : 'Press and drag directly across the grid to trace any irregular site boundary. Release to auto-simplify.'}
                </p>

                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {!isPolygonClosed && drawnPoints.length >= 3 && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsPolygonClosed(true);
                        centerShedInPlot('draw', drawnPoints, plotWidthM, plotLengthM);
                      }}
                      className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-xs font-semibold whitespace-nowrap"
                    >
                      Close Shape
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (isPolygonClosed) {
                        setIsPolygonClosed(false);
                      } else {
                        setDrawnPoints((prev) => prev.slice(0, -1));
                      }
                    }}
                    disabled={drawnPoints.length === 0}
                    className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-md text-xs font-semibold flex items-center gap-1 disabled:opacity-40 whitespace-nowrap"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    Undo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawnPoints([]);
                      setIsPolygonClosed(false);
                    }}
                    className="px-2.5 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-slate-300 rounded-md text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear
                  </button>
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-600">Grid Snap</span>
                    <div className="flex gap-1">
                      {[0.5, 1, 2].map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setSnapGridM(g)}
                          className={`px-2 py-0.5 text-[11px] font-mono rounded border ${
                            snapGridM === g
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {g}m
                        </button>
                      ))}
                    </div>
                  </div>
                  <span className="text-[11px] font-medium text-slate-600 block">Quick Site Presets</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => loadPresetPolygon('rect')}
                      className="px-2 py-1.5 text-xs font-medium bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded text-slate-700"
                    >
                      Rectangular Plot
                    </button>
                    <button
                      type="button"
                      onClick={() => loadPresetPolygon('chamfer')}
                      className="px-2 py-1.5 text-xs font-medium bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded text-slate-700"
                    >
                      Corner Chamfer
                    </button>
                    <button
                      type="button"
                      onClick={() => loadPresetPolygon('trapezoid')}
                      className="px-2 py-1.5 text-xs font-medium bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded text-slate-700"
                    >
                      Trapezoidal Site
                    </button>
                    <button
                      type="button"
                      onClick={() => loadPresetPolygon('lshape')}
                      className="px-2 py-1.5 text-xs font-medium bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded text-slate-700"
                    >
                      L-Shaped Plot
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Irregular Shed Boundary Configuration Card */}
            <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Shapes className="w-3.5 h-3.5 text-blue-600" />
                  Shed Boundary Shape
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  H: {toDisplayLen(eaveHeightM)}
                </span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'rectangular', label: 'Rectangular' },
                    { id: 'tapered', label: 'Tapered' },
                    { id: 'chamfered', label: 'Chamfered' },
                    { id: 'l-shaped', label: 'L-Shaped' },
                    { id: 'custom', label: 'Match Plot' },
                  ] as { id: IrregularShedShapeType; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === 'custom') {
                        handleMatchIrregularPlot();
                      } else {
                        setShedShapeType(item.id);
                      }
                    }}
                    className={`px-2 py-1.5 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap ${
                      shedShapeType === item.id
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Base Bounding Shed Width & Length */}
              <div className="grid grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-medium text-slate-600">
                    {shedShapeType === 'tapered' ? `Front Width (${dimensionUnit})` : `Shed Width (${dimensionUnit})`}
                  </span>
                  <input
                    type="number"
                    step="0.5"
                    min="4"
                    value={toInputVal(draftWidthM)}
                    onChange={(e) => setDraftWidthM(Math.max(4, fromInputVal(Number(e.target.value) || 0)))}
                    className="px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-medium text-slate-600">Shed Length ({dimensionUnit})</span>
                  <input
                    type="number"
                    step="0.5"
                    min="4"
                    value={toInputVal(draftLengthM)}
                    onChange={(e) => setDraftLengthM(Math.max(4, fromInputVal(Number(e.target.value) || 0)))}
                    className="px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </label>
              </div>

              {/* Shape-Specific Irregular Boundary Parameters */}
              {shedShapeType === 'tapered' && (
                <label className="flex flex-col gap-1 pt-1 border-t border-slate-100">
                  <span className="text-[11px] font-medium text-slate-600">
                    Rear / Tapered Width ({dimensionUnit})
                  </span>
                  <input
                    type="number"
                    step="0.5"
                    min="3"
                    max={toInputVal(draftWidthM)}
                    value={toInputVal(taperBackWidthM)}
                    onChange={(e) =>
                      setTaperBackWidthM(Math.max(3, Math.min(draftWidthM, fromInputVal(Number(e.target.value) || 0))))
                    }
                    className="px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                  />
                </label>
              )}

              {shedShapeType === 'chamfered' && (
                <div className="pt-1 border-t border-slate-100 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600">Chamfer Cut ({dimensionUnit})</span>
                      <input
                        type="number"
                        step="0.5"
                        min="1"
                        value={toInputVal(chamferSizeM)}
                        onChange={(e) => setChamferSizeM(Math.max(1, fromInputVal(Number(e.target.value) || 0)))}
                        className="px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                      />
                    </label>
                    <div className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600">Corner</span>
                      <div className="grid grid-cols-4 gap-1">
                        {(['FL', 'FR', 'BL', 'BR'] as CornerCode[]).map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setChamferCorner(c)}
                            className={`py-1.5 text-[11px] font-bold rounded border ${
                              chamferCorner === c
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-600 border-slate-200'
                            }`}
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {shedShapeType === 'l-shaped' && (
                <div className="pt-1 border-t border-slate-100 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600">Cutout Width ({dimensionUnit})</span>
                      <input
                        type="number"
                        step="0.5"
                        min="2"
                        value={toInputVal(lCutWidthM)}
                        onChange={(e) => setLCutWidthM(Math.max(2, fromInputVal(Number(e.target.value) || 0)))}
                        className="px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600">Cutout Length ({dimensionUnit})</span>
                      <input
                        type="number"
                        step="0.5"
                        min="2"
                        value={toInputVal(lCutLengthM)}
                        onChange={(e) => setLCutLengthM(Math.max(2, fromInputVal(Number(e.target.value) || 0)))}
                        className="px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                      />
                    </label>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-600">Notch Corner</span>
                    <div className="grid grid-cols-4 gap-1">
                      {(['FL', 'FR', 'BL', 'BR'] as CornerCode[]).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setLCorner(c)}
                          className={`px-2 py-1 text-[11px] font-bold rounded border ${
                            lCorner === c
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-600 border-slate-200'
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {shedShapeType === 'custom' && (
                <div className="pt-1.5 border-t border-slate-100 space-y-2">
                  <div className="flex items-center gap-2">
                    <label className="flex-1 flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600">
                        Plot Boundary Inset ({dimensionUnit})
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        min="0.5"
                        value={toInputVal(customShedSetbackM)}
                        onChange={(e) => setCustomShedSetbackM(Math.max(0.5, fromInputVal(Number(e.target.value) || 0)))}
                        className="px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleMatchIrregularPlot}
                      className="mt-4 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Re-Fit to Plot
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Generates an irregular PEB footprint matching your drawn site polygon with uniform boundary clearance.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-3 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShedRotated((r) => !r)}
                  className="px-2 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  Rotate
                </button>
                <button
                  type="button"
                  onClick={() => centerShedInPlot(mode, drawnPoints, plotWidthM, plotLengthM)}
                  className="px-2 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  Center
                </button>
                <button
                  type="button"
                  onClick={handleAutoFitShed}
                  className="px-2 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-md text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  Auto-Fit
                </button>
              </div>
            </div>

            {/* Site Coverage & Fit Readout */}
            <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium">Plot Area</span>
                <span className="font-mono font-semibold tabular-nums text-slate-800">
                  {toDisplayArea(siteStats.plotAreaM2)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium">Shed Footprint Area</span>
                <span className="font-mono font-semibold tabular-nums text-slate-800">
                  {toDisplayArea(siteStats.shedAreaM2)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium">Shed Perimeter</span>
                <span className="font-mono font-semibold tabular-nums text-slate-800">
                  {toDisplayLen(siteStats.shedPerimeterM)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium">Ground Coverage</span>
                <span className="font-mono font-semibold tabular-nums text-slate-800">
                  {siteStats.coveragePct.toFixed(1)}%
                </span>
              </div>

              <div
                className={`mt-1.5 p-2 rounded-md border flex items-center gap-2 text-xs font-semibold ${
                  siteStats.fits
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-amber-50 border-amber-300 text-amber-900'
                }`}
              >
                {siteStats.fits ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Building fits cleanly within site clearances</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      {mode === 'layout'
                        ? 'Footprint overlaps setback or plot boundary'
                        : activePlotPoly.length < 3
                        ? 'Close your drawn boundary to validate fit'
                        : 'Shed extends outside drawn plot boundary'}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Action Bar — Responsive */}
        <div className="px-3.5 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              <strong className="text-slate-900">Envelope:</strong> {toDisplayLen(draftWidthM)} × {toDisplayLen(draftLengthM)}
            </span>
            <span>
              <strong className="text-slate-900">Shape:</strong>{' '}
              {shedShapeType === 'rectangular' ? 'Rectangular' : `${shedShapeType.toUpperCase()} (${toDisplayArea(siteStats.shedAreaM2)})`}
            </span>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-initial px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold whitespace-nowrap transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApplyToBuilding}
              className="flex-1 sm:flex-initial px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shadow-sm transition-colors"
            >
              <span>Apply to 3D &amp; BOM</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
