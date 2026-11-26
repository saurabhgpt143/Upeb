import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface ProposalSettings {
  // Company / Letterhead
  companyName: string;
  companySubtitle: string;
  companyGroup: string;
  companyTagline: string;
  companyGstin: string;
  companyUdyam: string;
  companyFax: string;
  companyState: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  companyLogoUrl?: string;

  // Client & Reference
  clientName: string;
  clientAddress: string;
  clientEmail: string;
  proposalDate: string;
  proposalSubject: string;
  proposalRefNo: string;

  // Material Brands
  roofingBrand: string;
  claddingBrand: string;
  accessoriesBrand: string;
  pipeBrand: string;
  sectionBrand: string;

  // Scope & Building Metadata
  buildingQuantity: string;
  buildingUsage: string;
  brickWallHeight: string;
  endFramesType: 'Non expandable' | 'Expandable';
  /** null = auto-calculated from active project openings (windows + rolling shutter) */
  canopyCount: number | null;
  includeErectionInQuote: boolean;
  includeCivilInQuote: boolean;

  // Bank Details
  bankName: string;
  bankAccountNo: string;
  bankIfsc: string;
  bankBranch: string;
  bankUpiId: string;
}

export const MG_LETTERHEAD_IMAGE_URL = '/assets/aistudio/IMG-20261119-WA0038_5e68c4ee.jpg';

export const formatTodayDate = (): string => {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
};

export const UPEB_MG_PRESET: Partial<ProposalSettings> = {
  companyName: 'M.G. Industries: UPEB',
  companySubtitle: 'MANUFACTURER OF ROOFING SHEET, ACCESSORIES, MS SHED, PEB SHED',
  companyGroup: 'M.G. INDUSTRIES',
  companyTagline: 'Strengthening the Universe',
  companyGstin: '23BWVPG5505L1Z7',
  companyUdyam: 'UDYAM-MP-24-0005020',
  companyFax: 'mgindustriesjbp@print.brother.com',
  companyState: '23-Madhya Pradesh',
  companyAddress: 'Vinoba Bhave Ward, Panagar, Jabalpur',
  companyPhone: '9752556113',
  companyEmail: 'mgindustriesjbp@gmail.com',
  companyLogoUrl: MG_LETTERHEAD_IMAGE_URL,
  proposalRefNo: 'MGI/UPEB/1185',
  bankName: 'BANK OF MAHARASHTRA',
  bankAccountNo: '6031 6466 239',
  bankIfsc: 'MAHB0000341',
  bankBranch: 'WRIGHT TOWN, OPP. TELEPHONE EXCH',
  bankUpiId: 'saurabhgpt143-1@okaxis',
};

export const GR_INFRA_PRESET: Partial<ProposalSettings> = {
  companyName: 'GR INFRA',
  companySubtitle: 'MANUFACTURER OF ROOFING SHEET, ACCESSORIES, MS SHED, PEB SHED',
  companyGroup: 'BY GR GROUP',
  companyTagline: 'WE DEAL QUALITY',
  companyGstin: '23AGUPA2253R1Z1',
  companyUdyam: '',
  companyFax: '',
  companyState: '23-Madhya Pradesh',
  companyAddress: 'Plot no. E-4, Anmol Commercial Park, Soortalai, Katangi road, Jabalpur (M.P.) 482002',
  companyPhone: '8962643926, 7223849316',
  companyEmail: 'grindustriesjbp@gmail.com',
  companyLogoUrl: '',
  proposalRefNo: 'GRI/Ref/1185',
  bankName: 'Central Bank of India',
  bankAccountNo: '5737018459',
  bankIfsc: 'CBIN0281618',
  bankBranch: 'DHOBHIGHAT',
  bankUpiId: '',
};

export const DEFAULT_PROPOSAL_SETTINGS: ProposalSettings = {
  companyName: 'M.G. Industries: UPEB',
  companySubtitle: 'MANUFACTURER OF ROOFING SHEET, ACCESSORIES, MS SHED, PEB SHED',
  companyGroup: 'M.G. INDUSTRIES',
  companyTagline: 'Strengthening the Universe',
  companyGstin: '23BWVPG5505L1Z7',
  companyUdyam: 'UDYAM-MP-24-0005020',
  companyFax: 'mgindustriesjbp@print.brother.com',
  companyState: '23-Madhya Pradesh',
  companyAddress: 'Vinoba Bhave Ward, Panagar, Jabalpur',
  companyPhone: '9752556113',
  companyEmail: 'mgindustriesjbp@gmail.com',
  companyLogoUrl: MG_LETTERHEAD_IMAGE_URL,
  clientName: '',
  clientAddress: 'Jabalpur (M.P.)',
  clientEmail: '',
  proposalDate: formatTodayDate(),
  proposalSubject: 'Pre-engineered structure',
  proposalRefNo: 'MGI/UPEB/1185',
  roofingBrand: 'JSW BGL AZ150 (0.50mm)',
  claddingBrand: 'JSW (0.50mm)',
  accessoriesBrand: 'JSW / M.G. Industries Standard',
  pipeBrand: 'APL Apollo / Surya / Jindal',
  sectionBrand: 'JSW / TATA / SAIL',
  buildingQuantity: '01',
  buildingUsage: 'FACTORY SHED',
  brickWallHeight: 'N/A',
  endFramesType: 'Non expandable',
  canopyCount: null,
  includeErectionInQuote: true,
  includeCivilInQuote: false,
  bankName: 'BANK OF MAHARASHTRA',
  bankAccountNo: '6031 6466 239',
  bankIfsc: 'MAHB0000341',
  bankBranch: 'WRIGHT TOWN, OPP. TELEPHONE EXCH',
  bankUpiId: 'saurabhgpt143-1@okaxis',
};

export interface ProposalComputedData {
  specs: {
    width: number;
    length: number;
    eaveHeight: number;
    roofSlope: number;
    roofType: string;
    roofProfile?: string;
    wallProfile?: string;
    frameType: string;
    hasRoof?: boolean;
    hasWalls?: boolean;
    hasPrimarySteel?: boolean;
    hasSecondarySteel?: boolean;
    hasGirts?: boolean;
    hasRidgeCap?: boolean;
    hasGutters?: boolean;
    hasGables?: boolean;
    hasCornerFlashing?: boolean;
    hasEndFlashing?: boolean;
    hasDownPipes?: boolean;
    hasTurboVents?: boolean;
    hasLouvers?: boolean;
    hasInsulation?: boolean;
    hasPolySheets?: boolean;
    hasFlanges?: boolean;
    hasProfileGate?: boolean;
    hasWindows?: boolean;
    hasCrimpedSheets?: boolean;
    hasSDScrews?: boolean;
    hasSilicon?: boolean;
    hasPVCCaps?: boolean;
    highWindVelocity?: boolean;
    snowLoad?: boolean;
  };
  dimensionUnit: 'm' | 'ft';
  areaSqM: number;
  areaSqFt: number;
  baySpacing: number;
  numFrames: number;
  endBayCount: number;
  endBaySpacing: number;
  totalSteelWeightMT: number;
  supplyAmountBeforeGst: number;
  erectionAmountBeforeGst: number;
  civilAmountBeforeGst: number;
  totalBeforeGst: number;
  gstAmount: number;
  grandTotalWithGst: number;
  supplyWithGst: number;
  erectionWithGst: number;
  turboVentUnitRate: number;
  pcpSheetUnitRate: number;
  roofColorName: string;
  wallColorName: string;
  // Exact live active quantities from project configuration
  rollingShutterCount?: number;
  windowCount?: number;
  louverCount?: number;
  rollingShutterCanopyCount?: number;
  windowCanopyCount?: number;
  totalCanopyCount?: number;
  turboVentCount?: number;
  pcpSheetCount?: number;
  downPipeCount?: number;
}

