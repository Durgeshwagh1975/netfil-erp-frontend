import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { transform } from "esbuild";

if (typeof globalThis.localStorage === "undefined") {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
}

const { checkUserPermission } = await import("../../src/features/auth/authSlice.js");
const ahuConstants = await import("../../src/pages/ahu/ahuConstants.js");
const listingHelpers = await import("../../src/utils/itemListingFilters.js");

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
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
      return [
        states[i],
        (next) => {
          states[i] = typeof next === "function" ? next(states[i]) : next;
        },
      ];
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
    if (node.props?.actions !== undefined) collectNodes(node.props.actions, pred, out);
  }
  return out;
}

function textContent(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textContent).join(" ");
  if (typeof node === "object" && node.props) {
    return [
      textContent(node.props.children),
      textContent(node.props.footer),
      textContent(node.props.actions),
      node.props.message || "",
      node.props.title || "",
    ]
      .filter(Boolean)
      .join(" ")
      .trim();
  }
  return "";
}

const iconStub = new Proxy(
  {},
  {
    get(_t, prop) {
      return (props) => ({ type: "svg", props: { "data-icon": String(prop), ...(props || {}) } });
    },
  }
);

async function compileJsx(relPath, customRequire, globals = {}) {
  const src = fs.readFileSync(path.join(FRONTEND_ROOT, relPath), "utf8");
  const { code } = await transform(src, {
    loader: "jsx",
    format: "cjs",
    jsx: "transform",
    jsxFactory: "React.createElement",
    jsxFragment: "React.Fragment",
  });
  const mod = { exports: {} };
  vm.runInNewContext(code, {
    module: mod,
    exports: mod.exports,
    console,
    setTimeout,
    clearTimeout,
    ...globals,
    require: customRequire,
  });
  return mod.exports.default || mod.exports;
}

