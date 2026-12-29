import React, { useState, useMemo } from 'react';
import {
  useGetMaterialTraceabilityQuery,
  useLazyGetMaterialTraceabilityQuery,
} from '../../features/purchase/purchaseApi';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import StatusBadge from '../../components/ui/StatusBadge';
import DataTable from '../../components/ui/DataTable';
import { Input, Select } from '../../components/ui/FormField';
import CertificateDetailModal from '../certificates/CertificateDetailModal';
import { openCertificatePdf, downloadCertificatePdf } from '../../services/certificateService';
import { formatCertDateDisplay } from '../../constants/certificateTypes';
import {
  Search,
  QrCode,
  Package,
  Truck,
  Award,
  Wrench,
  History,
  FileText,
  Printer,
  Download,
  Eye,
  X,
  RefreshCw,
} from 'lucide-react';

const InfoCell = ({ label, value, mono = false }) => (
  <div className="border border-slate-200 rounded-lg px-3 py-2 bg-slate-50/50">
    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
      {label}
    </div>
    <div className={`text-xs font-semibold text-slate-900 mt-0.5 break-words ${mono ? 'font-mono' : ''}`}>
      {value !== null && value !== undefined && String(value).trim() !== '' ? value : '—'}
    </div>
  </div>
);

const formatDateTime = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'Asia/Kolkata',
  });
};

const formatDimensionsText = (dims) => {
  if (!dims) return '';
  if (dims.outerDiameter || dims.innerDiameter) {
    const parts = [];
    if (dims.outerDiameter) parts.push(`OD ${dims.outerDiameter}`);
    if (dims.innerDiameter) parts.push(`ID ${dims.innerDiameter}`);
    if (dims.outerLength) parts.push(`L ${dims.outerLength}`);
    return parts.length > 0 ? `${parts.join(' × ')} mm` : '';
  }
  if (dims.outerLength && dims.outerWidth && dims.outerDepth) {
    return `${dims.outerLength} × ${dims.outerWidth} × ${dims.outerDepth} mm`;
  }
  if (dims.innerLength && dims.innerWidth && dims.innerDepth) {
    return `${dims.innerLength} × ${dims.innerWidth} × ${dims.innerDepth} mm`;
  }
  return '';
};

