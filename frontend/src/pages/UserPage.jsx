import React, { useEffect, useRef, useState } from 'react';
import {
  Ship,
  Send,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ArrowRight,
  Package,
  IndianRupee,
  Shield,
  Anchor,
  FileText,
  Printer,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import StatusBadge from '../components/StatusBadge';

const CONTAINER_OPTIONS = ['20ft', '40ft', '40ft-HC', '20ft-Reefer', '40ft-Reefer'];
const CARGO_OPTIONS = [
  'Electronics',
  'Textiles',
  'Pharmaceuticals',
  'Lithium Batteries (DG)',
  'Industrial Solvents (DG)',
];
const PORTS = ['Mumbai', 'Nhava Sheva', 'Chennai', 'Mundra', 'Singapore', 'Rotterdam', 'Dubai (Jebel Ali)', 'Hamburg'];

function formatINR(amount) {
  if (typeof amount !== 'number' || Number.isNaN(amount)) return 'Pending';
  return `₹${amount.toLocaleString('en-IN')}`;
}

export default function UserPage({ onSwitchToBackend, onDataMutated }) {
  const [form, setForm] = useState({
    customer: 'ABC Logistics',
    containerNumber: 'CONT-1024',
    containerType: '40ft',
    cargo: 'Electronics',
    origin: 'Mumbai',
    destination: 'Singapore',
    amendment: 'Change container from 20ft to 40ft.',
  });

  const [submitting, setSubmitting] = useState(false);
  const [liveStage, setLiveStage] = useState(0);
  const [stageLabel, setStageLabel] = useState('');
  const [error, setError] = useState('');
  const [bookingResult, setBookingResult] = useState(null);
  const [invoiceData, setInvoiceData] = useState(null);
  const [history, setHistory] = useState([]);
  const invoiceRef = useRef(null);

  const loadHistory = async () => {
    try {
      const res = await api.getRequests();
      setHistory(res.requests || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadHistory();
    const socket = getSocket();

    const onThinking = (p) => {
      if (p.agent === 'Intake') {
        setLiveStage(1);
        setStageLabel('Checking your container details...');
      } else if (p.agent === 'Pricing' || p.agent === 'Vessel-Capacity') {
        setLiveStage(2);
        setStageLabel('Calculating price & ship space...');
      } else if (p.agent === 'Compliance') {
        setLiveStage(3);
        setStageLabel('Running cargo safety check...');
      } else if (p.agent === 'Supervisor') {
        setLiveStage(4);
        setStageLabel('Finalizing your booking approval...');
      }
    };

    socket.on('workflow:thinking', onThinking);
    return () => socket.off('workflow:thinking', onThinking);
  }, []);

  const applyExample = (type) => {
    setBookingResult(null);
    setInvoiceData(null);
    setError('');
    if (type === 'normal') {
      setForm({
        customer: 'ABC Logistics',
        containerNumber: 'CONT-1024',
        containerType: '40ft',
        cargo: 'Electronics',
        origin: 'Mumbai',
        destination: 'Singapore',
        amendment: 'Change container from 20ft to 40ft.',
      });
    } else {
      setForm({
        customer: 'VoltEdge Energy',
        containerNumber: 'CONT-6620',
        containerType: '20ft',
        cargo: 'Lithium Batteries (DG)',
        origin: 'Mundra',
        destination: 'Hamburg',
        amendment: 'Add UN 3480 lithium battery shipment.',
      });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    setLiveStage(1);
    setStageLabel('Sending request to Sindhu AI...');
    setBookingResult(null);
    setInvoiceData(null);

    try {
      const res = await api.createAndRunRequest({
        ...form,
        mode: 'controlled',
        injectedFailure: 'NONE',
      });
      setLiveStage(4);
      setBookingResult(res);
      await loadHistory();
      if (onDataMutated) onDataMutated();
    } catch (err) {
      setError(err.message || 'Could not submit request');
      setLiveStage(0);
    } finally {
      setSubmitting(false);
    }
  };

  const openInvoiceFromRun = (reqObj, pricingObj, capacityObj, complianceObj) => {
    const total = pricingObj?.estimatedCostINR ?? reqObj.canonicalState?.estimatedCostINR ?? 142500;
    const baseRate = pricingObj?.baseRateINR ?? Math.round((total - 6800) / 1.15);
    const multiplier = pricingObj?.routeMultiplier ?? 1.15;
    const adminFee = pricingObj?.amendmentFeeINR ?? 6800;
    const freightAdjusted = Math.round(baseRate * multiplier);
    const routeDelta = freightAdjusted - baseRate;

    setInvoiceData({
      invoiceNumber: `INV-${reqObj.requestId.replace('REQ-', '')}`,
      issuedAt: new Date(reqObj.createdAt || Date.now()).toLocaleString(),
      request: reqObj,
      pricing: {
        baseRateINR: baseRate,
        routeMultiplier: multiplier,
        routeDeltaINR: routeDelta,
        amendmentFeeINR: adminFee,
        totalINR: freightAdjusted + adminFee,
        ruleId: pricingObj?.pricingRuleId || 'RULE-TARIFF-2026-V2',
      },
      capacity: capacityObj || {
        vesselName: reqObj.canonicalState?.vesselName || 'MV Sindhu Meridian',
        vesselId: 'VSL-SM-01',
        etd: '2026-12-08T14:00:00Z',
        teuRequired: reqObj.containerType?.startsWith('40ft') ? 2 : 1,
      },
      compliance: complianceObj || {
        dangerousGoods: Boolean(reqObj.canonicalState?.dangerousGoodsFlag),
        imdgClass: reqObj.canonicalState?.dangerousGoodsFlag ? 'IMDG Regulated Dangerous Goods' : 'General Non-Hazardous Cargo',
      },
    });

    setTimeout(() => {
      invoiceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const userStages = [
    { num: 1, title: 'Details Checked' },
    { num: 2, title: 'Price & Ship Space' },
    { num: 3, title: 'Safety Check' },
    { num: 4, title: 'Final Result' },
  ];

  const pricing = bookingResult?.agentOutputs?.pricing;
  const capacity = bookingResult?.agentOutputs?.capacity;
  const compliance = bookingResult?.agentOutputs?.compliance;
  const req = bookingResult?.request;

  return (
    <div className="page-container" style={{ maxWidth: 1060 }}>
      {/* Clean Header Card */}
      <div className="card no-print">
        <div className="card-header" style={{ marginBottom: 4 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 22, display: 'flex', alignItems: 'center', gap: 9 }}>
              <Ship size={22} color="#2563eb" /> Customer Booking Change Portal
            </h1>
            <p className="card-desc" style={{ fontSize: 14, marginTop: 4 }}>
              Submit a container change to get a clear summary, itemized price quote, and printable invoice. Open{' '}
              <button
                type="button"
                onClick={onSwitchToBackend}
                style={{
                  border: 'none',
                  background: 'none',
                  color: 'var(--accent-blue)',
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: 0,
                  textDecoration: 'underline',
                  fontSize: 14,
                }}
              >
                Backend &amp; Live AI
              </button>{' '}
              to watch the 5 AI agents process it live.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyExample('normal')}>
              Normal Example
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyExample('dg')}>
              Dangerous Cargo Example
            </button>
          </div>
        </div>
      </div>

      {/* Form + Summary & Pricing */}
      <div className="grid grid-2 no-print">
        <form onSubmit={handleSubmit} className="card form-grid">
          <div className="form-field full" style={{ marginBottom: 4 }}>
            <h2 className="card-title">Request a Container Change</h2>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="u-cust">Company Name</label>
            <input
              id="u-cust"
              className="form-input"
              value={form.customer}
              onChange={(e) => setForm({ ...form, customer: e.target.value })}
              required
            />
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="u-cont">Container Number</label>
            <input
              id="u-cont"
              className="form-input mono-code"
              value={form.containerNumber}
              onChange={(e) => setForm({ ...form, containerNumber: e.target.value.toUpperCase() })}
              required
            />
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="u-size">New Container Size</label>
            <select
              id="u-size"
              className="form-select"
              value={form.containerType}
              onChange={(e) => setForm({ ...form, containerType: e.target.value })}
            >
              {CONTAINER_OPTIONS.map((sz) => <option key={sz} value={sz}>{sz}</option>)}
            </select>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="u-cargo">Cargo Type</label>
            <select
              id="u-cargo"
              className="form-select"
              value={form.cargo}
              onChange={(e) => setForm({ ...form, cargo: e.target.value })}
            >
              {CARGO_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="u-orig">From Port</label>
            <select
              id="u-orig"
              className="form-select"
              value={form.origin}
              onChange={(e) => setForm({ ...form, origin: e.target.value })}
            >
              {PORTS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="u-dest">To Port</label>
            <select
              id="u-dest"
              className="form-select"
              value={form.destination}
              onChange={(e) => setForm({ ...form, destination: e.target.value })}
            >
              {PORTS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>

          <div className="form-field full">
            <label className="form-label" htmlFor="u-amend">What would you like to change?</label>
            <textarea
              id="u-amend"
              rows={2}
              className="form-textarea"
              value={form.amendment}
              onChange={(e) => setForm({ ...form, amendment: e.target.value })}
              required
            />
          </div>

          {error && (
            <div className="form-field full">
              <div className="badge red">{error}</div>
            </div>
          )}

          <div className="form-field full" style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? (
                <>
                  <span className="pulse-dot" /> Checking Booking...
                </>
              ) : (
                <>
                  <Send size={15} /> Submit Booking Change
                </>
              )}
            </button>
          </div>
        </form>

        {/* Summary, Quote & Invoice Button */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <h2 className="card-title">Booking Summary &amp; Quote</h2>
            <p className="card-desc">Live progress, full price breakdown, ship schedule, and invoice</p>
          </div>

          <div className="progress-track">
            <div
              className="progress-fill"
              style={{ width: `${submitting || bookingResult ? (liveStage / 4) * 100 : 0}%` }}
            />
          </div>

          <div className="grid grid-2" style={{ gap: 8 }}>
            {userStages.map((st) => {
              const active = submitting && liveStage === st.num;
              const done = (bookingResult && liveStage >= st.num) || (submitting && liveStage > st.num);
              return (
                <div
                  key={st.num}
                  className={`pipeline-node ${active ? 'thinking' : done ? 'done' : ''}`}
                >
                  <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>{st.num}. {st.title}</span>
                    {active && <span className="pulse-dot" style={{ color: '#2563eb' }} />}
                  </div>
                </div>
              );
            })}
          </div>

          {submitting && (
            <div className="badge blue" style={{ alignSelf: 'flex-start' }}>
              <Clock size={13} /> {stageLabel}
            </div>
          )}

          {!submitting && !bookingResult && (
            <div style={{ padding: '32px 12px', textAlign: 'center', color: 'var(--text-muted)', marginTop: 'auto', marginBottom: 'auto' }}>
              <Package size={30} style={{ opacity: 0.4, marginBottom: 8 }} />
              <div>Submit the form to get your booking summary and generate a printable invoice.</div>
            </div>
          )}

          {req && (
            <div className="section-stack" style={{ gap: 12 }}>
              <div
                className={`timeline-item ${
                  req.status === 'completed'
                    ? 'success'
                    : req.status === 'requires_verification'
                      ? 'warning'
                      : 'error'
                }`}
              >
                <div className="timeline-head">
                  <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14.5 }}>
                    {req.status === 'completed' ? (
                      <CheckCircle2 size={17} color="#16a34a" />
                    ) : (
                      <AlertTriangle size={17} color="#d97706" />
                    )}
                    {req.status === 'completed'
                      ? 'Booking Summary: Approved'
                      : 'Booking Summary: Safety Check Needed'}
                  </strong>
                  <span className="mono-code" style={{ fontWeight: 700 }}>{req.requestId}</span>
                </div>
                <div style={{ fontSize: 13, marginTop: 4 }}>
                  <strong>{req.customer}</strong> · {req.containerNumber} ({req.containerType}) · {req.cargo} ·{' '}
                  {req.origin} → {req.destination}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                  {req.finalSummary}
                </div>
              </div>

              {pricing && (
                <div className="metric-card" style={{ gap: 8 }}>
                  <div className="metric-top">
                    <strong style={{ fontSize: 13.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <IndianRupee size={15} color="#2563eb" /> Pricing Summary
                    </strong>
                    <span className="badge blue">Size: {pricing.containerTypeAssessed}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span style={{ color: 'var(--text-muted)' }}>Base Freight Rate</span>
                    <span className="tabular-nums">{formatINR(pricing.baseRateINR)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span style={{ color: 'var(--text-muted)' }}>
                      Route Factor ({req.origin} → {req.destination})
                    </span>
                    <span className="tabular-nums">× {pricing.routeMultiplier}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span style={{ color: 'var(--text-muted)' }}>Amendment Processing Fee</span>
                    <span className="tabular-nums">{formatINR(pricing.amendmentFeeINR)}</span>
                  </div>
                  <div
                    style={{
                      borderTop: '1px solid var(--border-default)',
                      paddingTop: 8,
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 15,
                      fontWeight: 700,
                    }}
                  >
                    <span>Total Amount</span>
                    <span className="tabular-nums" style={{ color: 'var(--accent-blue)' }}>
                      {formatINR(pricing.estimatedCostINR)}
                    </span>
                  </div>
                </div>
              )}

              <div className="grid grid-2" style={{ gap: 10 }}>
                {capacity && (
                  <div className="metric-card" style={{ gap: 4 }}>
                    <strong style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Anchor size={14} color="#2563eb" /> Vessel &amp; Space
                    </strong>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{capacity.vesselName}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      ETD: {new Date(capacity.etd).toLocaleDateString()} · {capacity.slotsAvailable} slots open
                    </div>
                  </div>
                )}

                {compliance && (
                  <div className="metric-card" style={{ gap: 4 }}>
                    <strong style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Shield size={14} color={compliance.dangerousGoods ? '#d97706' : '#16a34a'} /> Cargo Safety
                    </strong>
                    <div style={{ fontSize: 12.5, fontWeight: 600 }}>
                      {compliance.dangerousGoods ? 'Dangerous Goods Hold' : 'Cleared Non-Hazardous'}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{compliance.imdgClass}</div>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => openInvoiceFromRun(req, pricing, capacity, compliance)}
                >
                  <FileText size={15} /> Generate Invoice
                </button>
                <button type="button" className="btn btn-secondary" onClick={onSwitchToBackend}>
                  Watch AI Execution <ArrowRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* PRINTABLE FREIGHT INVOICE */}
      {invoiceData && (
        <div ref={invoiceRef} className="invoice-sheet">
          <div className="invoice-header">
            <div>
              <div style={{ fontSize: 19, fontWeight: 800, color: '#0b192c', letterSpacing: '0.03em' }}>
                SINDHU SHIPPING LINE
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Container Booking Amendment &amp; Freight Invoice
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="mono-code" style={{ fontSize: 16, fontWeight: 700, color: '#2563eb' }}>
                {invoiceData.invoiceNumber}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Issued: {invoiceData.issuedAt}
              </div>
              <div style={{ marginTop: 4 }}>
                <StatusBadge
                  status={invoiceData.request.status}
                  label={
                    invoiceData.request.status === 'completed'
                      ? 'APPROVED FOR SAILING'
                      : 'PENDING SAFETY CLEARANCE'
                  }
                />
              </div>
            </div>
          </div>

          <div className="invoice-meta-grid">
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)' }}>BILL TO</div>
              <div style={{ fontWeight: 700, fontSize: 14, marginTop: 2 }}>{invoiceData.request.customer}</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Booking Ref: <span className="mono-code">{invoiceData.request.requestId}</span>
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)' }}>SHIPMENT DETAILS</div>
              <div style={{ fontWeight: 600, fontSize: 13.5, marginTop: 2 }}>
                {invoiceData.request.containerNumber} ({invoiceData.request.containerType})
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                {invoiceData.request.origin} → {invoiceData.request.destination}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Cargo: {invoiceData.request.cargo}</div>
            </div>
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)' }}>VESSEL &amp; COMPLIANCE</div>
              <div style={{ fontWeight: 600, fontSize: 13.5, marginTop: 2 }}>{invoiceData.capacity.vesselName}</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                ETD: {new Date(invoiceData.capacity.etd).toLocaleDateString()} · {invoiceData.capacity.teuRequired} TEU
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{invoiceData.compliance.imdgClass}</div>
            </div>
          </div>

          <div style={{ fontSize: 12.5, marginBottom: 14, color: 'var(--text-secondary)' }}>
            <strong>Amendment Description:</strong> {invoiceData.request.amendment}
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Charge Description</th>
                  <th>Rule / Basis</th>
                  <th style={{ textAlign: 'right' }}>Amount (INR)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Base Container Freight ({invoiceData.request.containerType})</td>
                  <td className="mono-code">{invoiceData.pricing.ruleId}</td>
                  <td className="tabular-nums" style={{ textAlign: 'right' }}>
                    {formatINR(invoiceData.pricing.baseRateINR)}
                  </td>
                </tr>
                <tr>
                  <td>
                    Route Adjustment ({invoiceData.request.origin} → {invoiceData.request.destination})
                  </td>
                  <td>Multiplier × {invoiceData.pricing.routeMultiplier}</td>
                  <td className="tabular-nums" style={{ textAlign: 'right' }}>
                    {invoiceData.pricing.routeDeltaINR >= 0 ? '+ ' : ''}
                    {formatINR(invoiceData.pricing.routeDeltaINR)}
                  </td>
                </tr>
                <tr>
                  <td>Booking Amendment Processing Fee</td>
                  <td>Standard Amendment Tariff</td>
                  <td className="tabular-nums" style={{ textAlign: 'right' }}>
                    {formatINR(invoiceData.pricing.amendmentFeeINR)}
                  </td>
                </tr>
                <tr>
                  <td colSpan={2} style={{ fontWeight: 700, fontSize: 15, textAlign: 'right' }}>
                    Total Invoice Amount
                  </td>
                  <td className="tabular-nums" style={{ fontWeight: 800, fontSize: 16, textAlign: 'right', color: '#2563eb' }}>
                    {formatINR(invoiceData.pricing.totalINR)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div
            className="no-print"
            style={{ marginTop: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}
          >
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Generated from verified deterministic tariff &amp; capacity records.
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setInvoiceData(null)}>
                <X size={14} /> Close
              </button>
              <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                <Printer size={15} /> Print / Save as PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Recent Bookings with Price, Vessel & Quick Invoice */}
      <div className="card no-print">
        <div className="card-header" style={{ marginBottom: 10 }}>
          <h2 className="card-title">Recent Customer Requests</h2>
          <span className="badge slate">{history.length} total</span>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Booking ID</th>
                <th>Customer</th>
                <th>Container &amp; Cargo</th>
                <th>Route</th>
                <th>Vessel</th>
                <th>Est. Cost</th>
                <th>Status</th>
                <th>Invoice</th>
              </tr>
            </thead>
            <tbody>
              {history.slice(0, 8).map((r) => (
                <tr key={r.requestId}>
                  <td className="mono-code">{r.requestId}</td>
                  <td><strong>{r.customer}</strong></td>
                  <td>
                    <div>{r.containerNumber} ({r.containerType})</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{r.cargo}</div>
                  </td>
                  <td>{r.origin} → {r.destination}</td>
                  <td style={{ fontSize: 12.5 }}>{r.canonicalState?.vesselName || '—'}</td>
                  <td className="tabular-nums" style={{ fontWeight: 600 }}>
                    {r.canonicalState?.estimatedCostINR ? formatINR(r.canonicalState.estimatedCostINR) : '—'}
                  </td>
                  <td>
                    <StatusBadge
                      status={r.status}
                      label={
                        r.status === 'completed'
                          ? 'Approved'
                          : r.status === 'requires_verification'
                            ? 'Safety Check'
                            : r.status
                      }
                    />
                  </td>
                  <td>
                    {r.status !== 'failed' && r.canonicalState?.estimatedCostINR ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          openInvoiceFromRun(r, r.pricingDetail, r.capacityDetail, r.complianceDetail)
                        }
                      >
                        <FileText size={13} /> Invoice
                      </button>
                    ) : (
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
