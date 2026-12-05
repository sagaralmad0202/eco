export const DEFAULT_APPAREL_SIZE_CHART = {
  basis: "body",
  unit: "in",
  columns: ["Bust/Chest", "Brand Size"],
  rows: [
    { size: "XXS", values: [32, "XXS"] },
    { size: "XS", values: [35, "XS"] },
    { size: "S", values: [38, "S"] },
    { size: "M", values: [41, "M"] },
    { size: "L", values: [44, "L"] },
    { size: "XL", values: [47, "XL"] },
    { size: "XXL", values: [50, "XXL"] },
    { size: "3XL", values: [53, "3XL"] },
    { size: "4XL", values: [56, "4XL"] },
  ],
};

export const SIZE_MEASUREMENT_GUIDE = [
  {
    label: "Sleeve",
    description: "Measure from the shoulder seam along the outside of the arm to the cuff or hem.",
  },
  {
    label: "Shoulder",
    description: "Measure across the back from one shoulder seam to the other.",
  },
  {
    label: "Length",
    description: "Measure from the highest point of the shoulder seam to the bottom hem of the garment.",
  },
  {
    label: "Chest",
    description: "Measure around the body under the arms at the fullest part of the chest, with arms relaxed at your sides.",
  },
];

export const GARMENT_MEASUREMENT_GUIDE = [
  {
    label: "Sleeve",
    description: "Lay the garment flat and measure from the shoulder seam along the sleeve to the cuff or hem.",
  },
  {
    label: "Shoulder",
    description: "Lay the garment flat and measure across the back from one shoulder seam to the other.",
  },
  {
    label: "Length",
    description: "Measure from the highest point of the shoulder seam to the bottom hem.",
  },
  {
    label: "Chest",
    description: "Measure straight across the garment just below the armholes. Double this measurement for the garment circumference.",
  },
];