const MaterialTraceability = () => {
  const [searchInput, setSearchInput] = useState('');
  const [activeSerialQuery, setActiveSerialQuery] = useState('');
  const [tracedRecord, setTracedRecord] = useState(null);
  const [searchError, setSearchError] = useState('');
  const [pdfError, setPdfError] = useState('');

  // List filter & pagination for browsing registered serials
  const [sourceFilter, setSourceFilter] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  // Read-only Certificate Detail Modal
  const [viewingCertificateId, setViewingCertificateId] = useState(null);

  const [triggerLookup, { isFetching: searching }] = useLazyGetMaterialTraceabilityQuery();

  const {
    data: listData,
    isLoading: loadingList,
    isFetching: fetchingList,
    refetch: refetchList,
  } = useGetMaterialTraceabilityQuery({
    page,
    limit: pageSize,
    ...(sourceFilter ? { sourceType: sourceFilter } : {}),
  });

  const registeredSerials = useMemo(() => listData?.records || [], [listData]);
  const totalRecords = typeof listData?.total === 'number' ? listData.total : registeredSerials.length;
  const totalPages = listData?.totalPages || Math.ceil(totalRecords / pageSize) || 1;

  const executeSerialSearch = async (rawSerial) => {
    const trimmed = String(rawSerial ?? '').trim();
    if (!trimmed) {
      setSearchError('Please enter a Serial Number to search.');
      setTracedRecord(null);
      setActiveSerialQuery('');
      return;
    }

    setSearchError('');
    setPdfError('');
    setActiveSerialQuery(trimmed);

    try {
      const res = await triggerLookup({ serialNumber: trimmed }).unwrap();
      if (res?.found && res?.record) {
        setTracedRecord(res.record);
      } else {
        setTracedRecord(null);
        setSearchError(res?.message || `No material or component found for Serial Number '${trimmed}'.`);
      }
    } catch (err) {
      setTracedRecord(null);
      const msg =
        err?.data?.message ||
        err?.message ||
        `No material or component found for Serial Number '${trimmed}'.`;
      setSearchError(msg);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    return executeSerialSearch(searchInput);
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setActiveSerialQuery('');
    setTracedRecord(null);
    setSearchError('');
    setPdfError('');
  };

  const handleViewPdf = async (certId) => {
    setPdfError('');
    try {
      await openCertificatePdf(certId);
    } catch (err) {
      setPdfError(err?.userMessage || err?.message || 'Failed to open Test Certificate PDF.');
    }
  };

  const handleDownloadPdf = async (certId, certNo) => {
    setPdfError('');
    try {
      await downloadCertificatePdf(certId, certNo);
    } catch (err) {
      setPdfError(err?.userMessage || err?.message || 'Failed to download Test Certificate PDF.');
    }
  };

  const identity = tracedRecord?.identity || {};
  const specs = tracedRecord?.technicalSpecs || {};
  const purchase = tracedRecord?.purchaseDetails || {};
  const ahuAssign = tracedRecord?.ahuAssignment || null;
  const stock = tracedRecord?.stockSummary || {};
  const certificates = tracedRecord?.testCertificates || [];
  const audit = tracedRecord?.audit || {};
  const history = tracedRecord?.history || [];
  const dimensionsText = formatDimensionsText(specs.dimensions) || specs.size || '';

  const listColumns = [
    {
      key: 'serialNumber',
      header: 'Serial Number',
      width: '150px',
      render: (val) => (
        <span className="font-mono text-xs font-bold text-blue-700">{val}</span>
      ),
    },
    {
      key: 'sourceType',
      header: 'Component Type',
      width: '150px',
      render: (val) => (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
          {val}
        </span>
      ),
    },
    {
      key: 'materialName',
      header: 'Material / Item Master',
      minWidth: '220px',
      render: (val, row) => (
        <div className="flex flex-col">
          <span className="font-semibold text-slate-900 text-xs">{val}</span>
          <span className="text-[11px] text-slate-500 font-mono">
            {[row.itemCode, row.categoryName, row.ahuName].filter(Boolean).join(' • ') || '—'}
          </span>
        </div>
      ),
    },
    {
      key: 'createdByEmployeeCode',
      header: 'Created By',
      width: '130px',
      render: (val) => (
        <span className="font-mono text-xs text-slate-700">{val || 'System'}</span>
      ),
    },
    {
      key: 'createdAt',
      header: 'Created Date',
      width: '155px',
      render: (val) => (
        <span className="text-xs text-slate-600">{formatDateTime(val)}</span>
      ),
    },
    {
      key: 'actions',
      header: 'Trace',
      width: '100px',
      align: 'right',
      render: (_, row) => (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => {
            setSearchInput(row.serialNumber);
            executeSerialSearch(row.serialNumber);
          }}
        >
          <Eye size={13} className="text-blue-600" />
          <span>Trace</span>
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Material Traceability"
        description="Search purchased materials or AHU components by Serial Number to view specifications, supplier & purchase details, existing Test Certificates, AHU assignment, and audit history."
        breadcrumbs={[
          { label: 'Purchase & Procurement' },
          { label: 'Material Traceability' },
        ]}
        actions={
          <Button
            type="button"
            variant="secondary"
            icon={RefreshCw}
            loading={fetchingList}
            onClick={() => refetchList()}
          >
            Refresh
          </Button>
        }
      />

      {/* Serial Number Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
          <div className="relative flex-1">
            <QrCode
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <Input
              name="serialNumberSearch"
              aria-label="Search by Serial Number"
              placeholder="Enter Serial Number (e.g. SN-000001)..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9 pr-8 font-mono"
            />
            {searchInput && (
              <button
                type="button"
                onClick={handleClearSearch}
                title="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <Button
            type="submit"
            variant="primary"
            icon={Search}
            loading={searching}
            className="shrink-0"
          >
            Search Serial
          </Button>
        </form>
      </div>

      {searchError && (
        <Alert
          type="warning"
          message={searchError}
          onClose={() => setSearchError('')}
        />
      )}

      {pdfError && (
        <Alert
          type="danger"
          message={pdfError}
          onClose={() => setPdfError('')}
        />
      )}

      {/* Traced Material Record View (Strictly Read-Only) */}
      {tracedRecord && (
        <div className="space-y-4" data-testid="material-traceability-result">
          {/* Identity Banner */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-lg font-bold text-blue-700">
                  {identity.serialNumber}
                </span>
                <StatusBadge status={identity.status || 'active'} />
                <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                  {tracedRecord.sourceType}
                </span>
                <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
                  {identity.isAutoGenerated ? 'Auto-Generated' : 'Manual Entry'}
                </span>
              </div>
              <div className="text-xs text-slate-600 mt-1">
                {[identity.itemCode, identity.materialName, identity.categoryName]
                  .filter(Boolean)
                  .join(' — ') || activeSerialQuery}
              </div>
            </div>
            <div className="text-right text-xs text-slate-500">
              <div>Created By (Emp Code)</div>
              <div className="font-mono font-bold text-slate-900">
                {audit.createdByEmployeeCode || audit.createdByName || 'System'}
              </div>
            </div>
          </div>

          {/* Card 1: Material & Technical Specifications */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
              <Package size={16} className="text-blue-600" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Material & Technical Specifications
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <InfoCell label="Item Code" value={identity.itemCode} mono />
              <InfoCell label="Material Name" value={identity.materialName} />
              <InfoCell label="Serial Number" value={identity.serialNumber} mono />
              <InfoCell
                label="Category / Type"
                value={[identity.categoryName, identity.productType].filter(Boolean).join(' • ')}
              />
              <InfoCell label="MOC" value={specs.moc} />
              <InfoCell label="Make" value={specs.make} />
              <InfoCell label="Model / Type" value={specs.model || specs.type} />
              <InfoCell label="Dimensions" value={dimensionsText} mono />
              <InfoCell label="HSN / Inventory UOM" value={[specs.hsnCode, specs.uomCode].filter(Boolean).join(' / ')} mono />
              <InfoCell
                label="Temperature / Grade"
                value={[specs.temperatureRange, specs.filterGrade].filter(Boolean).join(' • ')}
              />
              <InfoCell
                label="Ratings / Capacity"
                value={[
                  specs.rating !== null && specs.rating !== undefined ? `Rating: ${specs.rating}` : '',
                  specs.capacity !== null && specs.capacity !== undefined ? `Capacity: ${specs.capacity}` : '',
                  specs.ratedOutput !== null && specs.ratedOutput !== undefined ? `Output: ${specs.ratedOutput}` : '',
                  specs.rpm !== null && specs.rpm !== undefined ? `RPM: ${specs.rpm}` : '',
                  specs.staticPressure !== null && specs.staticPressure !== undefined ? `SP: ${specs.staticPressure}` : '',
                  specs.efficiency !== null && specs.efficiency !== undefined ? `Eff: ${specs.efficiency}%` : '',
                  specs.range ? `Range: ${specs.range}` : '',
                ]
                  .filter(Boolean)
                  .join(' • ')}
              />
              <div className="border border-slate-200 rounded-lg px-3 py-2 bg-slate-50/50">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                  P-CAT Document
                </div>
                <div className="mt-0.5 text-xs font-semibold">
                  {specs.pCatUrl ? (
                    <a
                      href={specs.pCatUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                    >
                      <FileText size={13} />
                      <span className="truncate">{specs.pCatFileName || 'View P-Cat PDF'}</span>
                    </a>
                  ) : (
                    <span className="text-slate-900">—</span>
                  )}
                </div>
              </div>
            </div>

            {Array.isArray(specs.specifications) && specs.specifications.length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Item Specifications
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {specs.specifications.map((sp, i) => (
                    <InfoCell
                      key={`${sp.code || sp.name}-${i}`}
                      label={sp.name || sp.code}
                      value={`${sp.value}${sp.unit ? ` ${sp.unit}` : ''}`}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Card 2 & 3: Supplier & Purchase Details + Existing Test Certificate */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs space-y-3">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                <Truck size={16} className="text-blue-600" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Supplier & Purchase Details
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <InfoCell label="Supplier" value={purchase.supplierName} />
                <InfoCell
                  label="Supplier Code / GSTIN"
                  value={[purchase.supplierCode, purchase.supplierGstin].filter(Boolean).join(' • ')}
                  mono
                />
                <InfoCell label="Purchase Order No." value={purchase.poNumber} mono />
                <InfoCell label="Purchase Date" value={formatCertDateDisplay(purchase.poDate)} />
                <InfoCell
                  label="Purchase Price"
                  value={
                    purchase.purchasePrice !== null && purchase.purchasePrice !== undefined
                      ? `${purchase.purchaseCurrency || 'INR'} ${purchase.purchasePrice}${purchase.purchasePriceUom ? ` / ${purchase.purchasePriceUom}` : ''}`
                      : '—'
                  }
                  mono
                />
                <InfoCell label="Received Date" value={formatCertDateDisplay(purchase.receivedDate)} />
                <InfoCell label="GRN Number" value={purchase.grnNumber} mono />
                <InfoCell label="Supplier Challan No." value={purchase.supplierChallanNo} mono />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <div className="flex items-center gap-2">
                  <Award size={16} className="text-emerald-600" />
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Existing Test Certificate
                  </h2>
                </div>
                <span className="text-[11px] text-slate-500">Read-Only</span>
              </div>

              {certificates.length === 0 ? (
                <div className="border border-dashed border-slate-200 rounded-lg p-6 text-center text-xs text-slate-500">
                  No Test Certificate linked or found for this Serial Number / Item yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {certificates.map((cert) => (
                    <div
                      key={cert._id}
                      className="border border-slate-200 rounded-lg p-3 bg-slate-50/60 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-bold text-slate-900">
                              {cert.certificateNumber}
                            </span>
                            <StatusBadge status={cert.status} />
                            <span className="text-[10.5px] font-mono text-slate-600">
                              {cert.certificateType}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Serial: <strong className="font-mono text-slate-800">{cert.serialNumber}</strong>
                            {' • '}Tested: <strong>{formatCertDateDisplay(cert.testedDate)}</strong>
                            {' • '}WO: <strong className="font-mono">{cert.workOrderNo}</strong>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => setViewingCertificateId(cert._id)}
                          >
                            <Eye size={12} />
                            <span>Details</span>
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => handleViewPdf(cert._id)}
                          >
                            <Printer size={12} />
                            <span>View PDF</span>
                          </Button>
                          <Button
                            type="button"
                            variant="primary"
                            size="xs"
                            onClick={() => handleDownloadPdf(cert._id, cert.certificateNumber)}
                          >
                            <Download size={12} />
                            <span>Download</span>
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Card 4 & 5: AHU Assignment + Audit & History */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs space-y-3">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                <Wrench size={16} className="text-blue-600" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  AHU Assignment & Stock Summary
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <InfoCell label="Serial Status" value={String(identity.status || 'active').toUpperCase()} />
                <InfoCell
                  label="Warehouse Stock (Avail / Total)"
                  value={`${stock.availableQuantity ?? 0} / ${stock.totalQuantity ?? 0}${stock.uomCode ? ` ${stock.uomCode}` : ''}`}
                  mono
                />
                <InfoCell label="Assigned AHU" value={ahuAssign?.ahuName} />
                <InfoCell label="AHU Type / Construction" value={[ahuAssign?.ahuType, ahuAssign?.constructionType].filter(Boolean).join(' • ')} />
                <InfoCell
                  label="Assigned Component"
                  value={ahuAssign ? [ahuAssign.componentName, ahuAssign.componentCode].filter(Boolean).join(' — ') : ''}
                />
                <InfoCell label="Assigned On" value={ahuAssign?.assignedAt ? formatDateTime(ahuAssign.assignedAt) : ''} />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs space-y-3">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                <History size={16} className="text-blue-600" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Audit & Traceability History
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <InfoCell label="Created Date" value={formatDateTime(audit.createdAt)} />
                <InfoCell
                  label="Created By (Employee Code)"
                  value={audit.createdByEmployeeCode || audit.createdByName || 'System'}
                  mono
                />
                <InfoCell label="Updated Date" value={formatDateTime(audit.updatedAt)} />
                <InfoCell
                  label="Updated By (Employee Code)"
                  value={audit.updatedByEmployeeCode || audit.updatedByName || 'System'}
                  mono
                />
              </div>

              {history.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-100 max-h-52 overflow-y-auto pr-1">
                  {history.map((ev, idx) => (
                    <div
                      key={`${ev.eventType}-${idx}`}
                      className="border-l-2 border-blue-500 pl-3 py-0.5 flex items-start justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">{ev.title}</div>
                        <div className="text-[11px] text-slate-600">
                          {ev.description} • By: <span className="font-mono">{ev.performedByEmployeeCode || 'System'}</span>
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-500 shrink-0 font-mono">
                        {formatDateTime(ev.date)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Registered Material Serial Numbers Listing */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <QrCode size={15} className="text-slate-600" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Registered Material Serial Numbers ({totalRecords})
            </h2>
          </div>
          <div className="w-48">
            <Select
              aria-label="Filter by source type"
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Sources</option>
              <option value="RAW_MATERIAL">Raw Materials</option>
              <option value="AHU_COMPONENT">AHU Components</option>
            </Select>
          </div>
        </div>

        <DataTable
          columns={listColumns}
          data={registeredSerials}
          loading={loadingList || fetchingList}
          emptyTitle="No registered serial numbers yet"
          emptyDescription="Serial numbers are generated when adding Raw Materials or AHU Component Technical Details."
          pagination={{
            currentPage: page,
            totalPages,
            totalRecords,
            pageSize,
            onPageChange: (nextPage) => setPage(nextPage),
          }}
        />
      </div>

      {/* Existing Certificate Read-Only Modal (No Reissue/Edit passed) */}
      <CertificateDetailModal
        isOpen={Boolean(viewingCertificateId)}
        onClose={() => setViewingCertificateId(null)}
        certificateId={viewingCertificateId}
      />
    </div>
  );
};

export default MaterialTraceability;
