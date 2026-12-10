import assert from 'node:assert/strict';
import { splitCampaign } from '../src/lib/campaign-label.ts';

assert.deepEqual(
  splitCampaign('[CBO] - [GROK] - [02/12] [MUNDO TODO] [CA 02 - E-Parking] BIDCAP DO ROI|120250465039650355'),
  { label: '[CBO] - [GROK] - [02/12] [MUNDO TODO] [CA 02 - E-Parking] BIDCAP DO ROI', id: '120250465039650355' },
);
assert.deepEqual(splitCampaign('lookalike-1pct'), { label: 'lookalike-1pct', id: null });
assert.deepEqual(splitCampaign('teste_120250465039650355'), { label: 'teste', id: '120250465039650355' });
// A value that is only digits keeps itself as the label.
assert.deepEqual(splitCampaign('120250465039650355'), { label: '120250465039650355', id: null });
// Short numbers inside names are not IDs.
assert.deepEqual(splitCampaign('remarketing-7d'), { label: 'remarketing-7d', id: null });
assert.deepEqual(splitCampaign('promo 2024'), { label: 'promo 2024', id: null });
console.log('campaign-label: split label/id passed');