describe("Material Traceability Phase 1 - Frontend Tests", () => {
  test("MainLayout adds Material Traceability under Purchase module with proper permission gating", async () => {
    const hoverSrc = fs.readFileSync(path.join(FRONTEND_ROOT, "src/utils/sidebarHover.js"), "utf8");
    const compiledHover = await transform(hoverSrc, { loader: "js", format: "cjs" });
    const hoverMod = { exports: {} };
    vm.runInNewContext(compiledHover.code, { module: hoverMod, exports: hoverMod.exports });

    const hooks = createHooks();
    let currentUser = {
      id: "u1",
      roles: [{ roleName: "Purchaser", permissions: [{ permissionCode: "PURCHASE_ORDER_VIEW" }] }],
      permissions: [],
    };

    const MainLayout = await compileJsx(
      "src/layouts/MainLayout.jsx",
      (id) => {
        if (id === "react") return { ...hooks.React, default: hooks.React };
        if (id === "react-router-dom") {
          return {
            Outlet: () => hooks.React.createElement("main", {}, "PAGE"),
            NavLink: ({ to, children, ...rest }) =>
              hooks.React.createElement("a", { href: to, ...rest }, typeof children === "function" ? children({ isActive: false }) : children),
            useNavigate: () => () => {},
            useLocation: () => ({ pathname: "/material-traceability" }),
          };
        }
        if (id === "../context/AuthContext") {
          return {
            useAuth: () => ({
              user: currentUser,
              logout: () => {},
              hasPermission: (p) => checkUserPermission(currentUser, p),
              isAdmin: false,
            }),
          };
        }
        if (id === "../app/hooks") {
          return { useAppDispatch: () => () => {}, useAppSelector: (sel) => sel };
        }
        if (id === "../features/ui/uiSlice") {
          return {
            toggleSidebar: () => ({}),
            setSidebarCollapsed: () => ({}),
            toggleMobileSidebar: () => ({}),
            setMobileSidebarOpen: () => ({}),
            toggleNavGroup: () => ({}),
            setNavGroups: () => ({}),
            setSearchModalOpen: () => ({}),
            setSearchQuery: () => ({}),
            selectSidebarCollapsed: false,
            selectSidebarExpandedGroups: { "purchase-module": true },
            selectMobileSidebarOpen: false,
            selectSearchModalOpen: false,
            selectSearchQuery: "",
          };
        }
        if (id === "../utils/sidebarHover") return hoverMod.exports;
        if (id === "../constants/certificateTypes") return { CERTIFICATE_TYPES: [], CERTIFICATE_TYPE_BY_SLUG: new Map() };
        if (id === "lucide-react") return iconStub;
        throw new Error(`Unexpected MainLayout import: ${id}`);
      },
      {
        window: { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ addEventListener() {}, removeEventListener() {} }), innerWidth: 1280 },
        document: { addEventListener() {}, removeEventListener() {}, elementFromPoint: () => null },
      }
    );

    hooks.reset();
    let tree = MainLayout({});
    let sidebar = collectNodes(tree, (n) => n.type === "aside")[0];
    let links = collectNodes(sidebar, (n) => n.type === "a").map((a) => a.props.href);
    assert.equal(links.includes("/material-traceability"), true);
    assert.equal(textContent(sidebar).includes("Material Traceability"), true);

    // Unauthorized role cannot see Material Traceability
    currentUser = {
      id: "u2",
      roles: [{ roleName: "DeptOnly", permissions: [{ permissionCode: "DEPARTMENT_VIEW" }] }],
      permissions: [],
    };
    hooks.reset();
    tree = MainLayout({});
    sidebar = collectNodes(tree, (n) => n.type === "aside")[0];
    links = collectNodes(sidebar, (n) => n.type === "a").map((a) => a.props.href);
    assert.equal(links.includes("/material-traceability"), false);
  });

  test("ItemList displays Raw Material Serial Number immediately below Item Code", async () => {
    const hooks = createHooks();
    const ItemList = await compileJsx("src/pages/items/ItemList.jsx", (id) => {
      if (id === "react") return { ...hooks.React, default: hooks.React };
      if (id === "../../features/products/productsApi") {
        return {
          useGetItemsQuery: () => ({
            data: {
              items: [
                {
                  _id: "i1",
                  itemCode: "ITEM-000014",
                  serialNumber: "SN-000014",
                  itemName: "Vertical Section",
                  productType: "RAW_ITEM",
                  itemCategory: { categoryCode: "RAW", categoryName: "Section" },
                  inventoryUom: { uomCode: "NOS" },
                  status: "active",
                },
              ],
              total: 1,
              totalPages: 1,
            },
            isLoading: false,
            isFetching: false,
            error: null,
            refetch: () => {},
          }),
          useGetItemFilterOptionsQuery: () => ({ data: { filterOptions: {} } }),
          useDeleteItemMutation: () => [() => ({ unwrap: async () => ({}) })],
          useUploadItemImageMutation: () => [() => ({ unwrap: async () => ({}) })],
          useRemoveItemImageMutation: () => [() => ({ unwrap: async () => ({}) })],
        };
      }
      if (id === "../../utils/itemListingFilters") return listingHelpers;
      if (id === "../../utils/rawMaterialPriceHelper") {
        return { resolveCatalogPriceDisplay: () => ({ hasApprovedPrice: false, statusKey: "NOT_SUBMITTED", statusLabel: "Not Submitted" }) };
      }
      if (id === "../../context/AuthContext") return { useAuth: () => ({ hasPermission: () => true, user: {}, isAdmin: true }) };
      if (id === "../../components/ui/PageHeader") return ({ title, actions }) => hooks.React.createElement("div", {}, title, actions);
      if (id === "../../components/ui/DataTable") {
        return ({ data, columns }) =>
          hooks.React.createElement(
            "div",
            {},
            (data || []).map((row) =>
              (columns || []).map((col) => (col.render ? col.render(row[col.key], row) : null))
            )
          );
      }
      if (id === "../../components/ui/Button") return ({ children, ...p }) => hooks.React.createElement("button", p, children);
      if (id === "../../components/ui/StatusBadge") return ({ status }) => hooks.React.createElement("span", {}, status);
      if (id === "../../components/ui/Alert") return () => null;
      if (id === "../../components/ui/Modal") return () => null;
      if (id === "./ItemFormModal") return () => null;
      if (id === "./ItemDetailModal") return () => null;
      if (id === "./DeleteItemModal") return () => null;
      if (id === "lucide-react") return iconStub;
      throw new Error(`Unexpected ItemList import: ${id}`);
    });

    hooks.reset();
    const tree = ItemList({});
    const serialBadge = collectNodes(tree, (n) => n.props?.["data-testid"] === "item-serial-badge")[0];
    assert.ok(serialBadge, "Expected Serial Number badge below Item Code");
    assert.match(textContent(serialBadge), /^SN:\s+SN-000014$/);
  });

  test("AhuTechnicalDetailForm & AhuDetail support Serial Number for Motor/Blower/Heater/Magnehelic and display SN below component name", async () => {
    const hooks = createHooks();
    const submittedPayloads = [];

    const AhuTechnicalDetailForm = await compileJsx(
      "src/pages/ahu/components/AhuTechnicalDetailForm.jsx",
      (id) => {
        if (id === "react") return { ...hooks.React, default: hooks.React };
        if (id === "../../../features/ahu/ahuApi") {
          return {
            useCreateAhuComponentDetailMutation: () => [
              (args) => ({
                unwrap: async () => {
                  submittedPayloads.push(args);
                  return { technicalDetail: { _id: "det-1", ...args } };
                },
              }),
            ],
            useUpdateAhuComponentDetailMutation: () => [() => ({ unwrap: async () => ({}) })],
            useLazyGetAhuFilterOptionsQuery: () => [() => ({ unwrap: async () => ({ filters: [] }) })],
          };
        }
        if (id === "../../../components/ui/Button") return ({ children, ...p }) => hooks.React.createElement("button", p, children);
        if (id === "../../../components/ui/Alert") return ({ message }) => hooks.React.createElement("div", {}, message);
        if (id === "../../../components/ui/StatusBadge") return ({ status, label }) => hooks.React.createElement("span", {}, label || status);
        if (id === "../../../components/ui/FormField") {
          return {
            FormField: ({ label, children }) => hooks.React.createElement("div", { "data-field": label }, children),
            Input: (p) => hooks.React.createElement("input", p),
            AsyncSelect: () => null,
          };
        }
        if (id === "../ahuConstants") return ahuConstants;
        if (id === "lucide-react") return iconStub;
        throw new Error(`Unexpected AhuTechnicalDetailForm import: ${id}`);
      }
    );

    const renderMag = () => {
      hooks.reset();
      return AhuTechnicalDetailForm({
        ahuId: "ahu-1",
        assignment: {
          _id: "assign-mag",
          status: "active",
          component: { _id: "c-mag", componentCode: "MAGNEHELIC", componentName: "Magnehelic" },
          technicalDetail: { _id: "d-mag", serialNumber: "MAG-001", range: "0-250 Pa" },
        },
        canCreateDetail: true,
        canEditDetail: true,
      });
    };

    const magTree = renderMag();
    const badge = collectNodes(magTree, (n) => n.props?.["data-testid"] === "ahu-component-serial-badge")[0];
    assert.ok(badge);
    assert.match(textContent(badge), /^SN:\s+MAG-001$/);

    // Verify AhuDetail displays SN below component name in Assigned Components list
    const detailHooks = createHooks();
    const AhuDetail = await compileJsx("src/pages/ahu/AhuDetail.jsx", (id) => {
      if (id === "react") return { ...detailHooks.React, default: detailHooks.React };
      if (id === "react-router-dom") return { useParams: () => ({ id: "ahu-1" }), useNavigate: () => () => {} };
      if (id === "../../features/ahu/ahuApi") {
        return {
          useGetAhuByIdQuery: () => ({
            data: {
              ahu: {
                _id: "ahu-1",
                name: "Cleanroom AHU",
                ahuType: "AHU",
                constructionType: "DOUBLE_SKIN",
                insulationType: "ROCKWOOL",
                isActive: true,
                componentAssignments: [
                  {
                    _id: "a1",
                    status: "active",
                    component: { _id: "c1", componentCode: "MOTOR", componentName: "Motor" },
                    technicalDetail: { _id: "d1", make: "ABB", type: "TEFC", serialNumber: "MTR-2026-01" },
                  },
                ],
                coilAssignments: [],
              },
            },
            isLoading: false,
            isFetching: false,
            error: null,
            refetch: () => {},
          }),
          useUpdateAhuStatusMutation: () => [() => ({ unwrap: async () => ({}) })],
          useUpdateAhuAssignmentsMutation: () => [() => ({ unwrap: async () => ({}) })],
          useRemoveAhuAssignmentMutation: () => [() => ({ unwrap: async () => ({}) })],
        };
      }
      if (id === "../../context/AuthContext") return { useAuth: () => ({ hasPermission: () => true }) };
      if (id === "../../components/ui/PageHeader") return ({ title, actions }) => detailHooks.React.createElement("div", {}, title, actions);
      if (id === "../../components/ui/Button") return ({ children, ...p }) => detailHooks.React.createElement("button", p, children);
      if (id === "../../components/ui/StatusBadge") return ({ status }) => detailHooks.React.createElement("span", {}, status);
      if (id === "../../components/ui/Alert") return () => null;
      if (id === "../../components/ui/ConfirmDialog") return () => null;
      if (id === "./AhuFormModal") return () => null;
      if (id === "./components/AhuComponentAssignmentModal") return () => null;
      if (id === "./components/AhuTechnicalDetailForm") return () => null;
      if (id === "./components/AhuCoilSection") return () => null;
      if (id === "./ahuConstants") return ahuConstants;
      if (id === "lucide-react") return iconStub;
      throw new Error(`Unexpected AhuDetail import: ${id}`);
    });

    detailHooks.reset();
    const ahuDetailTree = AhuDetail({});
    const listSerial = collectNodes(ahuDetailTree, (n) => n.props?.["data-testid"] === "ahu-detail-component-serial")[0];
    assert.ok(listSerial);
    assert.match(textContent(listSerial), /^SN:\s+MTR-2026-01$/);
  });

  test("MaterialTraceability page searches by Serial Number, renders read-only specs/PO/TC/AHU/Audit, and handles not-found cleanly", async () => {
    const hooks = createHooks();
    const openedPdfs = [];
    let shouldReturnNotFound = false;

    const MaterialTraceability = await compileJsx(
      "src/pages/materialTraceability/MaterialTraceability.jsx",
      (id) => {
        if (id === "react") return { ...hooks.React, default: hooks.React };
        if (id === "../../features/purchase/purchaseApi") {
          return {
            useGetMaterialTraceabilityQuery: () => ({
              data: {
                records: [
                  {
                    _id: "ms1",
                    serialNumber: "SN-000014",
                    sourceType: "RAW_MATERIAL",
                    itemCode: "RAW-000014",
                    materialName: "Vertical Section",
                    createdByEmployeeCode: "EMP-0104",
                  },
                ],
                total: 1,
                totalPages: 1,
              },
              isLoading: false,
              isFetching: false,
              refetch: () => {},
            }),
            useLazyGetMaterialTraceabilityQuery: () => [
              ({ serialNumber }) => ({
                unwrap: async () => {
                  if (shouldReturnNotFound) {
                    throw { status: 404, data: { message: `No material or AHU component found for Serial Number '${serialNumber}'` } };
                  }
                  return {
                    success: true,
                    found: true,
                    record: {
                      sourceType: "AHU_COMPONENT",
                      identity: {
                        serialNumber,
                        isAutoGenerated: false,
                        status: "active",
                        itemCode: "NFF-0001",
                        materialName: "Electric Heater",
                        categoryName: "Heater",
                        productType: "AHU_COMPONENT",
                      },
                      technicalSpecs: { moc: "SS 304", make: "Heatwell", model: "HW-18KW", rating: 18, size: "600x600" },
                      purchaseDetails: { supplierName: "Heatwell India", poNumber: "PO-2026-01", grnNumber: "GRN-2026-01", purchasePrice: 12000, purchaseCurrency: "INR" },
                      ahuAssignment: { ahuName: "Cleanroom AHU-10000", componentName: "Electric Heater", componentCode: "ELECTRIC_HEATER" },
                      stockSummary: { availableQuantity: 2, totalQuantity: 2, uomCode: "NOS" },
                      testCertificates: [
                        { _id: "cert-1", certificateNumber: "TC-2026-01", certificateType: "PRE_TEST", serialNumber, workOrderNo: "WO-01", status: "GENERATED" },
                      ],
                      audit: { createdAt: "2026-12-29T08:00:00Z", createdByEmployeeCode: "EMP-0104" },
                      history: [],
                    },
                  };
                },
              }),
              { isFetching: false },
            ],
          };
        }
        if (id === "../../components/ui/PageHeader") return ({ title, actions }) => hooks.React.createElement("div", {}, title, actions);
        if (id === "../../components/ui/Button") return ({ children, onClick, ...p }) => hooks.React.createElement("button", { onClick, ...p }, children);
        if (id === "../../components/ui/Alert") return ({ message }) => hooks.React.createElement("div", { "data-alert": "true" }, message);
        if (id === "../../components/ui/StatusBadge") return ({ status }) => hooks.React.createElement("span", {}, status);
        if (id === "../../components/ui/DataTable") return () => hooks.React.createElement("div", { "data-table": "true" });
        if (id === "../../components/ui/FormField") {
          return {
            Input: (p) => hooks.React.createElement("input", p),
            Select: ({ children, ...p }) => hooks.React.createElement("select", p, children),
          };
        }
        if (id === "../certificates/CertificateDetailModal") return () => null;
        if (id === "../../services/certificateService") {
          return {
            openCertificatePdf: async (certId) => openedPdfs.push(certId),
            downloadCertificatePdf: async () => {},
          };
        }
        if (id === "../../constants/certificateTypes") return { formatCertDateDisplay: (v) => String(v || "—") };
        if (id === "lucide-react") return iconStub;
        throw new Error(`Unexpected MaterialTraceability import: ${id}`);
      }
    );

    const render = () => {
      hooks.reset();
      return MaterialTraceability({});
    };

    let tree = render();
    // Ensure NO file upload input exists in Material Traceability (read-only)
    assert.equal(collectNodes(tree, (n) => n.type === "input" && n.props.type === "file").length, 0);

    // Search valid serial number
    const searchInput = collectNodes(tree, (n) => n.type === "input" && n.props.name === "serialNumberSearch")[0];
    searchInput.props.onChange({ target: { value: "HTR-2026-0001" } });
    tree = render();
    await collectNodes(tree, (n) => n.type === "form")[0].props.onSubmit({ preventDefault() {} });
    tree = render();

    const resultText = textContent(collectNodes(tree, (n) => n.props?.["data-testid"] === "material-traceability-result")[0]);
    assert.equal(resultText.includes("HTR-2026-0001"), true);
    assert.equal(resultText.includes("Heatwell India"), true);
    assert.equal(resultText.includes("Cleanroom AHU-10000"), true);
    assert.equal(resultText.includes("TC-2026-01"), true);
    assert.equal(resultText.includes("EMP-0104"), true);

    // View PDF reuses existing certificateService
    const viewPdfBtn = collectNodes(tree, (n) => n.type === "button" && textContent(n).includes("View PDF"))[0];
    await viewPdfBtn.props.onClick();
    assert.deepEqual(openedPdfs, ["cert-1"]);

    // Search missing serial shows clear not-found message
    shouldReturnNotFound = true;
    searchInput.props.onChange({ target: { value: "MISSING-999" } });
    tree = render();
    await collectNodes(tree, (n) => n.type === "form")[0].props.onSubmit({ preventDefault() {} });
    tree = render();
    const alertNode = collectNodes(tree, (n) => n.props?.["data-alert"] === "true")[0];
    assert.match(textContent(alertNode), /MISSING-999/);
  });
});
