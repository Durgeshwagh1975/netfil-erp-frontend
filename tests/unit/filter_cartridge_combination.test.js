import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transform } from "esbuild";
import * as itemFormConstants from "../../src/pages/items/components/itemFormConstants.js";
import * as filterCfmHelper from "../../src/utils/filterCfmHelper.js";
import * as listingHelpers from "../../src/utils/itemListingFilters.js";
import * as rawMaterialPriceHelper from "../../src/utils/rawMaterialPriceHelper.js";
import { tryResolveItemFormSubcomponent } from "./helpers/loadItemSubcomponents.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = path.resolve(__dirname, "../..");

function createHooks() {
  const states = [];
  const effectDeps = [];
  const refs = [];
  let idx = 0;
  const React = {
    Fragment: Symbol.for("react.fragment"),
    createElement(type, props, ...children) {
      const flat = children.length <= 1 ? children[0] : children;
      const merged = { ...(props || {}), children: flat };
      return typeof type === "function" ? type(merged) : { type, props: merged };
    },
    useState: (init) => {
      const i = idx++;
      if (!(i in states)) states[i] = typeof init === "function" ? init() : init;
      return [states[i], (n) => { states[i] = typeof n === "function" ? n(states[i]) : n; }];
    },
    useEffect: (fn, deps = []) => {
      const i = idx++;
      const key = JSON.stringify(deps.map((d) => (d && typeof d === "object" ? JSON.stringify(d) : d)));
      if (effectDeps[i] !== key) {
        effectDeps[i] = key;
        const cleanup = fn();
        if (typeof cleanup === "function") cleanup();
      }
    },
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useRef: (init) => {
      const i = idx++;
      if (!(i in refs)) refs[i] = { current: init };
      return refs[i];
    },
  };
  return { React, reset: () => { idx = 0; } };
}

function collectNodes(node, pred, out = []) {
  if (!node) return out;
  if (Array.isArray(node)) {
    node.forEach((c) => collectNodes(c, pred, out));
    return out;
  }
  if (typeof node === "object") {
    if (pred(node)) out.push(node);
    if (node.props?.children !== undefined) collectNodes(node.props.children, pred, out);
    if (node.props?.footer !== undefined) collectNodes(node.props.footer, pred, out);
  }
  return out;
}

function textContent(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textContent).join(" ").replace(/\s+/g, " ").trim();
  if (typeof node === "object" && node.props) {
    return [
      textContent(node.props.children),
      textContent(node.props.footer),
      node.props.title || "",
      node.props.message || "",
    ]
      .filter(Boolean)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  }
  return "";
}

const iconStub = new Proxy({}, {
  get(_t, prop) {
    return (props) => ({ type: "svg", props: { "data-icon": String(prop), ...(props || {}) } });
  },
});

async function compileJsx(relPath, customRequire) {
  const src = fs.readFileSync(path.join(FRONTEND_ROOT, relPath), "utf8");
  const { code } = await transform(src, {
    loader: "jsx",
    format: "cjs",
    jsx: "transform",
    jsxFactory: "React.createElement",
    jsxFragment: "React.Fragment",
  });
  const mod = { exports: {} };
  const fn = new Function("require", "module", "exports", code);
  fn(customRequire, mod, mod.exports);
  return mod.exports;
}

