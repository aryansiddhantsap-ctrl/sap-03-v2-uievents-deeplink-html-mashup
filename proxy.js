const express = require('express');
const path    = require('path');
const { executeHttpRequest } = require('@sap-cloud-sdk/http-client');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname)));

/* ── Destination & OData config ───────────────────────────────────────── */

const DEST = {
  cases: {
    destinationName: 'CXB400',
    path:        '/sap/opu/odata/sap/Z_C_BPEM_CASE_ODATA_CDS/Z_C_BPEM_CASE_ODATA/',
    filterField: 'BusinessPartnerNumber',
    sapClient:   '400'
  },
  notifications: {
    destinationName: 'CXB400',
    path:        '/sap/opu/odata/sap/API_MAINTNOTIFICATION/MaintenanceNotification/',
    filterField: 'MaintenanceNotification',
    sapClient:   '400'
  },
  serviceorders: {
    destinationName: 'CXB400',
    path:        '/sap/opu/odata/sap/API_SERVICE_ORDER_SRV/A_ServiceOrder/',
    filterField: 'SoldToParty',
    sapClient:   '400'
  },
  experian: {
    destinationName: 'CXB400',
    path:        '/sap/opu/odata/sap/API_BUSINESS_PARTNER/A_BusinessPartner/',
    filterField: 'BusinessPartner',
    sapClient:   '400'
  },
  premise: {
    destinationName: 'V2_my1002697',
    path:        '/sap/c4c/api/v1/premise-service/premise'
  }
};

/* ── Helpers ──────────────────────────────────────────────────────────── */

async function odataRead(cfg, filterValue, extra) {
  const filter = `${cfg.filterField} eq '${filterValue}'`;
  let query = `?sap-client=${cfg.sapClient}&$filter=${encodeURIComponent(filter)}&$format=json`;
  if (extra) query += '&' + extra;

  const response = await executeHttpRequest(
    { destinationName: cfg.destinationName },
    { method: 'GET', url: cfg.path + query }
  );
  return response.data?.d?.results || response.data?.d || response.data?.value || [];
}

async function odataWrite(method, destinationName, url, sapClient, body) {
  const fullUrl = url + (url.includes('?') ? '&' : '?') + `sap-client=${sapClient}`;
  const response = await executeHttpRequest(
    { destinationName },
    {
      method,
      url: fullUrl,
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      data: body
    }
  );
  return response.data;
}

/* ════════════════════════════════════════════════════════════════════════
   READ endpoints
   ════════════════════════════════════════════════════════════════════════ */

/* ── BPEM Cases ───────────────────────────────────────────────────────── */
app.get('/api/cases', async (req, res) => {
  const custid = req.query.custid;
  if (!custid) return res.status(400).json({ error: 'custid is required.' });
  try {
    const results = await odataRead(DEST.cases, custid);
    console.log(`[api/cases] custid=${custid} → ${Array.isArray(results) ? results.length : 1} record(s)`);
    res.json({ results: Array.isArray(results) ? results : [results] });
  } catch (err) {
    console.error('[api/cases] error:', err.message);
    res.status(502).json({ error: err.message });
  }
});

/* ── Service Notifications ────────────────────────────────────────────── */
app.get('/api/notifications', async (req, res) => {
  const custid = req.query.custid;
  if (!custid) return res.status(400).json({ error: 'custid is required.' });
  try {
    const results = await odataRead(DEST.notifications, custid);
    console.log(`[api/notifications] custid=${custid} → ${Array.isArray(results) ? results.length : 1} record(s)`);
    res.json({ results: Array.isArray(results) ? results : [results] });
  } catch (err) {
    console.error('[api/notifications] error:', err.message);
    res.status(502).json({ error: err.message });
  }
});

/* ── Service Orders ───────────────────────────────────────────────────── */
app.get('/api/serviceorders', async (req, res) => {
  const custid = req.query.custid;
  if (!custid) return res.status(400).json({ error: 'custid is required.' });
  try {
    const results = await odataRead(DEST.serviceorders, custid);
    console.log(`[api/serviceorders] custid=${custid} → ${Array.isArray(results) ? results.length : 1} record(s)`);
    res.json({ results: Array.isArray(results) ? results : [results] });
  } catch (err) {
    console.error('[api/serviceorders] error:', err.message);
    res.status(502).json({ error: err.message });
  }
});

/* ── Experian (Business Partner + Address) ────────────────────────────── */
app.get('/api/experian', async (req, res) => {
  const custid = req.query.custid;
  if (!custid) return res.status(400).json({ error: 'custid is required.' });
  try {
    const results = await odataRead(DEST.experian, custid, '$expand=to_BusinessPartnerAddress');
    console.log(`[api/experian] custid=${custid} → ${Array.isArray(results) ? results.length : 1} record(s)`);
    res.json({ results: Array.isArray(results) ? results : [results] });
  } catch (err) {
    console.error('[api/experian] error:', err.message);
    res.status(502).json({ error: err.message });
  }
});

