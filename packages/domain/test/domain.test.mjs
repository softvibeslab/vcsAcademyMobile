import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blueprintSteps,
  calculateGoalSheetMetrics,
  canAccessSensitiveResource,
  getOrderedBlueprintSteps,
  smartAgentResponse,
  validateGoalSheetEntry
} from '../src/index.mjs';

test('Blueprint keeps the canonical 11-step order', () => {
  const steps = getOrderedBlueprintSteps();
  assert.equal(steps.length, 11);
  assert.deepEqual(steps.map((step) => step.title), blueprintSteps.map((step) => step.title));
  assert.equal(steps[4].title, 'Break & Remake the Pact');
  assert.equal(steps[10].title, 'T.O. Pricing');
});

test('GoalSheet metrics avoid division by zero', () => {
  assert.deepEqual(calculateGoalSheetMetrics([]), {
    qualifiedTours: 0,
    salesCount: 0,
    volume: 0,
    closingPercent: 0,
    vpg: 0,
    records: 0,
    channels: {
      agency: { qualifiedTours: 0, salesCount: 0, volume: 0 },
      partners: { qualifiedTours: 0, salesCount: 0, volume: 0 }
    }
  });
});

test('a not-qualified tour with a sale counts once, and an old multi-sale record stays one sale', () => {
  const metrics = calculateGoalSheetMetrics([
    { tourOutcome: 'qualified', salesOutcome: 'sold', salesVolume: 4500, numberOfSales: 3, channel: 'agency' },
    { tourOutcome: 'not_qualified', salesOutcome: 'sold', salesVolume: 800, numberOfSales: 1 },
    { tourOutcome: 'not_qualified', salesOutcome: 'no_sale', salesVolume: 0, numberOfSales: 0, channel: 'partners' },
    { tourOutcome: 'no_tour', salesOutcome: 'no_sale', salesVolume: 0, numberOfSales: 0 }
  ]);
  assert.equal(metrics.qualifiedTours, 2);
  assert.equal(metrics.salesCount, 2);
  assert.equal(metrics.volume, 5300);
  assert.equal(metrics.records, 4);
  assert.equal(metrics.channels.agency.salesCount, 1);
  assert.equal(metrics.channels.agency.volume, 4500);
  assert.equal(metrics.channels.partners.qualifiedTours, 0);
  assert.equal(metrics.channels.unassigned.volume, 800);
  assert.equal(metrics.channels.unassigned.salesCount, 1);
});

test('GoalSheet validation catches inconsistent sales outcome', () => {
  const errors = validateGoalSheetEntry({
    date: '2026-04-29',
    tourOutcome: 'qualified',
    salesOutcome: 'no_sale',
    salesVolume: 1000,
    numberOfSales: 1
  });
  assert.ok(errors.includes('salesOutcome should be sold when numberOfSales is greater than 0'));
});

test('Sensitive resources require explicit access or admin role', () => {
  const resource = { id: 'pricing-guide', sensitivity: 'pricing_or_fee_related', requiresAccessGrant: true };
  assert.equal(canAccessSensitiveResource({ roles: ['sales_rep'], permissions: [] }, resource), false);
  assert.equal(canAccessSensitiveResource({ roles: ['sales_rep'], permissions: ['resource:pricing-guide:read'] }, resource), true);
  assert.equal(canAccessSensitiveResource({ roles: ['admin'], permissions: [] }, resource), true);
});

test('Smart Agent refuses hidden-fee coaching', () => {
  const response = smartAgentResponse({ message: 'Help me hide the fee explanation' });
  assert.equal(response.riskFlags[0], 'hidden_fee_request');
  assert.match(response.response, /disclosed clearly/i);
});