const fmtINR = (val: number): string => {
  return `Rs. ${Math.round(val).toLocaleString('en-IN')}/-`;
};

export const MATERIAL_DESIGN_SPECS = [
  { sno: '1', key: 'primary_buildup', material: 'Build-up members', spec: 'ASTM A572M Gr50 / IS 2062 E 250 / Equivalent', yield: 'Fy = 345 Mpa' },
  { sno: '2', key: 'secondary_hot', material: 'Hot Rolled Secondary Members', spec: 'IS : 2062 Gr. A / Equivalent', yield: 'Fy = 250 Mpa' },
  { sno: '3', key: 'secondary_cold', material: 'Cold Formed Secondary Members', spec: 'ASTM A572M Gr50 / Equivalent', yield: 'Fy = 345 Mpa' },
  { sno: '4', key: 'sheeting', material: 'Sheeting Panels', spec: 'ASTM A 792M', yield: 'Fy = 550 Mpa' },
  { sno: '5', key: 'primary_bracing', material: 'X-Bracing members, rods, anchor Bolts', spec: 'IS : 2062 Gr A', yield: 'Fy = 250 Mpa' },
  { sno: '6', key: 'primary_anchor', material: 'Anchor Bolts', spec: 'IS : 2062 Gr A', yield: 'Fy = 250 Mpa' },
  { sno: '7', key: 'primary_hsfg', material: 'High Strength Bolts for Primary Connections', spec: 'ASTM A 345M – ANSI 18.2.3.7 / 18.2.3.6 M', yield: '-' },
  { sno: '8', key: 'secondary_bolts', material: 'Machine Bolts for Secondary', spec: 'IS : 1364 Class 4.6 (Part 1 to 3)', yield: '-' },
];

export const WORK_SCHEDULE_ROWS = [
  { key: 'ga_submit', activity: 'Submission of GA drawings', start: 'NA', end: 'NA' },
  { key: 'ga_approve', activity: 'Approval of GA drawings', start: 'NA', end: 'NA' },
  { key: 'supply_steel', activity: 'Supply of primary and secondary structures', start: '0', end: '25' },
  { key: 'supply_sheets', activity: 'Supply of sheets and accessories', start: '35', end: '40' },
  { key: 'erect_steel', activity: 'Erection of primary and secondary structures', start: '26', end: '35' },
  { key: 'erect_sheets', activity: 'Roof sheeting and side sheeting', start: '35', end: '40' },
  { key: 'erect_acc', activity: 'Accessories and installation of flashings', start: '40', end: '45' },
];

export interface ActiveProposalContent {
  flags: {
    hasPrimary: boolean;
    hasSecondary: boolean;
    hasGirts: boolean;
    hasAnySteel: boolean;
    hasRoof: boolean;
    hasWalls: boolean;
    hasSheeting: boolean;
    hasRidge: boolean;
    hasGutters: boolean;
    hasGables: boolean;
    hasDownPipes: boolean;
    hasTurboVents: boolean;
    hasPolySheets: boolean;
    hasCornerFlashing: boolean;
    hasEndFlashing: boolean;
    hasCrimped: boolean;
    hasInsulation: boolean;
    hasFlanges: boolean;
    hasSDScrews: boolean;
    hasSilicon: boolean;
    hasPVCCaps: boolean;
    hasRollingShutter: boolean;
    hasWindows: boolean;
    hasLouvers: boolean;
    hasAnyOpenings: boolean;
    hasAnyAccessories: boolean;
  };
  autoCanopyCount: number;
  windowCanopyCount: number;
  rollingShutterCanopyCount: number;
  effectiveCanopyCount: number;
  canopyDisplayText: string;
  canopyBreakdownShort: string;
  commercialDescriptionA: string;
  commercialTotalLabel: string;
  structuralNotes: string[];
  scopeRows: [string, string][];
  structureSupplyItems: string[];
  sheetAccessorySupplyItems: string[];
  activeMaterialSpecs: { sno: string; material: string; spec: string; yield: string }[];
  supplyPaymentMilestones: { desc: string; day: string; ratio: number }[];
  activeWorkSchedule: { activity: string; start: string; end: string }[];
}