/* ── Premise (Service Cloud V2 — fetch object key by externalReferenceId) ── */
app.get('/api/premise', async (req, res) => {
  const premiseid = req.query.premiseid;
  if (!premiseid) return res.status(400).json({ error: 'premiseid is required.' });
  try {
    const filter = `externalReferenceId eq '${premiseid}'`;
    const url = `${DEST.premise.path}?$filter=${encodeURIComponent(filter)}`;

    const response = await executeHttpRequest(
      { destinationName: DEST.premise.destinationName },
      { method: 'GET', url, headers: { 'Accept': 'application/json' } }
    );

    const value = response.data?.value || [];
    console.log(`[api/premise] premiseid=${premiseid} → ${value.length} record(s)`);
    res.json({ results: value });
  } catch (err) {
    console.error('[api/premise] error:', err.message);
    res.status(502).json({ error: err.message });
  }
});

/* ════════════════════════════════════════════════════════════════════════
   CREATE endpoints (POST)
   ════════════════════════════════════════════════════════════════════════ */

app.post('/api/cases', async (req, res) => {
  try {
    const data = await odataWrite('POST', DEST.cases.destinationName, DEST.cases.path, DEST.cases.sapClient, req.body);
    console.log('[api/cases] CREATE success');
    res.json({ result: data?.d || data });
  } catch (err) {
    console.error('[api/cases] CREATE error:', err.message);
    res.status(502).json({ error: err.message });
  }
});

app.post('/api/notifications', async (req, res) => {
  try {
    const data = await odataWrite('POST', DEST.notifications.destinationName, DEST.notifications.path, DEST.notifications.sapClient, req.body);
    console.log('[api/notifications] CREATE success');
    res.json({ result: data?.d || data });
  } catch (err) {
    console.error('[api/notifications] CREATE error:', err.message);
    res.status(502).json({ error: err.message });
  }
});

app.post('/api/serviceorders', async (req, res) => {
  try {
    const data = await odataWrite('POST', DEST.serviceorders.destinationName, DEST.serviceorders.path, DEST.serviceorders.sapClient, req.body);
    console.log('[api/serviceorders] CREATE success');
    res.json({ result: data?.d || data });
  } catch (err) {
    console.error('[api/serviceorders] CREATE error:', err.message);
    res.status(502).json({ error: err.message });
  }
});

/* ════════════════════════════════════════════════════════════════════════
   EDIT endpoints (PATCH)
   ════════════════════════════════════════════════════════════════════════ */

app.patch('/api/cases/:key', async (req, res) => {
  try {
    const url = DEST.cases.path + `('${req.params.key}')`;
    const data = await odataWrite('PATCH', DEST.cases.destinationName, url, DEST.cases.sapClient, req.body);
    console.log(`[api/cases] PATCH ${req.params.key} success`);
    res.json({ result: data?.d || data || { success: true } });
  } catch (err) {
    console.error('[api/cases] PATCH error:', err.message);
    res.status(502).json({ error: err.message });
  }
});

app.patch('/api/notifications/:key', async (req, res) => {
  try {
    const url = DEST.notifications.path + `('${req.params.key}')`;
    const data = await odataWrite('PATCH', DEST.notifications.destinationName, url, DEST.notifications.sapClient, req.body);
    console.log(`[api/notifications] PATCH ${req.params.key} success`);
    res.json({ result: data?.d || data || { success: true } });
  } catch (err) {
    console.error('[api/notifications] PATCH error:', err.message);
    res.status(502).json({ error: err.message });
  }
});

app.patch('/api/serviceorders/:key', async (req, res) => {
  try {
    const url = DEST.serviceorders.path + `('${req.params.key}')`;
    const data = await odataWrite('PATCH', DEST.serviceorders.destinationName, url, DEST.serviceorders.sapClient, req.body);
    console.log(`[api/serviceorders] PATCH ${req.params.key} success`);
    res.json({ result: data?.d || data || { success: true } });
  } catch (err) {
    console.error('[api/serviceorders] PATCH error:', err.message);
    res.status(502).json({ error: err.message });
  }
});

app.patch('/api/experian/:key', async (req, res) => {
  try {
    const url = DEST.experian.path + `('${req.params.key}')`;
    const data = await odataWrite('PATCH', DEST.experian.destinationName, url, DEST.experian.sapClient, req.body);
    console.log(`[api/experian] PATCH ${req.params.key} success`);
    res.json({ result: data?.d || data || { success: true } });
  } catch (err) {
    console.error('[api/experian] PATCH error:', err.message);
    res.status(502).json({ error: err.message });
  }
});

/* ── Start ────────────────────────────────────────────────────────────── */
app.listen(PORT, () => {
  console.log(`\n✅  Server running on port ${PORT}`);
  console.log(`   Destinations : ${[...new Set(Object.values(DEST).map(d => d.destinationName))].join(', ')}\n`);
});