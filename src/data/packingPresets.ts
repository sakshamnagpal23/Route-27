export interface PackingPreset {
  id: 'mountain' | 'beach' | 'winter';
  label: string;
  items: string[];
}

export const PACKING_PRESETS: PackingPreset[] = [
  {
    id: 'mountain',
    label: 'Mountain',
    items: [
      'Merino base layer & breathable fleece',
      'Waterproof hiking shoes + wool socks',
      'Lightweight rain/wind shell',
      'Daypack with rain cover & water bottle',
      'Electrolytes, blisters tape & lip balm',
      'Headlamp & polarized UV sunglasses',
    ],
  },
  {
    id: 'beach',
    label: 'Beach',
    items: [
      'Reef-safe SPF 50+ sunscreen',
      'Quick-dry microfiber towel & swimwear',
      'Waterproof dry bag / phone pouch',
      'Flip-flops or water sandals',
      'Light linen layers & sun hat',
      'After-sun aloe & mosquito repellent',
    ],
  },
  {
    id: 'winter',
    label: 'Winter',
    items: [
      'Thermal top & bottom base layers',
      'Insulated down/puffer jacket',
      'Beanie, neck gaiter & touchscreen gloves',
      'Warm wool socks & water-resistant boots',
      'Moisturizer, lip balm & hand warmers',
      'Compact umbrella / snow-grip insoles',
    ],
  },
];