describe("Filter Catalog Cartridge & Combination Construction Types - Frontend", () => {
  test("Constants & variant compatibility strictly support BOX, FLANGE, CARTRIDGE, and COMBINATION", () => {
    assert.deepEqual(
      itemFormConstants.FILTER_CONSTRUCTION_OPTIONS.map((o) => [o.id, o.codePrefix]),
      [
        ["BOX", "NFB"],
        ["FLANGE", "NFF"],
        ["CARTRIDGE", "NFCR"],
        ["COMBINATION", "NFCM"],
      ]
    );

    const vBox = { filterClass: "Super", filterType: "Box", temperature: "50-500" };
    const vFlange = { filterClass: "Super", filterType: "Flange", temperature: "50-500" };
    const vCart = { filterClass: "Cartridge", filterType: "Cartridge", temperature: "50-500" };
    const vComb = { filterClass: "Combination", filterType: "Combination", temperature: "50-500" };

    assert.equal(itemFormConstants.isVariantCompatible(vCart, { constructionType: "CARTRIDGE", temperatureRange: "20–70 °C" }), true);
    assert.equal(itemFormConstants.isVariantCompatible(vBox, { constructionType: "CARTRIDGE", temperatureRange: "20–70 °C" }), false);
    assert.equal(itemFormConstants.isVariantCompatible(vFlange, { constructionType: "CARTRIDGE", temperatureRange: "20–70 °C" }), false);

    assert.equal(itemFormConstants.isVariantCompatible(vComb, { constructionType: "COMBINATION", temperatureRange: "20–70 °C" }), true);
    assert.equal(itemFormConstants.isVariantCompatible(vBox, { constructionType: "COMBINATION", temperatureRange: "20–70 °C" }), false);
    assert.equal(itemFormConstants.isVariantCompatible(vCart, { constructionType: "COMBINATION", temperatureRange: "20–70 °C" }), false);
  });

  test("DrawingSelector compatibility strictly filters drawings by BOX, FLANGE, CARTRIDGE, and COMBINATION", async () => {
    const drawingSelectorMod = await compileJsx("src/components/drawing/DrawingSelector.jsx", (id) => {
      if (id === "react") return { default: {}, useState: () => [null, () => {}], useEffect: () => {}, useRef: () => ({}), useMemo: (f) => f(), useCallback: (f) => f };
      if (id === "../../features/drawingMaster/drawingMasterApi") return { useGetDrawingsByFilterGradeQuery: () => ({ data: null, isFetching: false }) };
      if (id === "../ui/FormField") return { Select: () => null };
      if (id === "../../pages/drawing-master/DrawingPreviewModal") return () => null;
      if (id === "lucide-react") return iconStub;
      throw new Error(`Unexpected DrawingSelector import: ${id}`);
    });

    const { isDrawingCompatibleWithConstruction } = drawingSelectorMod;
    const boxDrw = { drawingType: "BOX", constructionType: "BOX" };
    const flgDrw = { drawingType: "FLANGE", constructionType: "FLANGE" };
    const crtDrw = { drawingType: "CARTRIDGE", constructionType: "CARTRIDGE" };
    const cmbDrw = { drawingType: "COMBINATION", constructionType: "COMBINATION" };

    assert.equal(isDrawingCompatibleWithConstruction(crtDrw, "CARTRIDGE"), true);
    assert.equal(isDrawingCompatibleWithConstruction(boxDrw, "CARTRIDGE"), false);
    assert.equal(isDrawingCompatibleWithConstruction(flgDrw, "CARTRIDGE"), false);
    assert.equal(isDrawingCompatibleWithConstruction(cmbDrw, "CARTRIDGE"), false);

    assert.equal(isDrawingCompatibleWithConstruction(cmbDrw, "COMBINATION"), true);
    assert.equal(isDrawingCompatibleWithConstruction(crtDrw, "COMBINATION"), false);
    assert.equal(isDrawingCompatibleWithConstruction(boxDrw, "COMBINATION"), false);
    assert.equal(isDrawingCompatibleWithConstruction(flgDrw, "COMBINATION"), false);
  });

  test("ItemFormModal renders CARTRIDGE & COMBINATION below BOX & FLANGE, previews NFCR/NFCM codes, computes Inner=Outer, and preserves edit mode", async () => {
    const hooks = createHooks();
    const uiStubs = {
      Button: ({ children, onClick, disabled, ...rest }) => hooks.React.createElement("button", { onClick, disabled, ...rest }, children),
      Modal: ({ isOpen, title, children, footer }) => (isOpen ? hooks.React.createElement("div", { "data-modal": title }, title, children, footer) : null),
      Alert: ({ message, children }) => hooks.React.createElement("div", { "data-alert": true }, message || children),
      FormField: ({ label, children }) => hooks.React.createElement("label", {}, label, children),
      Input: (props) => hooks.React.createElement("input", props),
      Select: ({ children, ...props }) => hooks.React.createElement("select", props, children),
    };

    const gradeDoc = {
      _id: "fg-13",
      filterGrade: "Grade 13",
      eurovent: "EU-13",
      status: "active",
      variants: [
        { _id: "v-box", filterClass: "Super", filterType: "Box", temperature: "50-500", efficiency: "99.997% @ 0.3 micron", noOfFolds: "35-38" },
        { _id: "v-crt", filterClass: "Cartridge", filterType: "Cartridge", temperature: "50-500", efficiency: "99.997% @ 0.3 micron", noOfFolds: "60-64" },
        { _id: "v-cmb", filterClass: "Combination", filterType: "Combination", temperature: "50-500", efficiency: "99.997% @ 0.3 micron", noOfFolds: "48-52" },
      ],
    };

    const nextCodeMap = {
      BOX: "NFB-0008",
      FLANGE: "NFF-0012",
      CARTRIDGE: "NFCR-0003",
      COMBINATION: "NFCM-0002",
    };

    const mod = await compileJsx("src/pages/items/ItemFormModal.jsx", (id) => {
      if (id === "react") return { ...hooks.React, default: hooks.React };
      if (id === "lucide-react") return iconStub;
      const subcomp = tryResolveItemFormSubcomponent(id, { React: hooks.React, icons: iconStub, uiStubs, priceHelper: rawMaterialPriceHelper });
      if (subcomp) return subcomp;
      if (id === "./components/itemFormConstants") return itemFormConstants;
      if (id === "../../utils/filterCfmHelper") return filterCfmHelper;
      if (id === "../../utils/itemListingFilters") return listingHelpers;
      if (id === "../../utils/rawMaterialPriceHelper") return rawMaterialPriceHelper;
      if (id === "../../components/drawing/DrawingSelector") return () => null;
      if (id === "../../components/items/DuplicateItemConfirmModal") return () => null;
      if (id === "../../features/products/productsApi") {
        return new Proxy({
          useGetNextItemCodeQuery: ({ filterType }) => ({
            data: filterType ? { filterType, nextItemCode: nextCodeMap[filterType] } : null,
            isFetching: false,
          }),
        }, {
          get(target, prop) {
            if (prop in target) return target[prop];
            if (String(prop).endsWith("Mutation")) return () => [async () => ({}), { isLoading: false }];
            return () => ({ data: {} });
          },
        });
      }
      if (id === "../../features/masterData/masterDataApi") {
        return {
          useGetItemGroupsQuery: () => ({ data: { itemGroups: [{ _id: "grp-f", groupName: "Filter", applicableProductTypes: ["FILTER"], status: "active" }] } }),
          useGetItemCategoriesQuery: () => ({ data: { itemCategories: [{ _id: "cat-f", categoryName: "Filter", categoryCode: "FILTER", itemGroup: "grp-f", status: "active" }] } }),
          useGetCategorySpecificationsQuery: () => ({ data: { specifications: [] } }),
          useGetUOMsQuery: () => ({ data: { uoms: [{ _id: "uom-nos", uomCode: "NOS", uomName: "Numbers", status: "active" }] } }),
          useGetFilterGradesQuery: () => ({ data: { filterGrades: [gradeDoc] } }),
          useGetSpecificationsQuery: () => ({ data: { specifications: [] } }),
          useLazyLookupFaceVelocityQuery: () => [() => ({ unwrap: async () => ({ matched: true, configuration: { _id: "fv-1", faceVelocity: 500, minDepth: 50, maxDepth: 650 } }) }), { isFetching: false }],
        };
      }
      if (id === "../../features/stores/storesApi") return { useGetBinsQuery: () => ({ data: { bins: [] } }) };
      if (id === "../../components/ui/Modal") return uiStubs.Modal;
      if (id === "../../components/ui/Button") return uiStubs.Button;
      if (id === "../../components/ui/Alert") return uiStubs.Alert;
      if (id === "../../components/ui/FormField") return { FormField: uiStubs.FormField, Input: uiStubs.Input, Select: uiStubs.Select };
      throw new Error(`Unexpected ItemFormModal import: ${id}`);
    });

    const ItemFormModal = mod.default || mod;

    const render = (props) => {
      hooks.reset();
      return ItemFormModal(props);
    };

    // 1. Create flow in filterOnly mode: Step 2 -> Step 3
    let tree = render({ isOpen: true, filterOnly: true, onClose: () => {}, onSuccess: () => {} });
    // Flush chained effects (itemGroup -> itemCategory -> inventoryUom)
    tree = render({ isOpen: true, filterOnly: true, onClose: () => {}, onSuccess: () => {} });
    tree = render({ isOpen: true, filterOnly: true, onClose: () => {}, onSuccess: () => {} });
    const nameInput = collectNodes(tree, (n) => n.type === "input" && n.props?.name === "itemName")[0];
    nameInput.props.onChange({ target: { name: "itemName", value: "Cartridge Test Filter" } });
    tree = render({ isOpen: true, filterOnly: true, onClose: () => {}, onSuccess: () => {} });
    const nextBtn = collectNodes(tree, (n) => n.type === "button" && textContent(n).includes("Next"))[0];
    nextBtn.props.onClick();

    // Step 3 renders all 4 Construction cards in order
    tree = render({ isOpen: true, filterOnly: true, onClose: () => {}, onSuccess: () => {} });
    const buttons = collectNodes(tree, (n) => n.type === "button");
    const constructionLabels = buttons
      .map((b) => textContent(b))
      .filter((t) => /Construction/.test(t));
    assert.equal(constructionLabels.length, 4);
    assert.ok(constructionLabels[0].includes("BOX Construction") && constructionLabels[0].includes("NFB Series"));
    assert.ok(constructionLabels[1].includes("FLANGE Construction") && constructionLabels[1].includes("NFF Series"));
    assert.ok(constructionLabels[2].includes("CARTRIDGE Construction") && constructionLabels[2].includes("NFCR Series"));
    assert.ok(constructionLabels[3].includes("COMBINATION Construction") && constructionLabels[3].includes("NFCM Series"));

    // Select CARTRIDGE -> previews NFCR-0003 and renders Cartridge dimension inputs
    const crtBtn = buttons.find((b) => textContent(b).includes("CARTRIDGE Construction"));
    crtBtn.props.onClick();
    tree = render({ isOpen: true, filterOnly: true, onClose: () => {}, onSuccess: () => {} });
    const step3CrtText = textContent(tree);
    assert.ok(step3CrtText.includes("NFCR-0003"));
    assert.ok(step3CrtText.includes("CARTRIDGE • NFCR Series"));
    assert.ok(step3CrtText.includes("Outer Diameter (MM)"));
    assert.ok(step3CrtText.includes("Inner Diameter / Core Diameter (MM)"));
    assert.ok(step3CrtText.includes("Length / Height (MM)"));
    assert.ok(step3CrtText.includes("Face / Media Velocity (FPM)"));
    assert.ok(step3CrtText.includes("Airflow (CFM)"));
    assert.ok(!step3CrtText.includes("Custom Filter Box Size (MM)"));

    // Select COMBINATION -> previews NFCM-0002 and renders Overall dimensions + Inner = Outer
    const cmbBtn = collectNodes(tree, (n) => n.type === "button" && textContent(n).includes("COMBINATION Construction"))[0];
    cmbBtn.props.onClick();
    tree = render({ isOpen: true, filterOnly: true, onClose: () => {}, onSuccess: () => {} });
    const step3CmbText = textContent(tree);
    assert.ok(step3CmbText.includes("NFCM-0002"));
    assert.ok(step3CmbText.includes("COMBINATION • NFCM Series"));
    assert.ok(step3CmbText.includes("Overall Length (MM)"));
    assert.ok(step3CmbText.includes("Overall Breadth (MM)"));
    assert.ok(step3CmbText.includes("Overall Depth (MM)"));
    assert.ok(step3CmbText.includes("Face Velocity (FPM)"));
    assert.ok(step3CmbText.includes("Airflow (CFM)"));
    assert.ok(step3CmbText.includes("COMBINATION Construction (Inner = Outer)"));

    // Select FLANGE -> preserves FLANGE Custom Filter Box Size & −60 mm Flange Allowance
    const flgBtn = collectNodes(tree, (n) => n.type === "button" && textContent(n).includes("FLANGE Construction"))[0];
    flgBtn.props.onClick();
    tree = render({ isOpen: true, filterOnly: true, onClose: () => {}, onSuccess: () => {} });
    const step3FlgText = textContent(tree);
    assert.ok(step3FlgText.includes("Custom Filter Box Size (MM)"));
    assert.ok(step3FlgText.includes("−60 mm Flange Allowance"));

    // 2. Edit flow loads existing CARTRIDGE filter without overwriting constructionType to BOX
    const editHooks = createHooks();
    const editMod = await compileJsx("src/pages/items/ItemFormModal.jsx", (id) => {
      if (id === "react") return { ...editHooks.React, default: editHooks.React };
      if (id === "lucide-react") return iconStub;
      const subcomp = tryResolveItemFormSubcomponent(id, { React: editHooks.React, icons: iconStub, uiStubs: {
        Button: ({ children, onClick, disabled, ...rest }) => editHooks.React.createElement("button", { onClick, disabled, ...rest }, children),
        Modal: ({ isOpen, title, children, footer }) => (isOpen ? editHooks.React.createElement("div", { "data-modal": title }, title, children, footer) : null),
        Alert: ({ message, children }) => editHooks.React.createElement("div", { "data-alert": true }, message || children),
        FormField: ({ label, children }) => editHooks.React.createElement("label", {}, label, children),
        Input: (props) => editHooks.React.createElement("input", props),
        Select: ({ children, ...props }) => editHooks.React.createElement("select", props, children),
      }, priceHelper: rawMaterialPriceHelper });
      if (subcomp) return subcomp;
      if (id === "./components/itemFormConstants") return itemFormConstants;
      if (id === "../../utils/filterCfmHelper") return filterCfmHelper;
      if (id === "../../utils/itemListingFilters") return listingHelpers;
      if (id === "../../utils/rawMaterialPriceHelper") return rawMaterialPriceHelper;
      if (id === "../../components/drawing/DrawingSelector") return () => null;
      if (id === "../../components/items/DuplicateItemConfirmModal") return () => null;
      if (id === "../../features/products/productsApi") {
        return new Proxy({
          useGetNextItemCodeQuery: () => ({ data: null, isFetching: false }),
        }, {
          get(target, prop) {
            if (prop in target) return target[prop];
            if (String(prop).endsWith("Mutation")) return () => [async () => ({}), { isLoading: false }];
            return () => ({ data: {} });
          },
        });
      }
      if (id === "../../features/masterData/masterDataApi") {
        return {
          useGetItemGroupsQuery: () => ({ data: { itemGroups: [{ _id: "grp-f", groupName: "Filter", applicableProductTypes: ["FILTER"], status: "active" }] } }),
          useGetItemCategoriesQuery: () => ({ data: { itemCategories: [{ _id: "cat-f", categoryName: "Filter", categoryCode: "FILTER", itemGroup: "grp-f", status: "active" }] } }),
          useGetCategorySpecificationsQuery: () => ({ data: { specifications: [] } }),
          useGetUOMsQuery: () => ({ data: { uoms: [{ _id: "uom-nos", uomCode: "NOS", uomName: "Numbers", status: "active" }] } }),
          useGetFilterGradesQuery: () => ({ data: { filterGrades: [gradeDoc] } }),
          useGetSpecificationsQuery: () => ({ data: { specifications: [] } }),
          useLazyLookupFaceVelocityQuery: () => [() => ({ unwrap: async () => ({ matched: true, configuration: { _id: "fv-1", faceVelocity: 500, minDepth: 50, maxDepth: 650 } }) }), { isFetching: false }],
        };
      }
      if (id === "../../features/stores/storesApi") return { useGetBinsQuery: () => ({ data: { bins: [] } }) };
      if (id === "../../components/ui/Modal") return ({ isOpen, title, children, footer }) => (isOpen ? editHooks.React.createElement("div", { "data-modal": title }, title, children, footer) : null);
      if (id === "../../components/ui/Button") return ({ children, onClick, disabled, ...rest }) => editHooks.React.createElement("button", { onClick, disabled, ...rest }, children);
      if (id === "../../components/ui/Alert") return ({ message, children }) => editHooks.React.createElement("div", { "data-alert": true }, message || children);
      if (id === "../../components/ui/FormField") return {
        FormField: ({ label, children }) => editHooks.React.createElement("label", {}, label, children),
        Input: (props) => editHooks.React.createElement("input", props),
        Select: ({ children, ...props }) => editHooks.React.createElement("select", props, children),
      };
      throw new Error(`Unexpected ItemFormModal import: ${id}`);
    });
    const EditItemFormModal = editMod.default || editMod;
    const editProps = {
      isOpen: true,
      filterOnly: true,
      item: {
        _id: "item-crt-1",
        itemCode: "NFCR-0001",
        itemName: "Existing Cartridge",
        productType: "FILTER",
        itemCategory: "cat-f",
        inventoryUom: "uom-nos",
        filterGrade: "fg-13",
        filterGradeVariant: "v-crt",
        constructionType: "CARTRIDGE",
        filterType: "CARTRIDGE",
        outerDiameter: 320,
        innerDiameter: 220,
        outerLength: 600,
        faceVelocity: 500,
        cfm: 1450,
        temperatureRange: "20–70 °C",
        bonding: "PU",
        gasketMoc: "EPDM",
        moc: "SS304",
        status: "active",
      },
      onClose: () => {},
      onSuccess: () => {},
    };
    const renderEdit = () => {
      editHooks.reset();
      return EditItemFormModal(editProps);
    };
    let editTree = renderEdit();
    editTree = renderEdit();
    assert.ok(textContent(editTree).includes("NFCR-0001"));
    const editNextBtn = collectNodes(editTree, (n) => n.type === "button" && textContent(n).includes("Next"))[0];
    editNextBtn.props.onClick();
    editTree = renderEdit();
    const editStep3Text = textContent(editTree);
    assert.ok(editStep3Text.includes("CARTRIDGE • NFCR Series"));
    assert.ok(editStep3Text.includes("Cartridge Dimensional Summary (MM)"));
    assert.ok(editStep3Text.includes("OD 320 × ID 220 × L 600 mm"));
  });
});
