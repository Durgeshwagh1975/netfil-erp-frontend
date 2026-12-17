/**
 * Canonical AHU frontend constants, label formatters, and schema helpers.
 * Mirrors backend model definitions in src/model/ahu/ahuConstants.js and AhuComponentDetail.js.
 */

export const AHU_TYPE_OPTIONS = [
  { value: 'PROCESS_AHU', label: 'Process AHU' },
  { value: 'DESICCANT_AHU', label: 'Desiccant AHU' },
  { value: 'AHU', label: 'AHU' },
];

export const AHU_CONSTRUCTION_TYPE_OPTIONS = [
  { value: 'DOUBLE_SKIN', label: 'Double Skin' },
  { value: 'SINGLE_SKIN', label: 'Single Skin' },
];

export const AHU_INSULATION_TYPE_OPTIONS = [
  { value: 'ROCKWOOL', label: 'Rockwool' },
  { value: 'PUFF_FILLED', label: 'Puff Filled' },
];

export const STANDARD_SKIN_SPEC_PRESETS = {
  DOUBLE_SKIN: {
    outerSkinSpecification: {
      thickness: '0.8',
      thicknessUnit: 'mm',
      material: 'GI PP',
      finish: '',
      label: '0.8 mm GI PP',
    },
    innerSkinSpecification: {
      thickness: '0.8',
      thicknessUnit: 'mm',
      material: 'SS 304',
      finish: '',
      label: '0.8 mm SS 304',
    },
  },
  SINGLE_SKIN: {
    singleSkinSpecification: {
      thickness: '3',
      thicknessUnit: 'mm',
      material: 'SS 304',
      finish: '',
      label: '3 mm SS 304',
    },
  },
};

export const AHU_DETAIL_KINDS = {
  BLOWER: 'BLOWER_DETAIL',
  MOTOR: 'MOTOR_DETAIL',
  ELECTRIC_HEATER: 'ELECTRIC_HEATER_DETAIL',
  FILTER: 'FILTER_DETAIL',
};

export const COMPONENT_CODE_TO_DETAIL_KIND = {
  BLOWER: AHU_DETAIL_KINDS.BLOWER,
  REGENERATION_BLOWER: AHU_DETAIL_KINDS.BLOWER,
  MOTOR: AHU_DETAIL_KINDS.MOTOR,
  REGENERATION_MOTOR: AHU_DETAIL_KINDS.MOTOR,
  ELECTRIC_HEATER: AHU_DETAIL_KINDS.ELECTRIC_HEATER,
  PRE_FILTER: AHU_DETAIL_KINDS.FILTER,
  FINE_FILTER: AHU_DETAIL_KINDS.FILTER,
  HEPA_FILTER: AHU_DETAIL_KINDS.FILTER,
};

export const AHU_FILTER_COMPONENT_CODES = ['PRE_FILTER', 'FINE_FILTER', 'HEPA_FILTER'];

export const FILTER_STAGE_LABELS = {
  PRE_FILTER: 'Pre Filter',
  FINE_FILTER: 'Fine Filter',
  HEPA_FILTER: 'HEPA Filter',
  ULPA: 'ULPA Filter',
  PRE_OR_FINE: 'Pre / Fine Filter',
  UNCLASSIFIED: 'Unclassified Filter',
};

export function getOptionLabel(options, value) {
  const found = (options || []).find((opt) => opt.value === value);
  return found ? found.label : value || '—';
}

export function formatSkinSpecLabel(spec) {
  if (!spec) return '—';
  if (spec.label) return spec.label;
  const parts = [
    spec.thickness !== undefined && spec.thickness !== null ? `${spec.thickness}` : '',
    spec.thicknessUnit || 'mm',
    spec.material || '',
    spec.finish || '',
  ].filter(Boolean);
  return parts.join(' ') || '—';
}

export function getDetailKindForComponentCode(componentCode) {
  const normalized = String(componentCode || '').trim().toUpperCase();
  return COMPONENT_CODE_TO_DETAIL_KIND[normalized] || null;
}

export function isFilterComponentCode(componentCode) {
  const normalized = String(componentCode || '').trim().toUpperCase();
  return AHU_FILTER_COMPONENT_CODES.includes(normalized);
}

/**
 * Checks strict filter classification compatibility on the client side.
 * Rejects unclassified, inactive, non-FILTER, and cross-stage mismatches.
 */
export function isStrictFilterItemCompatible(item, targetComponentCode) {
  if (!item || item.productType !== 'FILTER' || item.status !== 'active') {
    return false;
  }
  const target = String(targetComponentCode || '').trim().toUpperCase();
  if (!AHU_FILTER_COMPONENT_CODES.includes(target)) {
    return false;
  }

  const category = String(item.resolvedFilterCategory || '').trim().toUpperCase();
  if (!category || category === 'UNCLASSIFIED') {
    return false;
  }
  if (category === target) {
    return true;
  }
  if (category === 'PRE_OR_FINE' && (target === 'PRE_FILTER' || target === 'FINE_FILTER')) {
    return true;
  }
  return false;
}

export function extractApiErrorMessage(err, fallback = 'An unexpected error occurred.') {
  if (!err) return fallback;
  if (err.status === 403) {
    return err?.data?.message || 'Access denied. You do not have permission to perform this action.';
  }
  if (err.status === 401) {
    return err?.data?.message || 'Session expired. Please sign in again.';
  }
  return err?.data?.message || err?.response?.data?.message || err?.message || fallback;
}