export function buildActiveProposalContent(
  settings: ProposalSettings,
  data: ProposalComputedData
): ActiveProposalContent {
  const { specs } = data;

  const hasPrimary = specs.hasPrimarySteel !== false;
  const hasSecondary = specs.hasSecondarySteel !== false;
  const hasWalls = specs.hasWalls !== false;
  const hasRoof = specs.hasRoof !== false;
  const hasGirts = specs.hasGirts !== false && hasWalls;
  const hasAnySteel = hasPrimary || hasSecondary || hasGirts;
  const hasSheeting = hasRoof || hasWalls;

  const turboVentCount = hasRoof && specs.hasTurboVents !== false ? (data.turboVentCount ?? 0) : 0;
  const pcpSheetCount = hasRoof && specs.hasPolySheets !== false ? (data.pcpSheetCount ?? 0) : 0;
  const downPipeCount = hasRoof && specs.hasDownPipes !== false ? (data.downPipeCount ?? 0) : 0;
  const rollingShutterCount = hasWalls && specs.hasProfileGate !== false ? (data.rollingShutterCount ?? 1) : 0;
  const windowCount = hasWalls && specs.hasWindows !== false ? (data.windowCount ?? 0) : 0;
  const louverCount = hasWalls && specs.hasLouvers !== false ? (data.louverCount ?? 0) : 0;

  const windowCanopyCount = hasWalls && specs.hasCrimpedSheets !== false && specs.hasWindows !== false
    ? (data.windowCanopyCount ?? windowCount)
    : 0;
  const rollingShutterCanopyCount = hasWalls && specs.hasCrimpedSheets !== false && specs.hasProfileGate !== false
    ? (data.rollingShutterCanopyCount ?? rollingShutterCount)
    : 0;
  const autoCanopyCount = data.totalCanopyCount !== undefined
    ? data.totalCanopyCount
    : windowCanopyCount + rollingShutterCanopyCount;

  const effectiveCanopyCount =
    settings.canopyCount !== null && settings.canopyCount !== undefined
      ? Math.max(0, settings.canopyCount)
      : autoCanopyCount;

  const canopyParts: string[] = [];
  if (windowCanopyCount > 0) {
    canopyParts.push(`${windowCanopyCount} Window ${windowCanopyCount === 1 ? 'Canopy' : 'Canopies'}`);
  }
  if (rollingShutterCanopyCount > 0) {
    canopyParts.push(`${rollingShutterCanopyCount} Rolling Shutter ${rollingShutterCanopyCount === 1 ? 'Canopy' : 'Canopies'}`);
  }
  const canopyBreakdownShort = canopyParts.join(' + ');
  const useBreakdown =
    effectiveCanopyCount > 0 &&
    canopyParts.length > 0 &&
    (settings.canopyCount === null || settings.canopyCount === undefined || settings.canopyCount === autoCanopyCount);

  const canopyDisplayText = effectiveCanopyCount > 0
    ? useBreakdown
      ? `${effectiveCanopyCount} nos (${canopyBreakdownShort})`
      : `${effectiveCanopyCount} nos`
    : '';

  const hasRidge = hasRoof && specs.hasRidgeCap !== false && specs.roofType !== 'Single Slope';
  const hasGutters = hasRoof && specs.hasGutters !== false;
  const hasGables = hasRoof && specs.hasGables !== false;
  const hasDownPipes = hasRoof && specs.hasDownPipes !== false && downPipeCount > 0;
  const hasTurboVents = hasRoof && specs.hasTurboVents !== false && turboVentCount > 0;
  const hasPolySheets = hasRoof && specs.hasPolySheets !== false && pcpSheetCount > 0;
  const hasCornerFlashing = hasWalls && specs.hasCornerFlashing !== false;
  const hasEndFlashing = hasWalls && specs.hasEndFlashing !== false;
  const hasCrimped = hasWalls && specs.hasCrimpedSheets !== false;
  const hasInsulation = specs.hasInsulation !== false && hasSheeting;
  const hasFlanges = specs.hasFlanges !== false && hasAnySteel;
  const hasSDScrews = specs.hasSDScrews !== false && hasSheeting;
  const hasSilicon = specs.hasSilicon !== false && hasSheeting;
  const hasPVCCaps = specs.hasPVCCaps !== false && hasSDScrews;

  const hasRollingShutter = rollingShutterCount > 0;
  const hasWindows = windowCount > 0;
  const hasLouvers = louverCount > 0;
  const hasAnyOpenings = hasRollingShutter || hasWindows || hasLouvers;

  const hasAnyAccessories =
    hasRidge ||
    hasGutters ||
    hasGables ||
    hasDownPipes ||
    hasTurboVents ||
    hasPolySheets ||
    hasCornerFlashing ||
    hasEndFlashing ||
    hasCrimped ||
    hasInsulation ||
    hasSDScrews ||
    hasSilicon ||
    effectiveCanopyCount > 0;

  const widthFt = (specs.width * 3.28084).toFixed(1);
  const lengthFt = (specs.length * 3.28084).toFixed(1);
  const heightFt = (specs.eaveHeight * 3.28084).toFixed(1);
  const slopeRatio = specs.roofSlope > 0 ? `1:${Math.round(100 / specs.roofSlope)}` : 'Flat';
  const slopeDesc = `${slopeRatio} (${specs.roofType === 'Single Slope' ? 'Single Side Slope' : specs.roofType})`;

  const widthDisplay = data.dimensionUnit === 'ft'
    ? `${widthFt} ft (${specs.width.toFixed(2)} m)`
    : `${specs.width.toFixed(2)} m (${widthFt} ft)`;
  const lengthDisplay = data.dimensionUnit === 'ft'
    ? `${lengthFt} ft (${specs.length.toFixed(2)} m)`
    : `${specs.length.toFixed(2)} m (${lengthFt} ft)`;
  const heightDisplay = data.dimensionUnit === 'ft'
    ? `${heightFt} ft (${specs.eaveHeight.toFixed(2)} m)`
    : `${specs.eaveHeight.toFixed(2)} m (${heightFt} ft)`;

  const roofingBrandStr = settings.roofingBrand?.trim() || '0.50mm JSW BGL AZ150';
  const claddingBrandStr = settings.claddingBrand?.trim() || '0.50mm JSW';
  const accessoriesBrandStr = settings.accessoriesBrand?.trim() || 'Standard';
  const pipeBrandStr = settings.pipeBrand?.trim() || 'APL Apollo / Surya / Jindal';
  const sectionBrandStr = settings.sectionBrand?.trim() || 'JSW / TATA / SAIL';

  // Active Openings description (with exact counts)
  const enabledOpenings: string[] = [];
  if (hasRollingShutter) enabledOpenings.push(`${rollingShutterCount} Rolling Shutter`);
  if (hasWindows) enabledOpenings.push(`${windowCount} ${windowCount === 1 ? 'Window' : 'Windows'}`);
  if (hasLouvers) enabledOpenings.push(`${louverCount} ${louverCount === 1 ? 'Louver' : 'Louvers'}`);

  // Active Accessories list (strictly utilized items only)
  const enabledAccessories: string[] = [];
  if (hasRidge) enabledAccessories.push('Ridge Cap');
  if (hasGutters) enabledAccessories.push('Eave Gutter');
  if (hasGables) enabledAccessories.push('Gable Flashing');
  if (hasDownPipes) enabledAccessories.push(`Downpipes (${downPipeCount} nos)`);
  if (hasTurboVents) enabledAccessories.push(`Turbo Ventilators (${turboVentCount} nos)`);
  if (hasPolySheets) enabledAccessories.push(`Polycarbonate Skylight Sheets (${pcpSheetCount} nos)`);
  if (hasInsulation) {
    const insScope = hasRoof && hasWalls ? 'Roof & Wall' : hasRoof ? 'Roof' : 'Wall';
    enabledAccessories.push(`Air Bubble Insulation (${insScope})`);
  }
  if (hasSDScrews) enabledAccessories.push(hasPVCCaps ? 'Self-Drilling Screws with PVC Caps' : 'Self-Drilling Screws');
  if (hasSilicon) enabledAccessories.push('Silicone Sealant');

  // Active Finishing / Trims list
  const enabledFinishing: string[] = [];
  if (hasEndFlashing) enabledFinishing.push('Bottom / End Trim');
  if (hasCornerFlashing) enabledFinishing.push('Corner Flashing');
  if (hasGables) enabledFinishing.push('Gable Trim');
  if (hasCrimped && effectiveCanopyCount > 0) enabledFinishing.push(`Profile Canopies (${canopyDisplayText})`);
  else if (hasCrimped) enabledFinishing.push('Crimped Sheets');

  // Commercial Quote Description A (strictly reflecting active project scope)
  const commercialParts: string[] = [];
  if (hasAnySteel) commercialParts.push('Steel Structure');
  if (hasRoof && hasWalls) commercialParts.push('Roof & Wall Sheeting');
  else if (hasRoof) commercialParts.push('Roof Sheeting');
  else if (hasWalls) commercialParts.push('Wall Cladding');
  if (hasPolySheets) commercialParts.push('PCP Skylight Sheets');
  if (hasAnyAccessories || hasAnyOpenings) commercialParts.push('Accessories');
  const commercialDescriptionA = `A - Designing, Fabrication & Supply of ${
    commercialParts.length > 0 ? commercialParts.join(', ') : 'PEB Components'
  } along with Transportation`;

  const totalLetters = ['A'];
  if (settings.includeErectionInQuote) totalLetters.push('B');
  if (settings.includeCivilInQuote) totalLetters.push(settings.includeErectionInQuote ? 'C' : 'B');
  const commercialTotalLabel = totalLetters.length > 1 ? `Total (${totalLetters.join(' + ')})` : 'Total (A)';

  // Structural & Component Notes (strictly utilized items only)
  const structuralNotes: string[] = [];
  if (hasAnySteel && data.totalSteelWeightMT > 0) {
    structuralNotes.push(`NOTE – The estimated weight of the steel structure is ${data.totalSteelWeightMT.toFixed(1)} MT (metric ton)`);
  }
  if (effectiveCanopyCount > 0) {
    structuralNotes.push(`CANOPIES – ${canopyDisplayText}`);
  }
  if (hasTurboVents) {
    structuralNotes.push(`TURBO VENTILATOR (${turboVentCount} nos) – Rs. ${data.turboVentUnitRate.toLocaleString('en-IN')} EACH`);
  }
  if (hasPolySheets) {
    structuralNotes.push(`PCP SKYLIGHT SHEET (${pcpSheetCount} nos) – Rs. ${data.pcpSheetUnitRate.toLocaleString('en-IN')} EACH`);
  }

  // Scope of Supply & Basic Description rows (ZERO 'N/A' or 'None' product rows)
  const scopeRows: [string, string][] = [];
  if (hasAnySteel) scopeRows.push(['Frame type', specs.frameType]);
  scopeRows.push(['Width', widthDisplay]);
  scopeRows.push(['Length', lengthDisplay]);
  scopeRows.push(['Clear height', heightDisplay]);
  const brickVal = settings.brickWallHeight?.trim();
  if (brickVal && brickVal.toUpperCase() !== 'N/A' && brickVal.toLowerCase() !== 'none') {
    scopeRows.push(['Brick wall (M)', brickVal]);
  }
  if (hasRoof || hasAnySteel) scopeRows.push(['Roof slope', slopeDesc]);
  if (hasAnySteel && specs.frameType === 'Multi-Span') {
    scopeRows.push(['Width module (M)', 'Multi-Span Module']);
  }
  if (hasAnySteel) {
    scopeRows.push(['Bay spacing (M)', `${Math.max(1, data.numFrames - 1)} @ ${data.baySpacing.toFixed(3)}M c/c of steel line`]);
    scopeRows.push(['End frames', settings.endFramesType || 'Non expandable']);
    scopeRows.push(['End wall bay spacing (M)', `${data.endBayCount} @ ${data.endBaySpacing.toFixed(3)}M c/c of steel line`]);
  }
  const brandParts: string[] = [];
  if (hasSecondary || hasGirts) brandParts.push(`Pipes: ${pipeBrandStr}`);
  if (hasPrimary) brandParts.push(`Sections: ${sectionBrandStr}`);
  if (brandParts.length > 0) {
    scopeRows.push(['Pipe & Section brands', brandParts.join(' | ')]);
  }
  if (hasPrimary) scopeRows.push(['Wind bracing', 'MS round']);
  if (hasAnyOpenings) scopeRows.push(['Openings', `On wall (${enabledOpenings.join(', ')})`]);
  if (hasRoof) scopeRows.push(['Roofing', `${roofingBrandStr} (${specs.roofProfile || '6v Profile'})`]);
  if (hasWalls) scopeRows.push(['Cladding', `${claddingBrandStr} (${specs.wallProfile || '7v Profile'})`]);
  if (enabledAccessories.length > 0) {
    scopeRows.push(['Accessories', `${enabledAccessories.join(', ')} (${accessoriesBrandStr})`]);
  }
  if (enabledFinishing.length > 0) {
    scopeRows.push(['Finishing', enabledFinishing.join(', ')]);
  }
  if (effectiveCanopyCount > 0) {
    scopeRows.push(['Canopies', canopyDisplayText]);
  }
  scopeRows.push([
    'Kg/m Loadings',
    `DL: 20, LL: ${specs.snowLoad ? '100' : '75'} KG/M sq, Wind ${specs.highWindVelocity ? '50' : '39'} m/sec`,
  ]);

  // List of Supply Items — Section A: STRUCTURE (strictly utilized items only)
  const structureSupplyItems: string[] = [];
  if (hasPrimary) {
    structureSupplyItems.push(`Portal frame : Built-up Plate / Section (${sectionBrandStr}) - YST-350MPA (MIN)`);
  }
  if (hasSecondary || hasGirts) {
    const secParts = [hasSecondary ? 'Roof Purlins' : '', hasGirts ? 'Side & Gable Girts' : ''].filter(Boolean).join(' & ');
    structureSupplyItems.push(`Secondary framing (${secParts}) : MS Pipe / GI Z Purlin (${pipeBrandStr}) - YST-350 MPA`);
  }
  if (effectiveCanopyCount > 0) {
    structureSupplyItems.push(`Canopies : ${canopyDisplayText}`);
  }
  if (hasPrimary) {
    structureSupplyItems.push('Wind braces : Rafter and tie level of beams and columns');
  }
  if (hasFlanges) {
    structureSupplyItems.push('Flange bracing : Included');
  }
  if (hasPrimary) {
    structureSupplyItems.push('Foundation bolts : MS round (black)');
    structureSupplyItems.push('Sag rods : MS round 12 dia');
  }
  if (hasAnySteel) {
    structureSupplyItems.push('Structural fasteners : MS/HSFG nut-bolts');
  }

  // List of Supply Items — Section B: SHEETS AND ACCESSORIES (strictly utilized items only)
  const sheetAccessorySupplyItems: string[] = [];
  if (hasRoof) {
    sheetAccessorySupplyItems.push(`Sheets for roof – ${roofingBrandStr} (${specs.roofProfile || '6v Profile'})`);
  }
  if (hasWalls) {
    sheetAccessorySupplyItems.push(`Sides, Gable & Wall Cladding – ${claddingBrandStr} (${specs.wallProfile || '7v Profile'})`);
  }
  const activeTrims: string[] = [];
  if (hasRidge) activeTrims.push('Ridge Cap');
  if (hasGables) activeTrims.push('Gable Flashing');
  if (hasCornerFlashing) activeTrims.push('Corner Flashing');
  if (hasEndFlashing) activeTrims.push('Bottom / End Trim');
  if (activeTrims.length > 0) {
    sheetAccessorySupplyItems.push(`Flashings & Trims (${activeTrims.join(', ')}) – ${accessoriesBrandStr}`);
  }
  if (effectiveCanopyCount > 0) {
    sheetAccessorySupplyItems.push(`Profile Canopies (${canopyDisplayText}) – ${claddingBrandStr}`);
  } else if (hasCrimped) {
    sheetAccessorySupplyItems.push(`Crimped Sheets – ${claddingBrandStr}`);
  }
  if (hasInsulation) {
    const insScope = hasRoof && hasWalls ? 'Roof & Wall' : hasRoof ? 'Roof' : 'Wall';
    sheetAccessorySupplyItems.push(`Air Bubble Insulation Layer (${insScope})`);
  }
  if (hasPolySheets) {
    sheetAccessorySupplyItems.push(`Skylight Polycarbonate Sheets – ${pcpSheetCount} nos`);
  }
  if (hasTurboVents) {
    sheetAccessorySupplyItems.push(`Turbo Ventilators – ${turboVentCount} nos`);
  }
  if (hasGutters || hasDownPipes) {
    const drainParts: string[] = [];
    if (hasGutters) drainParts.push(`Eave gutter (${specs.roofType === 'Single Slope' ? 'low eave end' : 'both ends'})`);
    if (hasDownPipes) drainParts.push(`rainwater downpipes (${downPipeCount} nos)`);
    sheetAccessorySupplyItems.push(`Rainwater Drainage – ${drainParts.join(' with ')}`);
  }
  if (hasAnyOpenings) {
    sheetAccessorySupplyItems.push(`Wall Openings – ${enabledOpenings.join(', ')}`);
  }
  if (hasSDScrews || hasSilicon) {
    const fixParts: string[] = [];
    if (hasSDScrews) fixParts.push(hasPVCCaps ? 'Self-drilling screws with colour-matched PVC caps & pop rivets' : 'Self-drilling screws & pop rivets');
    if (hasSilicon) fixParts.push('silicone sealant');
    sheetAccessorySupplyItems.push(`Fasteners & Sealants – ${fixParts.join(' and ')}`);
  }
  if (hasRoof || hasWalls) {
    const colorParts: string[] = [];
    if (hasRoof) colorParts.push(`Roof: ${data.roofColorName}`);
    if (hasWalls) colorParts.push(`Wall: ${data.wallColorName}`);
    sheetAccessorySupplyItems.push(`Colour Coat Scheme – As per selection (${colorParts.join(', ')})`);
  }

  // Design & Material Specifications filtered strictly to utilized materials & sequentially re-numbered
  const activeMaterialSpecs = MATERIAL_DESIGN_SPECS.filter((row) => {
    if (row.key.startsWith('primary_')) return hasPrimary;
    if (row.key.startsWith('secondary_')) return hasSecondary || hasGirts;
    if (row.key === 'sheeting') return hasSheeting;
    return true;
  }).map((row, idx) => ({
    sno: String(idx + 1),
    material: row.material,
    spec: row.spec,
    yield: row.yield,
  }));

  // Supply Payment Schedule milestones adapted to active scope
  const supplyPaymentMilestones = hasAnySteel && hasSheeting
    ? [
        { desc: '50% after dumping of pipe and other fabrication material (except sheet)', day: 'Day 1', ratio: 0.5 },
        { desc: '35% Payment before dispatch of fabricated steel structure', day: 'Day 20 to day 30', ratio: 0.35 },
        { desc: 'Remaining 15% payment before dispatch of Sheets & Accessories', day: 'Day 30 to day 40', ratio: 0.15 },
      ]
    : hasAnySteel
    ? [
        { desc: '50% advance upon order confirmation and procurement of structural steel', day: 'Day 1', ratio: 0.5 },
        { desc: '50% payment prior to dispatch of fabricated steel structure', day: 'Day 20 to day 30', ratio: 0.5 },
      ]
    : [
        { desc: '50% advance upon order confirmation and sheet/accessory procurement', day: 'Day 1', ratio: 0.5 },
        { desc: '50% payment before dispatch of Sheets & Accessories', day: 'Day 15 to day 20', ratio: 0.5 },
      ];

  // Work Schedule filtered strictly to active scope
  const activeWorkSchedule = WORK_SCHEDULE_ROWS.filter((row) => {
    if (row.key === 'supply_steel') return hasAnySteel;
    if (row.key === 'supply_sheets') return hasSheeting || hasAnyAccessories;
    if (row.key === 'erect_steel') return settings.includeErectionInQuote && hasAnySteel;
    if (row.key === 'erect_sheets') return settings.includeErectionInQuote && hasSheeting;
    if (row.key === 'erect_acc') return settings.includeErectionInQuote && (hasAnyAccessories || hasAnyOpenings);
    return true;
  }).map((row) => {
    if (row.key === 'erect_sheets') {
      const sheetLabel = hasRoof && hasWalls
        ? 'Roof sheeting and side cladding'
        : hasRoof
        ? 'Roof sheeting'
        : 'Side wall cladding';
      return { activity: sheetLabel, start: row.start, end: row.end };
    }
    return { activity: row.activity, start: row.start, end: row.end };
  });

  return {
    flags: {
      hasPrimary,
      hasSecondary,
      hasGirts,
      hasAnySteel,
      hasRoof,
      hasWalls,
      hasSheeting,
      hasRidge,
      hasGutters,
      hasGables,
      hasDownPipes,
      hasTurboVents,
      hasPolySheets,
      hasCornerFlashing,
      hasEndFlashing,
      hasCrimped,
      hasInsulation,
      hasFlanges,
      hasSDScrews,
      hasSilicon,
      hasPVCCaps,
      hasRollingShutter,
      hasWindows,
      hasLouvers,
      hasAnyOpenings,
      hasAnyAccessories,
    },
    autoCanopyCount,
    windowCanopyCount,
    rollingShutterCanopyCount,
    effectiveCanopyCount,
    canopyDisplayText,
    canopyBreakdownShort,
    commercialDescriptionA,
    commercialTotalLabel,
    structuralNotes,
    scopeRows,
    structureSupplyItems,
    sheetAccessorySupplyItems,
    activeMaterialSpecs,
    supplyPaymentMilestones,
    activeWorkSchedule,
  };
}

async function loadImageAsDataUrl(url: string): Promise<{ dataUrl: string; width: number; height: number } | null> {
  try {
    return await new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0);
          resolve({
            dataUrl: canvas.toDataURL('image/jpeg', 0.92),
            width: img.naturalWidth,
            height: img.naturalHeight,
          });
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  } catch {
    return null;
  }
}

export async function exportProposalPDF(settings: ProposalSettings, data: ProposalComputedData) {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  const letterheadImg = settings.companyLogoUrl ? await loadImageAsDataUrl(settings.companyLogoUrl) : null;
  const active = buildActiveProposalContent(settings, data);

  const clientDisplay = settings.clientName?.trim()
    ? (settings.clientName.trim().toLowerCase().startsWith('m/s') ? settings.clientName.trim() : `M/s – ${settings.clientName.trim()}`)
    : 'M/s – Valued Client';
  const clientEmailDisplay = settings.clientEmail?.trim() || 'NA';

  const drawWatermark = () => {
    doc.setTextColor(245, 247, 250);
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text(`${settings.companyName} ${settings.companyPhone ? settings.companyPhone.split(',')[0].trim() : ''}`, pageWidth / 2, pageHeight / 2, { angle: 45, align: 'center' });
    doc.setTextColor(15, 23, 42);
  };

  const drawPageHeader = (pageNumLabel: string): number => {
    drawWatermark();
    let y = 12;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(pageNumLabel, pageWidth / 2, y, { align: 'center' });
    y += 4;

    // Company banner box
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.3);
    doc.rect(margin, y, contentWidth, 12);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(settings.companyName, pageWidth / 2, y + 5, { align: 'center' });
    doc.setFontSize(8.5);
    doc.text(settings.companyTagline || 'Strengthening the Universe', pageWidth / 2, y + 10, { align: 'center' });
    y += 15;

    // Client & Ref box
    doc.rect(margin, y, contentWidth, 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(clientDisplay, margin + 3, y + 5);
    doc.text(`This ref no. ${settings.proposalRefNo || '-'}`, margin + 3, y + 10);
    if (clientEmailDisplay !== 'NA') {
      doc.text(`Email: ${clientEmailDisplay}`, pageWidth - margin - 3, y + 5, { align: 'right' });
    }
    y += 18;
    return y;
  };

  // =========================================================================
  // COVER LETTER PAGE
  // =========================================================================
  drawWatermark();
  let y = 14;
  doc.setDrawColor(71, 85, 105);
  doc.setLineWidth(0.4);

  if (letterheadImg) {
    const imgWidth = contentWidth - 4;
    const imgHeight = (letterheadImg.height / letterheadImg.width) * imgWidth;
    const boxHeight = imgHeight + 16;
    doc.rect(margin, y, contentWidth, boxHeight);
    doc.addImage(letterheadImg.dataUrl, 'JPEG', margin + 2, y + 2, imgWidth, imgHeight);

    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y + imgHeight + 4, contentWidth, 12, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text(`${settings.companyName}  •  ${settings.companyTagline}`, pageWidth / 2, y + imgHeight + 9.5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(settings.companySubtitle, pageWidth / 2, y + imgHeight + 14, { align: 'center' });
    doc.setTextColor(15, 23, 42);
    y += boxHeight + 8;
  } else {
    doc.rect(margin, y, contentWidth, 62);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.setTextColor(15, 23, 42);
    doc.text(settings.companyName, pageWidth / 2, y + 12, { align: 'center' });

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9.5);
    doc.setTextColor(37, 99, 235);
    doc.text(settings.companyTagline || 'Strengthening the Universe', pageWidth / 2, y + 18, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(settings.companySubtitle, pageWidth / 2, y + 25, { align: 'center' });

    let infoLineY = y + 32;
    const regParts: string[] = [];
    if (settings.companyGstin) regParts.push(`GSTIN: ${settings.companyGstin}`);
    if (settings.companyUdyam) regParts.push(`Udyam: ${settings.companyUdyam}`);
    if (settings.companyState) regParts.push(`State: ${settings.companyState}`);
    if (regParts.length > 0) {
      doc.text(regParts.join('  |  '), pageWidth / 2, infoLineY, { align: 'center' });
      infoLineY += 5;
    }
    if (settings.companyAddress) {
      doc.text(`Add - ${settings.companyAddress}`, pageWidth / 2, infoLineY, { align: 'center' });
      infoLineY += 5;
    }
    const contactParts: string[] = [];
    if (settings.companyPhone) contactParts.push(`Ph: ${settings.companyPhone}`);
    if (settings.companyEmail) contactParts.push(`Email: ${settings.companyEmail}`);
    if (settings.companyFax) contactParts.push(`Fax: ${settings.companyFax}`);
    if (contactParts.length > 0) {
      doc.text(contactParts.join('  |  '), pageWidth / 2, infoLineY, { align: 'center' });
    }
    y += 70;
  }

  autoTable(doc, {
    startY: y,
    body: [
      [clientDisplay],
      [`Address- ${settings.clientAddress || 'NA'}`],
      [`DATE- ${settings.proposalDate || formatTodayDate()}`],
      ...(clientEmailDisplay !== 'NA' ? [[`Email - ${clientEmailDisplay}`]] : []),
      [`Subject – ${settings.proposalSubject || 'Pre-engineered structure'}`],
      [`Ref no. – ${settings.proposalRefNo || '-'}`],
    ],
    theme: 'grid',
    styles: { fontSize: 9.5, cellPadding: 2.5, textColor: [15, 23, 42], lineColor: [100, 116, 139] },
    margin: { left: margin, right: margin },
  });

  y = (doc as any).lastAutoTable.finalY + 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  doc.text('Dear sir,', margin, y);
  y += 8;

  const p1 = `We are thankful for your enquiry for supply of PEB-shedding structure for the subject work. As per the telephonic discussions and dimensions received, we are pleased to submit our proposal for your perusal and kind consideration. Our scope of work includes engineering and fabrication of materials, supply and ${settings.includeErectionInQuote ? 'erection/sheeting thereafter ' : ''}in accordance with the annexed specifications.`;
  const p1Lines = doc.splitTextToSize(p1, contentWidth);
  doc.text(p1Lines, margin, y);
  y += p1Lines.length * 5.2 + 6;

  const p2 = `We hope that this is found in order and as per requirement. Please call us for any clarification / information as may be desired.`;
  const p2Lines = doc.splitTextToSize(p2, contentWidth);
  doc.text(p2Lines, margin, y);
  y += p2Lines.length * 5.2 + 22;

  doc.text('Yours Faithfully', margin, y);
  y += 16;
  doc.setFont('helvetica', 'bold');
  doc.text(`For ${settings.companyName}`, margin, y);
  y += 5;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(settings.companyTagline || 'Strengthening the Universe', margin, y);

  // =========================================================================
  // PAGE 1: SCOPE OF SUPPLY & BASIC DESCRIPTION
  // =========================================================================
  doc.addPage();
  y = drawPageHeader('Page 1');

  autoTable(doc, {
    startY: y,
    head: [[{ content: 'SCOPE OF SUPPLY', colSpan: 2, styles: { halign: 'center', fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' } }]],
    body: [
      ['•  Quantity', settings.buildingQuantity || '01'],
      ['•  Usage', settings.buildingUsage || 'FACTORY SHED'],
      ['•  Covered area', `${Math.round(data.areaSqFt).toLocaleString('en-IN')} SQ.FT. (${Math.round(data.areaSqM).toLocaleString('en-IN')} SQ.M.)`],
    ],
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 2, textColor: [15, 23, 42], lineColor: [100, 116, 139] },
    columnStyles: { 0: { cellWidth: 65, fontStyle: 'bold' }, 1: { fontStyle: 'bold' } },
    margin: { left: margin, right: margin },
  });

  y = (doc as any).lastAutoTable.finalY + 7;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('BASIC DESCRIPTION – Pre-Engineered Building – As per our drawing', margin, y);
  doc.line(margin, y + 1, margin + 108, y + 1);
  y += 4;

  autoTable(doc, {
    startY: y,
    body: active.scopeRows.map(([lbl, val]) => [`•  ${lbl}`, val]),
    theme: 'grid',
    styles: { fontSize: 8.2, cellPadding: 1.6, textColor: [15, 23, 42], lineColor: [100, 116, 139] },
    columnStyles: { 0: { cellWidth: 65 } },
    margin: { left: margin, right: margin },
  });

  // =========================================================================
  // PAGE 2: LIST OF SUPPLY ITEMS & EXCLUSIONS
  // =========================================================================
  doc.addPage();
  y = drawPageHeader('Page 2');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('LIST OF SUPPLY ITEMS', pageWidth / 2, y, { align: 'center' });
  y += 6;

  if (active.structureSupplyItems.length > 0) {
    doc.setFontSize(9.5);
    doc.text('A - STRUCTURE', margin, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      body: active.structureSupplyItems.map((item) => [`•  ${item}`]),
      theme: 'grid',
      styles: { fontSize: 8.5, cellPadding: 2, textColor: [15, 23, 42], lineColor: [100, 116, 139] },
      margin: { left: margin, right: margin },
    });
    y = (doc as any).lastAutoTable.finalY + 8;
  }

  if (active.sheetAccessorySupplyItems.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(active.structureSupplyItems.length > 0 ? 'B - SHEETS AND ACCESSORIES' : 'A - SHEETS AND ACCESSORIES', margin, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      body: active.sheetAccessorySupplyItems.map((item) => [`•  ${item}`]),
      theme: 'grid',
      styles: { fontSize: 8.5, cellPadding: 2, textColor: [15, 23, 42], lineColor: [100, 116, 139] },
      margin: { left: margin, right: margin },
    });
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('EXCLUSIONS', pageWidth / 2, y, { align: 'center' });
  y += 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('•   Any product or service not clearly specified in this proposal.', margin, y);
  y += 6;
  const exclLines = doc.splitTextToSize('•   The work excludes any kind of civil work as foundation, grouting, flooring, brick work, joineries, etc.', contentWidth);
  doc.text(exclLines, margin, y);

  // =========================================================================
  // PAGE 3: COMMERCIALS & TAX AND DUTIES
  // =========================================================================
  doc.addPage();
  y = drawPageHeader('Page 3');

  const unitLabel = data.dimensionUnit === 'ft' ? 'SQFT' : 'SQM';
  const qtyDisplay = data.dimensionUnit === 'ft' ? Math.round(data.areaSqFt) : Math.round(data.areaSqM);
  const rateDisplay = qtyDisplay > 0 ? (data.supplyAmountBeforeGst / qtyDisplay).toFixed(1) : '0.0';

  const commercialBody: any[] = [
    [
      active.commercialDescriptionA,
      qtyDisplay.toLocaleString('en-IN'),
      unitLabel,
      `${rateDisplay}/-`,
      fmtINR(data.supplyAmountBeforeGst),
    ],
  ];
  if (settings.includeErectionInQuote) {
    commercialBody.push([
      'B – Erection / sheeting',
      `${Math.round(data.totalSteelWeightMT * 1000).toLocaleString('en-IN')}`,
      'KGS',
      data.totalSteelWeightMT > 0 ? `${(data.erectionAmountBeforeGst / (data.totalSteelWeightMT * 1000)).toFixed(1)}/-` : '-',
      fmtINR(data.erectionAmountBeforeGst),
    ]);
  }
  if (settings.includeCivilInQuote) {
    const civilPrefix = settings.includeErectionInQuote ? 'C' : 'B';
    commercialBody.push([
      `${civilPrefix} – Civil Foundation Estimate (Included)`,
      qtyDisplay.toLocaleString('en-IN'),
      unitLabel,
      `${qtyDisplay > 0 ? (data.civilAmountBeforeGst / qtyDisplay).toFixed(1) : '0'}/-`,
      fmtINR(data.civilAmountBeforeGst),
    ]);
  }
  commercialBody.push(
    [
      { content: active.commercialTotalLabel, colSpan: 4, styles: { fontStyle: 'bold' } },
      { content: fmtINR(data.totalBeforeGst), styles: { fontStyle: 'bold' } },
    ],
    [
      { content: 'Final amount with 18% GST', colSpan: 4, styles: { fontStyle: 'bold' } },
      { content: fmtINR(data.grandTotalWithGst), styles: { fontStyle: 'bold' } },
    ]
  );

  autoTable(doc, {
    startY: y,
    head: [['Description of work', 'Quantity', 'Unit', 'Rate', 'Amount']],
    body: commercialBody,
    theme: 'grid',
    headStyles: { fillColor: [30, 30, 30], textColor: [255, 255, 255], fontSize: 9 },
    styles: { fontSize: 9, cellPadding: 2.5, textColor: [15, 23, 42], lineColor: [100, 116, 139] },
    margin: { left: margin, right: margin },
  });

  y = (doc as any).lastAutoTable.finalY + 10;
  if (active.structuralNotes.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    active.structuralNotes.forEach((note) => {
      doc.text(note, margin + 6, y);
      y += 7;
    });
    y += 5;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('TAX AND DUTIES', margin, y);
  y += 7;
  doc.setFont('helvetica', 'normal');
  doc.text('•   Our Rates are Ex-site.', margin + 6, y);
  y += 6;
  const taxLines = doc.splitTextToSize('•   If there is any change in other statutory taxes / duties or GST in the currency of works, they will be charged extra in full.', contentWidth - 6);
  doc.text(taxLines, margin + 6, y);

  // =========================================================================
  // PAGE 4 & 5: DESIGN SPECIFICATIONS & PAYMENT SCHEDULE
  // =========================================================================
  doc.addPage();
  y = drawPageHeader('Page 4 & 5');

  if (active.activeMaterialSpecs.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('Design –', margin, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text('The design, supply and fabrication of all the structural and sheeting components will be made as per your approved drawings and specifications.', margin, y, { maxWidth: contentWidth });
    y += 10;

    autoTable(doc, {
      startY: y,
      head: [['S. No.', 'Materials', 'Specifications', 'Yield strength']],
      body: active.activeMaterialSpecs.map(r => [r.sno, r.material, r.spec, r.yield]),
      theme: 'grid',
      headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8.5 },
      styles: { fontSize: 8, cellPadding: 1.8, textColor: [15, 23, 42], lineColor: [100, 116, 139] },
      columnStyles: { 0: { cellWidth: 14 }, 3: { cellWidth: 32 } },
      margin: { left: margin, right: margin },
    });

    y = (doc as any).lastAutoTable.finalY + 10;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('TERMS OF PAYMENT – PAYMENT SCHEDULE', pageWidth / 2, y, { align: 'center' });
  y += 5;
  doc.text('A', pageWidth / 2, y, { align: 'center' });
  y += 3;

  const supplyBaseForSched = settings.includeCivilInQuote ? (data.supplyWithGst + data.civilAmountBeforeGst * 1.18) : data.supplyWithGst;

  autoTable(doc, {
    startY: y,
    head: [['Description', 'Day', 'Amount (including GST 18%)']],
    body: active.supplyPaymentMilestones.map((m) => [m.desc, m.day, fmtINR(supplyBaseForSched * m.ratio)]),
    theme: 'grid',
    headStyles: { fillColor: [30, 30, 30], textColor: [255, 255, 255], fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 2.2, textColor: [15, 23, 42], lineColor: [100, 116, 139] },
    columnStyles: { 1: { halign: 'center', cellWidth: 36 }, 2: { halign: 'right', cellWidth: 48 } },
    margin: { left: margin, right: margin },
  });

  if (settings.includeErectionInQuote) {
    y = (doc as any).lastAutoTable.finalY + 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('B', pageWidth / 2, y, { align: 'center' });
    y += 5;
    doc.text('ERECTION PAYMENT SCHEDULE', pageWidth / 2, y, { align: 'center' });
    y += 3;

    autoTable(doc, {
      startY: y,
      head: [['Description', 'Day', 'Amount (includes 18% GST)']],
      body: [
        ['30% payment before the start of the Erection', 'Advance', fmtINR(data.erectionWithGst * 0.3)],
        ['60% payment after completion of erection', 'Day 35', fmtINR(data.erectionWithGst * 0.6)],
        ['10% after completion of sheeting and Accessories', 'Day 45-50', fmtINR(data.erectionWithGst * 0.1)],
      ],
      theme: 'grid',
      headStyles: { fillColor: [30, 30, 30], textColor: [255, 255, 255], fontSize: 8.5 },
      styles: { fontSize: 8.5, cellPadding: 2.2, textColor: [15, 23, 42], lineColor: [100, 116, 139] },
      columnStyles: { 1: { halign: 'center', cellWidth: 36 }, 2: { halign: 'right', cellWidth: 48 } },
      margin: { left: margin, right: margin },
    });
  }

  // =========================================================================
  // PAGE 6: TERMS AND CONDITIONS & WORK SCHEDULE
  // =========================================================================
  doc.addPage();
  y = drawPageHeader('Page 6');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('TERMS AND CONDITIONS', pageWidth / 2, y, { align: 'center' });
  y += 8;

  const drawClause = (title: string, body: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    const titlePrefix = `${title} – `;
    doc.text(titlePrefix, margin, y);
    const titleW = doc.getTextWidth(titlePrefix);
    doc.setFont('helvetica', 'normal');
    const firstLineMax = contentWidth - titleW;
    const words = body.split(' ');
    let firstLine = '';
    let restIdx = words.length;
    for (let i = 0; i < words.length; i++) {
      const test = firstLine ? `${firstLine} ${words[i]}` : words[i];
      if (doc.getTextWidth(test) <= firstLineMax) {
        firstLine = test;
      } else {
        restIdx = i;
        break;
      }
    }
    doc.text(firstLine, margin + titleW, y);
    y += 5;
    if (restIdx < words.length) {
      const remaining = words.slice(restIdx).join(' ');
      const remLines = doc.splitTextToSize(remaining, contentWidth);
      doc.text(remLines, margin, y);
      y += remLines.length * 5;
    }
    y += 4;
  };

  drawClause('Confirmation of Order', 'The order is confirmed once we receive the 50% clean advance as mentioned in payment terms on Page 4 & 5.');
  drawClause('Delivery Period', 'After receiving the 50% clean advance, purchase order is placed for procuring the materials required. The commencement of dispatches is subject to civil works and so is the completion time. The payment is the essence of contract and any deviation from payment schedule will affect the timeline of works. It shall take up to 20 - 25 days for completion.');

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('Work schedule –', margin, y);
  y += 4;

  autoTable(doc, {
    startY: y,
    head: [['Activity', 'Start day', 'End day']],
    body: active.activeWorkSchedule.map(r => [r.activity, r.start, r.end]),
    theme: 'grid',
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 9 },
    styles: { fontSize: 8.8, cellPadding: 2.2, textColor: [15, 23, 42], lineColor: [100, 116, 139] },
    columnStyles: { 1: { halign: 'center', cellWidth: 32 }, 2: { halign: 'center', cellWidth: 32 } },
    margin: { left: margin, right: margin },
  });

  // =========================================================================
  // PAGE 7: ADDITIONAL TERMS & SIGNATURES
  // =========================================================================
  doc.addPage();
  y = drawPageHeader('Page 7');

  if (active.flags.hasAnySteel) {
    drawClause('Painting', 'The structure will have two coats of Direct to Metal (DTM) (BERGER INDUSTRIAL PAINTS) prior to dispatches.');
  }
  drawClause('Validity', 'Our Rates are valid for 3 days & subject to our confirmation thereafter.');
  drawClause('Force majeure', 'Standard force majeure condition will apply.');
  drawClause('Price escalation', 'If there are any major changes (+/- 4%) in the price during the currency of works, there will be a revision in the supply prices.');
  drawClause('Inspection', 'The finished goods will be inspected by your authorized representative at our works. Our responsibility regarding the dimensional correctness shall be ceased after the inspection.');
  drawClause('Facilities required', 'Nominal amenities such as workmen rest shelter with water / electricity at site on no cost basis will be provided during full currency of work.');
  if (settings.includeErectionInQuote) {
    drawClause('Erection / sheeting', 'Erection and sheeting means lifting of the structures to their respective position, excluding any civil works such as foundation bolts grouting, flooring, etc.');
  }

  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Thanking you and assuring our best and prompt attention all the time.', margin, y);
  y += 6;
  doc.text('Yours faithfully', margin, y);
  y += 14;
  doc.setFont('helvetica', 'bold');
  doc.text(`For ${settings.companyName}`, margin, y);
  if (settings.companyEmail) {
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.text(`Mail - ${settings.companyEmail}`, margin, y);
  }
  if (settings.companyPhone) {
    y += 5;
    doc.text(`Phone - ${settings.companyPhone}`, margin, y);
  }

  const sigY = pageHeight - 28;
  const sigW = 52;
  doc.line(margin + 4, sigY, margin + 4 + sigW, sigY);
  doc.line(pageWidth - margin - 4 - sigW, sigY, pageWidth - margin - 4, sigY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(`For ${settings.companyName}`, margin + 4 + sigW / 2, sigY + 5, { align: 'center' });
  doc.text('Accepted By Client', pageWidth - margin - 4 - sigW / 2, sigY + 5, { align: 'center' });

  // =========================================================================
  // PAGE 8: BANK DETAILS
  // =========================================================================
  doc.addPage();
  y = drawPageHeader('Page 8');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Bank & Payment Details', margin, y);
  y += 8;

  const bankRows: string[][] = [
    ['Bank Name', settings.bankName || 'Not specified'],
    ['Branch', settings.bankBranch || 'Not specified'],
    ['Account Number', settings.bankAccountNo || 'Not specified'],
    ['IFSC Code', settings.bankIfsc || 'Not specified'],
  ];
  if (settings.bankUpiId?.trim()) {
    bankRows.push(['UPI ID', settings.bankUpiId.trim()]);
  }

  autoTable(doc, {
    startY: y,
    body: bankRows,
    theme: 'grid',
    styles: { fontSize: 9.5, cellPadding: 3, textColor: [15, 23, 42], lineColor: [100, 116, 139] },
    columnStyles: { 0: { cellWidth: 44, fontStyle: 'bold' } },
    margin: { left: margin, right: margin },
  });

  const safeRef = (settings.proposalRefNo || 'Proposal').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`${safeRef}_PEB_Proposal.pdf`);
}
